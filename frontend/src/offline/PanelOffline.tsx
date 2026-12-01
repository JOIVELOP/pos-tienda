import { useEffect, useState } from "react";
import api from "../api/axios";
import { Diario, leerDiario, pendientes, preparar, sincronizar } from "./diario";

const estadoConexion = {
  checking: { etiqueta: "Verificando…", mensaje: "Comprobando comunicación con el servidor." },
  online: { etiqueta: "En línea", mensaje: "Conexión confirmada con el servidor del sistema." },
  offline: { etiqueta: "Sin conexión", mensaje: "Sin comunicación con el servidor: conserva los pendientes en este equipo." },
};

function resumenDiario(diario: Diario | undefined): string {
  if (!diario) return "Abre un turno online y prepara este navegador antes de un corte. Una caja por turno.";
  let estado = "Cierre local registrado.";
  if (!diario.sesion.cerrada) {
    estado = `Autorizado hasta ${new Date(diario.sesion.vence).toLocaleString()}. Efectivo local: $${diario.sesion.efectivo.toFixed(2)}.`;
  }
  return `${pendientes(diario).length} pendientes. ${estado}`;
}

export default function PanelOffline() {
  const [diario, setDiario] = useState<Diario>();
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [estadoRed, setEstadoRed] = useState<"checking" | "online" | "offline">("checking");

  useEffect(() => {
    const verificarConexion = async () => {
      if (!navigator.onLine) {
        setEstadoRed("offline");
        return;
      }

      setEstadoRed("checking");
      try {
        const response = await api.get<{ status: string }>("/health", { timeout: 5000 });
        setEstadoRed(response.data.status === "UP" ? "online" : "offline");
      } catch {
        setEstadoRed("offline");
      }
    };

    const cargar = () => { void leerDiario().then(setDiario).catch(e => setError(String(e))); };
    const enviar = () => {
      void sincronizar()
        .then(() => setError(""))
        .catch(e => setError(e instanceof Error ? e.message : String(e)));
    };

    const conexionCambio = () => {
      void verificarConexion();
      if (navigator.onLine) enviar();
    };

    cargar();
    void verificarConexion();
    enviar();

    window.addEventListener("diario", cargar);
    window.addEventListener("online", conexionCambio);
    window.addEventListener("offline", conexionCambio);

    const shellError = (event: Event) => setError((event as CustomEvent<string>).detail);
    window.addEventListener("offline-shell-error", shellError);

    const timer = window.setInterval(() => {
      void verificarConexion();
      if (navigator.onLine) enviar();
    }, 30000);

    return () => {
      window.removeEventListener("diario", cargar);
      window.removeEventListener("online", conexionCambio);
      window.removeEventListener("offline", conexionCambio);
      window.removeEventListener("offline-shell-error", shellError);
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (diario?.error) setError(diario.error);
  }, [diario?.error]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(""), 5000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const accion = async (preparacion: boolean) => {
    setOcupado(true); setError("");
    try { await (preparacion ? preparar() : sincronizar()); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setOcupado(false); }
  };
  const exportar = () => {
    const blob = new Blob([JSON.stringify(diario, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `diario-${diario?.sesion.folioTurno}.json`; link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      {error && (
        <div className="toast error offline-error-toast" role="alert">
          <span>{error}</span>
          <button type="button" aria-label="Cerrar alerta" onClick={() => setError("")}>×</button>
        </div>
      )}
      <section className="card offline-panel" aria-label="Continuidad de caja">
        <details className="offline-main-details">
          <summary className="offline-panel-heading">
            <strong>{diario ? `Diario ${diario.sesion.folioTurno}` : "Continuidad sin internet"}</strong>
            <span className={`offline-panel-status is-${estadoRed}`} aria-live="polite">
              {estadoConexion[estadoRed].etiqueta}
            </span>
          </summary>

          <div className="offline-panel-content">
            <p>{estadoConexion[estadoRed].mensaje}</p>
            <p>{resumenDiario(diario)}</p>
            <p>En caja preparada: solo efectivo, precios base congelados y público en general.
              No borres los datos del navegador. La sincronización requiere el mismo empleado.
              La carga tras reiniciar sin red requiere el build de producción preparado online (no Vite dev).</p>

            <div className="offline-panel-actions">
              <button type="button" className="offline-btn offline-btn-sync" disabled={ocupado} onClick={() => void accion(false)}>Sincronizar pendientes</button>
              {(!diario || (diario.sesion.cerrada && !pendientes(diario).length)) &&
                <button type="button" className="offline-btn offline-btn-prepare" disabled={ocupado} onClick={() => void accion(true)}>Preparar turno online</button>}
              {diario && <button type="button" className="offline-btn offline-btn-export" onClick={exportar}>Exportar respaldo del diario</button>}
            </div>

            {diario && <details className="offline-panel-details">
              <summary>
                <span>Operaciones y folios del turno</span>
                <span className="offline-details-count">{diario.registros.length}</span>
              </summary>
              {diario.registros.length === 0 ? (
                <p className="offline-empty-details">No hay operaciones registradas en este turno.</p>
              ) : (
                <ul>{diario.registros.map(r => <li key={r.operacion.id}>
                  <div className="offline-operation-head">
                    <strong>{r.operacion.secuencia}. {r.operacion.tipo}</strong>
                    <span className={r.folio ? "offline-folio-confirmed" : "offline-folio-pending"}>{r.folio || "Pendiente"}</span>
                  </div>
                  <span className="offline-operation-amount">${r.operacion.monto.toFixed(2)}</span>
                  {r.operacion.lineas.length > 0 && <details className="offline-operation-proof">
                    <summary>Comprobante recuperable</summary>
                    <p>Identificador: {r.operacion.id}. Captura: {new Date(r.operacion.captura).toLocaleString()}.
                      {" "}{r.operacion.descripcion}</p>
                    <ul>{r.operacion.lineas.map(linea => <li key={linea.idProducto}>
                      {diario.sesion.productos.find(p => p.id === linea.idProducto)?.nombre || `Producto ${linea.idProducto}`}
                      {" × "}{linea.cantidad}
                    </li>)}</ul>
                  </details>}
                </li>)}</ul>
              )}
            </details>}
          </div>
        </details>
      </section>
    </>
  );
}