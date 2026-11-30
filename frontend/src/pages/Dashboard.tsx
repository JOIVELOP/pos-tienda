import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "../layout/Layout";
import api from "../api/axios";
import { ROLES } from "../auth/roles";
import { leerDiario } from "../offline/diario";
import "../styles/dashboard.css";

interface Producto {
  id: number;
  nombre: string;
  stock: number;
  stockMinimo: number;
}

interface ReporteVentas {
  totalVentas: number;
  cantidadVentas: number;
  promedioVenta: number;
  ventasPorHora?: Array<{ hora: number; cantidadVentas: number; totalVentas: number }>;

}

interface TurnoCaja {
  id: number;
  estado: string;
  fondoInicial: number;
  ventasEfectivo: number;
  ventasTarjeta: number;
  ventasTransferencia: number;
  entradas: number;
  salidas: number;
  efectivoEsperado: number;
}

interface VentaResumen {
  fecha: string;
  metodoPago: "EFECTIVO" | "TARJETA" | "TRANSFERENCIA";
  total: number;
  estatus: string;
}

const money = (value: number) =>
  new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value || 0);

const isoDate = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export default function Dashboard() {
  const navigate = useNavigate();
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const rol = user?.rol;

  const [productosBajoStock, setProductosBajoStock] = useState<Producto[]>([]);
  const [totalProductos, setTotalProductos] = useState(0);
  const [ventasHoy, setVentasHoy] = useState<ReporteVentas | null>(null);
  const [ventasMes, setVentasMes] = useState<ReporteVentas | null>(null);
  const [turno, setTurno] = useState<TurnoCaja | null>(null);
  const [ventasPorMetodoHoy, setVentasPorMetodoHoy] = useState({ EFECTIVO: 0, TARJETA: 0, TRANSFERENCIA: 0 });
  const [cargando, setCargando] = useState(true);

  const cargarDashboard = async () => {
    setCargando(true);

    const hoy = new Date();
    const primerDiaMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    const hoyInicio = `${isoDate(hoy)}T00:00:00`;
    const hoyFin = `${isoDate(hoy)}T23:59:59`;
    const mesInicio = `${isoDate(primerDiaMes)}T00:00:00`;

    try {
      const [productosRes, bajoStockRes, hoyRes, mesRes] = await Promise.all([
        api.get("/productos"),
        api.get("/productos/bajo-stock"),
        api.get("/ventas/reporte", { params: { inicio: hoyInicio, fin: hoyFin } }),
        api.get("/ventas/reporte", { params: { inicio: mesInicio, fin: hoyFin } }),
      ]);

      setTotalProductos(productosRes.data.length);
      setProductosBajoStock(bajoStockRes.data);
      setVentasHoy(hoyRes.data);
      setVentasMes(mesRes.data);

      try {
        const ventasRes = await api.get<VentaResumen[]>("/ventas");
        const hoyIso = isoDate(hoy);
        const desglose = { EFECTIVO: 0, TARJETA: 0, TRANSFERENCIA: 0 };
        ventasRes.data.forEach((venta) => {
          if (venta.estatus !== "COMPLETADA") return;
          const fechaVenta = isoDate(new Date(venta.fecha));
          if (fechaVenta !== hoyIso) return;
          const metodo = venta.metodoPago in desglose ? venta.metodoPago : "EFECTIVO";
          desglose[metodo] += Number(venta.total || 0);
        });
        setVentasPorMetodoHoy(desglose);
      } catch {
        setVentasPorMetodoHoy({ EFECTIVO: 0, TARJETA: 0, TRANSFERENCIA: 0 });
      }

      try {
        const turnoRes = await api.get("/caja/actual");
        setTurno(turnoRes.status === 204 ? null : turnoRes.data);
      } catch {
        const diario = await leerDiario().catch(() => undefined);
        if (diario?.sesion) {
          setTurno({
            id: diario.sesion.turno,
            estado: diario.sesion.cerrada ? "CIERRE_PENDIENTE" : "ABIERTO",
            fondoInicial: 0,
            ventasEfectivo: 0,
            ventasTarjeta: 0,
            ventasTransferencia: 0,
            entradas: diario.registros
              .filter((r) => r.operacion.tipo === "APORTACION")
              .reduce((total, r) => total + r.operacion.monto, 0),
            salidas: diario.registros
              .filter((r) => r.operacion.tipo === "GASTO" || r.operacion.tipo === "RETIRO")
              .reduce((total, r) => total + r.operacion.monto, 0),
            efectivoEsperado: diario.sesion.efectivo,
          });
        } else {
          setTurno(null);
        }
      }
    } catch {
      setProductosBajoStock([]);
      setVentasHoy(null);
      setVentasMes(null);
      setTurno(null);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargarDashboard();
  }, []);

  const esAdministrador = rol === "ADMINISTRADOR";

  const accesos = [
    { icon: "💰", label: "Nueva venta", detail: "Registrar una venta", path: "/ventas", roles: ROLES.TODOS },
    { icon: "📦", label: "Productos", detail: "Gestionar catálogo", path: "/productos", roles: ROLES.ADMIN_ENCARGADO },
    { icon: "📊", label: "Reportes", detail: "Revisar ventas", path: "/reportes", roles: ROLES.ADMIN_ENCARGADO },
    { icon: "👥", label: "Clientes", detail: "Administrar clientes", path: "/clientes", roles: ROLES.ADMIN_ENCARGADO },
  ].filter((item) => item.roles.includes(rol));

  const entradas = (turno?.ventasEfectivo || 0) + (turno?.entradas || 0);
  const salidas = turno?.salidas || 0;
  const flujoMaximo = Math.max(entradas, salidas, 1);
  const entradasPorcentaje = (entradas / flujoMaximo) * 100;
  const salidasPorcentaje = (salidas / flujoMaximo) * 100;

  const ventasPorHora = ventasHoy?.ventasPorHora || [];

  return (
    <Layout>
      <div className="dashboard-page">
        <div className="page-header dashboard-page-header">
          <div>
            <h1 className="page-title">Dashboard</h1>
            <p className="page-sub">Bienvenido, {user?.nombre}</p>
          </div>
          <button className="dashboard-refresh" type="button" onClick={() => void cargarDashboard()} disabled={cargando}>
            <span aria-hidden="true">↻</span> {cargando ? "Actualizando" : "Actualizar"}
          </button>
        </div>

        {cargando ? (
          <div className="dashboard-loading" aria-live="polite">
            <span className="dashboard-spinner" aria-hidden="true" />
            Cargando información del negocio...
          </div>
        ) : (
          <>
            <div className="dashboard-stats">
              <article className="dashboard-stat-card dashboard-stat-primary">
                <div className="dashboard-stat-icon" aria-hidden="true">💰</div>
                <div>
                  <p>Ventas hoy</p>
                  <strong>{money(ventasHoy?.totalVentas || 0)}</strong>
                  <span>{ventasHoy?.cantidadVentas || 0} venta(s)</span>
                </div>
              </article>

              <article className="dashboard-stat-card">
                <div className="dashboard-stat-icon" aria-hidden="true">📦</div>
                <div>
                  <p>Productos</p>
                  <strong>{totalProductos}</strong>
                  <span>Catálogo activo</span>
                </div>
              </article>

              <article className="dashboard-stat-card">
                <div className="dashboard-stat-icon" aria-hidden="true">🧾</div>
                <div>
                  <p>Ventas del mes</p>
                  <strong>{money(ventasMes?.totalVentas || 0)}</strong>
                  <span>{ventasMes?.cantidadVentas || 0} venta(s)</span>
                </div>
              </article>

              <article className={`dashboard-stat-card ${productosBajoStock.length > 0 ? "dashboard-stat-warning" : ""}`}>
                <div className="dashboard-stat-icon" aria-hidden="true">⚠️</div>
                <div>
                  <p>Bajo stock</p>
                  <strong>{productosBajoStock.length}</strong>
                  <span>{productosBajoStock.length === 1 ? "Producto requiere atención" : "Productos requieren atención"}</span>
                </div>
              </article>
            </div>

            <div className="dashboard-content-grid">
              <section className="dashboard-card dashboard-flow-card">
                <div className="dashboard-card-header">
                  <div>
                    <h2>Entradas vs salidas</h2>
                    <p>Movimientos del turno actual</p>
                  </div>
                  <span className={`dashboard-turno-state ${turno ? "is-open" : "is-closed"}`}>
                    {turno ? "Turno abierto" : "Sin turno abierto"}
                  </span>
                </div>

                {turno ? (
                  <>
                    <div className="dashboard-flow-bars">
                      <div className="dashboard-flow-row">
                        <div className="dashboard-flow-label">
                          <span><i className="dashboard-flow-dot entrada" /> Entradas</span>
                          <strong>{money(entradas)}</strong>
                        </div>
                        <div className="dashboard-flow-track">
                          <div className="dashboard-flow-bar entrada" style={{ width: `${entradasPorcentaje}%` }} />
                        </div>
                      </div>

                      <div className="dashboard-flow-row">
                        <div className="dashboard-flow-label">
                          <span><i className="dashboard-flow-dot salida" /> Salidas</span>
                          <strong>{money(salidas)}</strong>
                        </div>
                        <div className="dashboard-flow-track">
                          <div className="dashboard-flow-bar salida" style={{ width: `${salidasPorcentaje}%` }} />
                        </div>
                      </div>
                    </div>

                    <div className="dashboard-flow-summary">
                      <div>
                        <span>Ventas en efectivo</span>
                        <strong>{money(turno.ventasEfectivo || 0)}</strong>
                      </div>
                      <div>
                        <span>Aportaciones</span>
                        <strong>{money(turno.entradas || 0)}</strong>
                      </div>
                      <div>
                        <span>Retiros y gastos</span>
                        <strong>{money(turno.salidas || 0)}</strong>
                      </div>
                    </div>

                    {esAdministrador ? (
                      <div className="dashboard-method-summary">
                        <div>
                          <span><i className="dashboard-method-dot efectivo" /> Efectivo</span>
                          <strong>{money(ventasPorMetodoHoy.EFECTIVO)}</strong>
                        </div>
                        <div>
                          <span><i className="dashboard-method-dot tarjeta" /> Tarjeta</span>
                          <strong>{money(ventasPorMetodoHoy.TARJETA)}</strong>
                        </div>
                        <div>
                          <span><i className="dashboard-method-dot transferencia" /> Transferencia</span>
                          <strong>{money(ventasPorMetodoHoy.TRANSFERENCIA)}</strong>
                        </div>
                      </div>
                    ) : (
                      <div className="dashboard-method-summary">
                        <div>
                          <span><i className="dashboard-method-dot efectivo" /> Efectivo del turno</span>
                          <strong>{money(turno.ventasEfectivo || 0)}</strong>
                        </div>
                        <div>
                          <span><i className="dashboard-method-dot tarjeta" /> Tarjeta del turno</span>
                          <strong>{money(turno.ventasTarjeta || 0)}</strong>
                        </div>
                        <div>
                          <span><i className="dashboard-method-dot transferencia" /> Transferencia del turno</span>
                          <strong>{money(turno.ventasTransferencia || 0)}</strong>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="dashboard-chart-empty">
                    Abre un turno de caja para visualizar las entradas y salidas.
                  </div>
                )}
              </section>

              <section className="dashboard-card dashboard-hour-card">
                <div className="dashboard-card-header">
                  <div>
                    <h2>Ventas por hora</h2>
                    <p>Actividad de hoy</p>
                  </div>
                </div>

                {ventasPorHora.length > 0 ? (
                  <div className="dashboard-hour-bars">
                    {ventasPorHora.map((hora) => {
                      const maxVenta = Math.max(...ventasPorHora.map((item) => item.totalVentas || 0), 1);
                      const height = Math.max(12, ((hora.totalVentas || 0) / maxVenta) * 100);
                      return (
                        <div className="dashboard-hour-column" key={hora.hora} title={`${hora.hora}:00 · ${money(hora.totalVentas || 0)} · ${hora.cantidadVentas} venta(s)`}>
                          <div className="dashboard-hour-bar" style={{ height: `${height}%` }} />
                          <span>{hora.hora}:00</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="dashboard-chart-empty">No hay ventas registradas el día de hoy.</div>
                )}
              </section>
            </div>

            <section className="dashboard-card dashboard-stock-card">
              <div className="dashboard-card-header">
                <div>
                  <h2>Productos bajo stock mínimo</h2>
                  <p>{productosBajoStock.length === 1 ? "1 producto requiere atención" : `${productosBajoStock.length} productos requieren atención`}</p>
                </div>
              </div>

              {productosBajoStock.length > 0 ? (
                <div className="dashboard-table-wrap">
                  <table className="dashboard-table">
                    <thead>
                      <tr><th>Producto</th><th>Stock actual</th><th>Stock mínimo</th><th>Estado</th></tr>
                    </thead>
                    <tbody>
                      {productosBajoStock.map((producto) => (
                        <tr key={producto.id}>
                          <td><strong>{producto.nombre}</strong></td>
                          <td>{producto.stock}</td>
                          <td>{producto.stockMinimo}</td>
                          <td><span className="dashboard-stock-status">Bajo stock</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="dashboard-chart-empty dashboard-success-empty">Todos los productos tienen stock suficiente.</div>
              )}
            </section>

            <section className="dashboard-card dashboard-shortcuts-card">
              <div className="dashboard-card-header">
                <div>
                  <h2>Accesos rápidos</h2>
                  <p>Acciones frecuentes</p>
                </div>
              </div>
              <div className="dashboard-shortcuts">
                {accesos.map((item) => (
                  <button className="dashboard-shortcut" type="button" key={item.path} onClick={() => navigate(item.path)}>
                    <span className="dashboard-shortcut-icon" aria-hidden="true">{item.icon}</span>
                    <span><strong>{item.label}</strong><small>{item.detail}</small></span>
                    <span className="dashboard-shortcut-arrow" aria-hidden="true">›</span>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
    </Layout>
  );
}