import { FormEvent, useEffect, useState } from "react";
import Layout from "../layout/Layout";
import api from "../api/axios";
import { leerDiario, propio, pendientes, registrar, sincronizar, Tipo } from "../offline/diario";
import "../styles/caja.css";
import "../styles/management.css";

interface Movimiento {
  id: number;
  tipo: "ENTRADA" | "SALIDA";
  concepto: string;
  descripcion: string;
  monto: number;
  fecha: string;
  usuario: string;
}

interface Turno {
  id: number;
  folio: string;
  estado: string;
  apertura: string;
  cierre?: string;
  usuarioApertura: string;
  fondoInicial: number;
  ventasEfectivo: number;
  ventasTarjeta: number;
  ventasTransferencia: number;
  entradas: number;
  salidas: number;
  efectivoEsperado: number;
  efectivoContado?: number;
  diferencia?: number;
  movimientos: Movimiento[];
}

const money = (value: number) =>
    new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(value);

const fechaHora = (value: string) =>
    new Date(value).toLocaleString("es-MX", { dateStyle: "medium", timeStyle: "short" });

const ESTADOS: Record<string, { texto: string; clase: string }> = {
  ABIERTO: { texto: "Abierto", clase: "is-ok" },
  CERRADO: { texto: "Cerrado", clase: "is-off" },
  CIERRE_PENDIENTE: { texto: "Cierre por sincronizar", clase: "is-warn" },
};

const CONCEPTOS: Record<string, string> = {
  APORTACION: "Aportación",
  GASTO: "Gasto",
  RETIRO: "Retiro",
  AJUSTE: "Ajuste",
};

function errorText(error: unknown) {
  const response = (error as { response?: { data?: { error?: string } } }).response;
  return response?.data?.error || (error instanceof Error ? error.message : "No fue posible completar la operación.");
}

function claseDiferencia(diferencia: number) {
  if (diferencia === 0) return "is-ok";
  return diferencia > 0 ? "is-over" : "is-under";
}

function DiferenciaCaja({ diferencia }: Readonly<{ diferencia: number | null }>) {
  if (diferencia === null) return null;
  return (
    <div className={`caja-diff ${claseDiferencia(diferencia)}`} aria-live="polite">
      {diferencia === 0 && <>La caja cuadra con lo esperado.</>}
      {diferencia > 0 && <>Sobran <strong>{money(diferencia)}</strong> respecto a lo esperado.</>}
      {diferencia < 0 && <>Faltan <strong>{money(Math.abs(diferencia))}</strong> respecto a lo esperado.</>}
    </div>
  );
}

