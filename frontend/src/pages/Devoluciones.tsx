import { FormEvent, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Layout from "../layout/Layout";
import api from "../api/axios";
import "../styles/management.css";
import "../styles/devoluciones.css";

interface VentaLinea {
  id: number;
  idProducto: number;
  nombreProducto: string;
  codigoProducto?: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
  importeReembolsable: number;
}
interface Venta {
  id: number;
  folio: string;
  estatus: string;
  metodoPago: string;
  detalles: VentaLinea[];
}
interface DevolucionLinea {
  idDetalleVenta: number;
  producto: string;
  cantidad: number;
  reingresaInventario: boolean;
  montoReembolsado: number;
}
interface Devolucion {
  id: number;
  folio: string;
  folioVenta: string;
  fecha: string;
  motivo: string;
  metodoReembolso: string;
  totalReembolsado: number;
  usuario: string;
  lineas: DevolucionLinea[];
}
interface CantidadDevolver { cantidad: string; reingresaInventario: boolean; }

const money = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value);

function errorText(error: unknown) {
  const response = (error as { response?: { data?: { error?: string } } }).response;
  return response?.data?.error || "No fue posible completar la operación.";
}

export default function Devoluciones() {
  const [searchParams] = useSearchParams();
  const [folio, setFolio] = useState(() => searchParams.get("folio") || "");
  const [venta, setVenta] = useState<Venta | null>(null);
  const [devoluciones, setDevoluciones] = useState<Devolucion[]>([]);
  const [cantidades, setCantidades] = useState<Record<number, CantidadDevolver>>({});
  const [motivo, setMotivo] = useState("");
  const [metodoReembolso, setMetodoReembolso] = useState("EFECTIVO");
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [cargando, setCargando] = useState(false);

  const buscar = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setMensaje("");
    setVenta(null);
    setDevoluciones([]);
    setCargando(true);
    try {
      const response = await api.get(`/ventas/folio/${encodeURIComponent(folio.trim())}`);
      const sale: Venta = response.data;
      if (sale.estatus !== "COMPLETADA") {
        setError("Solo se pueden devolver artículos de ventas completadas.");
        return;
      }
      const previous = await api.get(`/devoluciones/venta/${sale.id}`);
      setVenta(sale);
      setDevoluciones(previous.data);
      setCantidades(Object.fromEntries(sale.detalles.map((linea) => [
        linea.id, {
          cantidad: "0",
          reingresaInventario: false,
        },
      ])));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setCargando(false);
    }
  };

  const cantidadDevuelta = (detalleId: number) =>
    devoluciones.flatMap((d) => d.lineas)
      .filter((linea) => linea.idDetalleVenta === detalleId)
      .reduce((sum, linea) => sum + linea.cantidad, 0);

  const importeDevuelto = (detalleId: number) =>
    devoluciones.flatMap((d) => d.lineas)
      .filter((linea) => linea.idDetalleVenta === detalleId)
      .reduce((sum, linea) => sum + linea.montoReembolsado, 0);

  const crear = async (event: FormEvent) => {
    event.preventDefault();
    if (!venta) return;
    const lineas = venta.detalles
      .map((detalle) => ({
        idDetalleVenta: detalle.id,
        cantidad: Number(cantidades[detalle.id]?.cantidad || 0),
        reingresaInventario: cantidades[detalle.id]?.reingresaInventario || false,
      }))
      .filter((linea) => linea.cantidad > 0);
    if (!lineas.length || !motivo.trim()) {
      setError("Indica el motivo y al menos un artículo/cantidad a devolver.");
      return;
    }
    setCargando(true);
    setError("");
    setMensaje("");
    try {
      const response = await api.post("/devoluciones", {
        idVenta: venta.id,
        motivo: motivo.trim(),
        metodoReembolso,
        lineas,
      });
      setDevoluciones([...devoluciones, response.data]);
      setMotivo("");
      setCantidades(Object.fromEntries(venta.detalles.map((detalle) => [
        detalle.id, { cantidad: "0", reingresaInventario: false },
      ])));
      setMensaje(`Devolución ${response.data.folio} registrada por ${money(response.data.totalReembolsado)}.`);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <Layout>
      <div className="devoluciones-page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Devoluciones</h1>
          <p className="page-sub">Registra devoluciones parciales o totales con autorización</p>
        </div>
      </div>
      {error && <div className="devoluciones-alert devoluciones-alert-error" role="alert">{error}</div>}
      {mensaje && <output className="devoluciones-alert devoluciones-alert-success">{mensaje}</output>}

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Buscar venta</h3>
        </div>
        <form onSubmit={(event) => void buscar(event)} className="devoluciones-search">
          <div className="form-field">
            <label htmlFor="devoluciones-folio">Folio de la venta</label>
            <input id="devoluciones-folio" value={folio} onChange={(e) => setFolio(e.target.value)}
              placeholder="Ej. VTA-0000000001" required />
          </div>
          <button type="submit" className="btn-primary" disabled={cargando}>Buscar venta</button>
        </form>
      </div>

      {venta && (
        <>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Venta {venta.folio}</h3>
              <span className="devoluciones-payment">Pago original: {venta.metodoPago}</span>
            </div>
            <form onSubmit={(event) => void crear(event)}>
              <div className="table-wrap devoluciones-table-wrap">
                <table className="table">
                  <thead><tr><th>Producto</th><th>Vendidos</th><th>Ya devueltos</th><th>Reembolsable</th><th>Devolver</th><th>Buen estado / reingresar</th></tr></thead>
                  <tbody>{venta.detalles.map((detalle) => {
                    const returned = cantidadDevuelta(detalle.id);
                    const remaining = detalle.cantidad - returned;
                    const state = cantidades[detalle.id] || { cantidad: "0", reingresaInventario: false };
                    const set = (next: Partial<CantidadDevolver>) =>
                      setCantidades({ ...cantidades, [detalle.id]: { ...state, ...next } });
                    return <tr key={detalle.id}>
                      <td>{detalle.nombreProducto}{detalle.codigoProducto ? ` (${detalle.codigoProducto})` : ""}</td>
                      <td>{detalle.cantidad}</td><td>{returned}</td>
                      <td>{money(Math.max(0, detalle.importeReembolsable - importeDevuelto(detalle.id)))}</td>
                      <td><input className="devoluciones-quantity" aria-label={`Cantidad a devolver ${detalle.nombreProducto}`}
                        type="number" min="0" max={remaining} value={state.cantidad}
                        onChange={(e) => set({ cantidad: e.target.value })} /></td>
                      <td><label className="devoluciones-restock">
                        <input type="checkbox" checked={state.reingresaInventario}
                          onChange={(e) => set({ reingresaInventario: e.target.checked })} />{" "}
                        Reingresar
                      </label></td>
                    </tr>;
                  })}</tbody>
                </table>
              </div>
              <div className="devoluciones-form-body">
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="devoluciones-motivo">Motivo</label>
                  <input id="devoluciones-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)}
                    maxLength={255} required placeholder="Motivo de la devolución" />
                </div>
                <div className="form-field">
                  <label htmlFor="devoluciones-metodo">Método de reembolso a registrar</label>
                  <select id="devoluciones-metodo" value={metodoReembolso} onChange={(e) => setMetodoReembolso(e.target.value)}>
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="TARJETA">Tarjeta</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                  </select>
                </div>
              </div>
              <p className="devoluciones-note">Los reembolsos por tarjeta o transferencia deben ejecutarse también en la terminal o banco. Solo el efectivo se descuenta automáticamente del turno de caja.</p>
              <div className="devoluciones-actions">
              <button type="submit" className="btn-primary" disabled={cargando}>Autorizar y registrar devolución</button>
              </div>
              </div>
            </form>
          </div>

          <div className="card">
            <div className="card-header"><h3 className="card-title">Devoluciones previas</h3></div>
            <div className="table-wrap devoluciones-table-wrap">
              <table className="table">
                <thead><tr><th>Folio</th><th>Fecha</th><th>Motivo</th><th>Método</th><th>Autorizó</th><th>Total</th></tr></thead>
                <tbody>{devoluciones.map((d) => (
                  <tr key={d.id}><td>{d.folio}</td><td>{new Date(d.fecha).toLocaleString("es-MX")}</td>
                    <td>{d.motivo}</td><td>{d.metodoReembolso}</td><td>{d.usuario}</td>
                    <td>{money(d.totalReembolsado)}</td></tr>
                ))}</tbody>
              </table>
              {devoluciones.length === 0 && <div className="empty-state">Esta venta no tiene devoluciones.</div>}
            </div>
          </div>
        </>
      )}
      </div>
    </Layout>
  );
}