function TurnosAnteriores({ turnos }: Readonly<{ turnos: readonly Turno[] }>) {
  return (
    <section className="caja-panel">
      <h2>Turnos anteriores</h2>
      <div className="caja-table-wrap">
        <table className="caja-table">
          <thead>
            <tr>
              <th>Folio</th><th>Empleado</th><th>Apertura</th><th>Cierre</th>
              <th className="num">Esperado</th><th className="num">Contado</th><th className="num">Diferencia</th>
            </tr>
          </thead>
          <tbody>
            {turnos.map((t) => {
              const dif = t.diferencia || 0;
              let clase = "";
              if (dif > 0) clase = "is-over";
              if (dif < 0) clase = "is-out";
              return (
                <tr key={t.id}>
                  <td>{t.folio}</td><td>{t.usuarioApertura}</td><td>{fechaHora(t.apertura)}</td>
                  <td>{t.cierre ? fechaHora(t.cierre) : "—"}</td>
                  <td className="num">{money(t.efectivoEsperado)}</td>
                  <td className="num">{money(t.efectivoContado || 0)}</td>
                  <td className={`num ${clase}`}>{money(dif)}</td>
                </tr>
              );
            })}
            {turnos.length === 0 && (
              <tr><td colSpan={7} className="caja-empty">Todavía no hay turnos cerrados.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Caja() {
  const [turno, setTurno] = useState<Turno | null>(null);
  const [historial, setHistorial] = useState<Turno[]>([]);
  const [fondoInicial, setFondoInicial] = useState("0");
  const [efectivoContado, setEfectivoContado] = useState("");
  const [tipo, setTipo] = useState<"ENTRADA" | "SALIDA">("SALIDA");
  const [concepto, setConcepto] = useState("GASTO");
  const [descripcion, setDescripcion] = useState("");
  const [monto, setMonto] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [modoDiario, setModoDiario] = useState(false);

  const cargar = async () => {
    try {
      const diario = await leerDiario();
      if (diario && (!diario.sesion.cerrada || pendientes(diario).length)) {
        propio(diario);
        setModoDiario(true);
        setTurno({
          id: diario.sesion.turno, folio: diario.sesion.folioTurno,
          estado: diario.sesion.cerrada ? "CIERRE_PENDIENTE" : "ABIERTO",
          apertura: diario.registros[0]?.operacion.captura || new Date().toISOString(),
          usuarioApertura: "Empleado actual", fondoInicial: 0, ventasEfectivo: 0, ventasTarjeta: 0, ventasTransferencia: 0,
          entradas: 0, salidas: 0, efectivoEsperado: diario.sesion.efectivo,
          movimientos: diario.registros.filter(r => ["APORTACION", "GASTO", "RETIRO"].includes(r.operacion.tipo))
              .map(r => ({
                id: r.operacion.secuencia, tipo: r.operacion.tipo === "APORTACION" ? "ENTRADA" : "SALIDA",
                concepto: r.operacion.tipo, descripcion: r.operacion.descripcion,
                monto: r.operacion.monto, fecha: r.operacion.captura, usuario: "Empleado actual",
              })),
        });
        setHistorial([]);
        return;
      }
      setModoDiario(false);
      const actual = await api.get("/caja/actual");
      setTurno(actual.status === 204 ? null : actual.data);
      const previous = await api.get("/caja/historial");
      setHistorial(previous.data);
    } catch (e) {
      setError(errorText(e));
    }
  };

  useEffect(() => {
    void cargar();
    const actualizar = () => { void cargar(); };
    window.addEventListener("diario", actualizar);
    return () => window.removeEventListener("diario", actualizar);
  }, []);

  const abrir = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setCargando(true);
    try {
      await api.post("/caja/abrir", { fondoInicial: Number(fondoInicial) });
      await cargar();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setCargando(false);
    }
  };

  const registrarMovimiento = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setCargando(true);
    try {
      if (modoDiario) {
        if (!["APORTACION", "GASTO", "RETIRO"].includes(concepto)) {
          throw new Error("En caja preparada usa aportación, gasto o retiro.");
        }
        await registrar(concepto as Tipo, Number(monto), descripcion);
        setDescripcion(""); setMonto("");
        void sincronizar().catch(e => setError(e instanceof Error ? e.message : String(e)));
        await cargar();
        return;
      }
      await api.post("/caja/movimientos", {
        tipo, concepto, descripcion, monto: Number(monto),
      });
      setDescripcion("");
      setMonto("");
      await cargar();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setCargando(false);
    }
  };

  const cerrar = async (event: FormEvent) => {
    event.preventDefault();
    if (!turno) return;
    setError("");
    setCargando(true);
    try {
      if (modoDiario) {
        await registrar("CIERRE", Number(efectivoContado), "Cierre provisional");
        setEfectivoContado("");
        void sincronizar().catch(e => setError(e instanceof Error ? e.message : String(e)));
        await cargar();
        return;
      }
      await api.post(`/caja/${turno.id}/cerrar`, { efectivoContado: Number(efectivoContado) });
      setEfectivoContado("");
      await cargar();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setCargando(false);
    }
  };

  const cambiarTipo = (next: "ENTRADA" | "SALIDA") => {
    setTipo(next);
    setConcepto(next === "ENTRADA" ? "APORTACION" : "GASTO");
  };

  const cerrados = historial.filter((t) => t.estado === "CERRADO");
  const abierto = turno?.estado === "ABIERTO";
  const estado = turno ? ESTADOS[turno.estado] ?? { texto: turno.estado, clase: "is-off" } : null;

  // Diferencia en vivo mientras se escribe el efectivo contado
  const contado = efectivoContado === "" ? null : Number(efectivoContado);
  const diferenciaVivo = turno && contado !== null && Number.isFinite(contado)
      ? Math.round((contado - turno.efectivoEsperado) * 100) / 100
      : null;

  return (
      <Layout>
        <div className="caja">
          <header className="caja-head">
            <h1>Caja por turno</h1>
            <p>Abre tu turno, registra gastos y cuenta el efectivo al cerrar.</p>
          </header>

          {error && <div className="caja-alert" role="alert">{error}</div>}

          {!turno ? (
              <section className="caja-panel caja-open">
                <h2>Abrir turno</h2>
                <p className="caja-panel-sub">Indica cuánto efectivo hay en el cajón para empezar.</p>
                <form onSubmit={(event) => void abrir(event)}>
                  <div className="caja-field">
                    <label htmlFor="caja-fondo">Fondo inicial</label>
                    <div className="caja-money">
                      <span>$</span>
                      <input id="caja-fondo" type="number" min="0" step="0.01" inputMode="decimal"
                             value={fondoInicial} onChange={(e) => setFondoInicial(e.target.value)} required />
                    </div>
                  </div>
                  <button type="submit" className="caja-btn is-block" disabled={cargando}>Abrir caja</button>
                </form>
              </section>
          ) : (
              <>
                <section className="caja-panel" aria-label="Resumen del turno">
                  <div className="caja-panel-top">
                    <h2>Turno {turno.folio}</h2>
                    <span className={`caja-pill ${estado?.clase}`}>{estado?.texto}</span>
                    <span className="caja-since">Desde {fechaHora(turno.apertura)}</span>
                  </div>
                  <div className="caja-hero">
                    <div className="caja-expected">
                      <span>{modoDiario ? "Efectivo esperado (local)" : "Efectivo esperado"}</span>
                      <strong>{money(turno.efectivoEsperado)}</strong>
                    </div>
                    {modoDiario ? (
                        <p className="caja-note">
                          El desglose completo aparecerá cuando se sincronice el cierre con el servidor.
                        </p>
                    ) : (
                        <div className="caja-stats">
                          <div className="caja-stat"><span>Fondo inicial</span><strong>{money(turno.fondoInicial)}</strong></div>
                          <div className="caja-stat"><span>Ventas en efectivo</span><strong>{money(turno.ventasEfectivo)}</strong></div>
                          <div className="caja-stat"><span>Ventas por tarjeta</span><strong>{money(turno.ventasTarjeta)}</strong></div>
                          <div className="caja-stat"><span>Ventas por transferencia</span><strong>{money(turno.ventasTransferencia)}</strong></div>
                          <div className="caja-stat"><span>Entradas manuales</span><strong>{money(turno.entradas)}</strong></div>
                          <div className="caja-stat"><span>Salidas y reembolsos</span><strong>{money(turno.salidas)}</strong></div>
                        </div>
                    )}
                  </div>
                </section>

                <div className="caja-cols">
                  <section className="caja-panel">
                    <h2>Registrar movimiento</h2>
                    <p className="caja-panel-sub">Dinero que entra o sale del cajón fuera de las ventas.</p>
                    <form onSubmit={(event) => void registrarMovimiento(event)}>
                      <fieldset disabled={!abierto}>
                        <div className="caja-field">
                          <fieldset>
                            <legend>Tipo de movimiento</legend>
                            <div className="caja-seg">
                            <button type="button" className="is-out" aria-pressed={tipo === "SALIDA"}
                                    onClick={() => cambiarTipo("SALIDA")}>Salida</button>
                            <button type="button" className="is-in" aria-pressed={tipo === "ENTRADA"}
                                    onClick={() => cambiarTipo("ENTRADA")}>Entrada</button>
                            </div>
                          </fieldset>
                        </div>
                        <div className="caja-field">
                          <label htmlFor="caja-concepto">Concepto</label>
                          <select id="caja-concepto" value={concepto} onChange={(e) => setConcepto(e.target.value)}>
                            {tipo === "ENTRADA" ? <option value="APORTACION">Aportación</option> :
                                <><option value="GASTO">Gasto</option><option value="RETIRO">Retiro</option></>}
                            {!modoDiario && <option value="AJUSTE">Ajuste</option>}
                          </select>
                        </div>
                        <div className="caja-field">
                          <label htmlFor="caja-desc">Descripción</label>
                          <input id="caja-desc" value={descripcion} placeholder="Ej. Compra de bolsas"
                                 onChange={(e) => setDescripcion(e.target.value)} maxLength={255} required />
                        </div>
                        <div className="caja-field">
                          <label htmlFor="caja-monto">Monto</label>
                          <div className="caja-money">
                            <span>$</span>
                            <input id="caja-monto" type="number" min="0.01" step="0.01" inputMode="decimal"
                                   value={monto} onChange={(e) => setMonto(e.target.value)} required />
                          </div>
                        </div>
                      </fieldset>
                      <button type="submit" className="caja-btn" disabled={cargando || !abierto}>Guardar movimiento</button>
                    </form>
                  </section>

                  <section className="caja-panel">
                    <h2>Cerrar turno</h2>
                    <p className="caja-panel-sub">Cuenta el efectivo del cajón antes de cerrar.</p>
                    <form onSubmit={(event) => void cerrar(event)}>
                      <fieldset disabled={!abierto}>
                        <div className="caja-field">
                          <label htmlFor="caja-contado">Efectivo contado</label>
                          <div className="caja-money">
                            <span>$</span>
                            <input id="caja-contado" type="number" min="0" step="0.01" inputMode="decimal"
                                   value={efectivoContado} onChange={(e) => setEfectivoContado(e.target.value)} required />
                          </div>
                        </div>
                      </fieldset>
                      <DiferenciaCaja diferencia={diferenciaVivo} />
                      <button type="submit" className="caja-btn" disabled={cargando || !abierto}>
                        {modoDiario ? "Guardar cierre provisional" : "Cerrar y conciliar"}
                      </button>
                    </form>
                  </section>
                </div>

                <section className="caja-panel">
                  <h2>Movimientos del turno</h2>
                  <div className="caja-table-wrap">
                    <table className="caja-table">
                      <thead>
                      <tr><th>Hora</th><th>Tipo</th><th>Concepto</th><th>Descripción</th><th>Usuario</th><th className="num">Monto</th></tr>
                      </thead>
                      <tbody>
                      {turno.movimientos.map((m) => (
                          <tr key={m.id}>
                            <td>{new Date(m.fecha).toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit" })}</td>
                            <td><span className={`caja-pill ${m.tipo === "ENTRADA" ? "is-ok" : "is-bad"}`}>
                          {m.tipo === "ENTRADA" ? "Entrada" : "Salida"}</span></td>
                            <td>{CONCEPTOS[m.concepto] ?? m.concepto}</td>
                            <td>{m.descripcion}</td>
                            <td>{m.usuario}</td>
                            <td className={`num ${m.tipo === "ENTRADA" ? "is-in" : "is-out"}`}>
                              {m.tipo === "ENTRADA" ? "+" : "-"}{money(m.monto)}
                            </td>
                          </tr>
                      ))}
                      {turno.movimientos.length === 0 && (
                          <tr><td colSpan={6} className="caja-empty">Aún no hay gastos, retiros ni aportaciones en este turno.</td></tr>
                      )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </>
          )}

          <TurnosAnteriores turnos={cerrados} />
        </div>
      </Layout>
  );
}