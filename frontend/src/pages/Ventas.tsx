import { useCallback, useEffect, useRef, useState } from "react";
  import { Link } from "react-router-dom";
  import Layout from "../layout/Layout";
  import Modal from "../components/Modal";
  import api from "../api/axios";
  import { AxiosError } from "axios";
  import logo from "../assets/bolsa.png";
  import "../styles/ventas.css";
  import { leerDiario, propio, registrar, sincronizar, pendientes } from "../offline/diario";

  interface Producto {
    id: number;
    codigo: string;
    nombre: string;
    precioVenta: number;
    stock: number;
    stockMinimo?: number;
    promocionTipo?: string;
    promocionValor?: number;
    promocionNombre?: string;
  }

  interface ItemCarrito {
    producto: Producto;
    cantidad: number;
    subtotal: number;
  }

  interface DetalleVenta {
    id: number;
    idProducto: number;
    nombreProducto: string;
    cantidad: number;
    subtotal: number;
    precioUnitario: number;
  }

  interface VentaResponse {
    id: number;
    folio: string;
    fecha: string;
    total: number;
    detalles: DetalleVenta[];
  }

  interface PromocionVigente {
    id: number;
    idProducto: number;
    nombre: string;
    nombreProducto: string;
    tipo: "PORCENTAJE" | "MONTO_FIJO" | "DOS_X_UNO";
    valor: number;
  }

  interface VentaReciente extends VentaResponse {
    nombreCliente: string | null;
    nombreUsuario: string | null;
    metodoPago: string;
    estatus: string;
  }

  const moneda = (valor: number) =>
    new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(valor);

  interface RecientesProps {
    readonly cargando: boolean;
    readonly error: string;
    readonly ventas: readonly VentaReciente[];
    readonly puedeDevolver: boolean;
  }

  function ListadoVentasRecientes({ cargando, error, ventas, puedeDevolver }: RecientesProps) {
    if (cargando) return <output className="ventas-recientes-status">Cargando ventas recientes...</output>;
    if (error) return <div className="ventas-recientes-status ventas-recientes-error" role="alert">{error}</div>;
    if (ventas.length === 0) return <div className="ventas-recientes-status">Todavía no hay ventas registradas.</div>;
    return (
      <div className="ventas-recientes-wrap">
        <table className="table ventas-recientes-table">
          <thead><tr>
            <th scope="col">Folio</th><th scope="col">Fecha</th><th scope="col">Cliente</th>
            <th scope="col">Vendedor</th><th scope="col">Artículos</th><th scope="col">Pago</th>
            <th scope="col">Total</th><th scope="col">Estado</th>
            {puedeDevolver && <th scope="col">Devolución</th>}
          </tr></thead>
          <tbody>{ventas.map((venta) => (
            <tr key={venta.id}>
              <td><strong className="ventas-recientes-folio">{venta.folio}</strong></td>
              <td>{new Date(venta.fecha).toLocaleString("es-MX")}</td>
              <td>{venta.nombreCliente || "Público en general"}</td>
              <td>{venta.nombreUsuario || "Sin vendedor"}</td>
              <td><details className="ventas-recientes-items">
                <summary>{venta.detalles.reduce((cantidad, detalle) => cantidad + detalle.cantidad, 0)} unidad(es)</summary>
                <ul>{venta.detalles.map((detalle) => (
                  <li key={detalle.id}>{detalle.cantidad} × {detalle.nombreProducto} · {moneda(detalle.subtotal)}</li>
                ))}</ul>
              </details></td>
              <td>{venta.metodoPago}</td>
              <td className="ventas-recientes-total">{moneda(venta.total)}</td>
              <td><span className={`ventas-recientes-state ${venta.estatus === "COMPLETADA" ? "is-completed" : ""}`}>{venta.estatus}</span></td>
              {puedeDevolver && <td>{venta.estatus === "COMPLETADA" ? (
                <Link className="btn-secondary" to={`/devoluciones?folio=${encodeURIComponent(venta.folio)}`}>Devolver</Link>
              ) : <span className="ventas-recientes-note">No disponible</span>}</td>}
            </tr>
          ))}</tbody>
        </table>
      </div>
    );
  }

  export default function Ventas() {
    const user = JSON.parse(localStorage.getItem("user") || "{}");
    const [clientes, setClientes] = useState<{id: number; nombre: string}[]>([]);
    const [idCliente, setIdCliente] = useState<number | null>(null);
    const [productos, setProductos] = useState<Producto[]>([]);
    const [busqueda, setBusqueda] = useState("");
    const [carrito, setCarrito] = useState<ItemCarrito[]>([]);
    const [metodoPago, setMetodoPago] = useState("EFECTIVO");
    const [efectivo, setEfectivo] = useState(0);
    const [ticketVisible, setTicketVisible] = useState(false);
    const [ultimaVenta, setUltimaVenta] = useState<VentaResponse | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [efectivoVenta, setEfectivoVenta] = useState(0);
    const [turnoAbierto, setTurnoAbierto] = useState(false);
    const [verificandoTurno, setVerificandoTurno] = useState(true);
    const [modoDiario, setModoDiario] = useState(false);
    const [procesando, setProcesando] = useState(false);
    const cobrando = useRef(false);
    const [ventasRecientes, setVentasRecientes] = useState<VentaReciente[]>([]);
    const [cargandoRecientes, setCargandoRecientes] = useState(true);
    const [errorRecientes, setErrorRecientes] = useState("");
    const solicitudRecientes = useRef(0);
    const puedeDevolver = ["ADMINISTRADOR", "ENCARGADO"].includes(user.rol);

    const cargarRecientes = useCallback(async () => {
      const solicitud = ++solicitudRecientes.current;
      setCargandoRecientes(true);
      setErrorRecientes("");
      try {
        const response = await api.get<VentaReciente[]>("/ventas/recientes");
        if (solicitud === solicitudRecientes.current) setVentasRecientes(response.data);
      } catch {
        if (solicitud === solicitudRecientes.current) {
          setVentasRecientes([]);
          setErrorRecientes("No se pudieron consultar las ventas recientes. Revisa la conexión con el servidor y vuelve a intentar.");
        }
      } finally {
        if (solicitud === solicitudRecientes.current) setCargandoRecientes(false);
      }
    }, []);

    useEffect(() => {
      void cargarRecientes();
      const actualizar = () => { void cargarRecientes(); };
      window.addEventListener("online", actualizar);
      window.addEventListener("diario", actualizar);
      return () => {
        window.removeEventListener("online", actualizar);
        window.removeEventListener("diario", actualizar);
        solicitudRecientes.current++;
      };
    }, [cargarRecientes]);

    useEffect(() => {
      const cargar = async () => {
        try {
          const diario = await leerDiario();
          if (diario && (!diario.sesion.cerrada || pendientes(diario).length)) {
            propio(diario);
            setModoDiario(true);
            setProductos(diario.sesion.productos);
            setClientes([]);
            setIdCliente(null);
            setMetodoPago("EFECTIVO");
            setTurnoAbierto(!diario.sesion.cerrada);
            return;
          }
          setModoDiario(false);
          const [catalogo, clientes, turno, promociones] = await Promise.all([
            api.get("/productos"),
            api.get("/clientes"),
            api.get("/caja/actual"),
            api.get("/promociones/vigentes"),
          ]);
          const vigentes = promociones.data as PromocionVigente[];
          const productosConPromocion = catalogo.data.map((producto: Producto) => {
            const promocion = vigentes.find((p) => p.idProducto === producto.id);
            return promocion ? {
              ...producto,
              promocionTipo: promocion.tipo,
              promocionValor: Number(promocion.valor),
              promocionNombre: promocion.nombre,

            } : producto;
          });
          setProductos(productosConPromocion);
          setClientes(clientes.data);
          setTurnoAbierto(turno.status !== 204);
        } catch (error) {
          setTurnoAbierto(false);
          setErrorMsg(error instanceof Error ? error.message : "No se pudo cargar la caja.");
        } finally { setVerificandoTurno(false); }
      };
      void cargar();
      const actualizar = () => { void cargar(); };
      window.addEventListener("diario", actualizar);
      return () => window.removeEventListener("diario", actualizar);
    }, []);

    
    const filtrados = productos.filter(
      (p) =>
        p.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
        p.codigo?.toLowerCase().includes(busqueda.toLowerCase())
    );

    // ✅ agregar producto
    const agregarAlCarrito = (producto: Producto) => {
      setErrorMsg(null);

      setCarrito((prev) => {
        const existe = prev.find(
          (i) => i.producto.id === producto.id
        );

        const cantidadActual = existe ? existe.cantidad : 0;

        if (cantidadActual + 1 > producto.stock) {
          setErrorMsg(
            `Stock insuficiente para: ${producto.nombre}`
          );
          return prev;
        }

        if (existe) {
          const nuevaCantidad = existe.cantidad + 1;
          const promo = calcularPrecioPromocional(producto, nuevaCantidad);
          return prev.map((i) => i.producto.id === producto.id
            ? { ...i, cantidad: nuevaCantidad, subtotal: promo.subtotal }
            : i);
        }

        const promoInicial = calcularPrecioPromocional(producto, 1);
        return [
          ...prev,
          {
            producto,
            cantidad: 1,
            subtotal: promoInicial.subtotal,
          },
        ];
      });
    };

    // ✅ cambiar cantidad
    const cambiarCantidad = (
      id: number,
      cantidad: number
    ) => {
      const item = carrito.find(
        (i) => i.producto.id === id
      );
      if (!item) return;

      if (Number.isNaN(cantidad)) return;

      if (cantidad > item.producto.stock) {
        setErrorMsg(
          `Stock insuficiente para: ${item.producto.nombre}`
        );
        cantidad = item.producto.stock;
      }

      if (cantidad < 1) {
        quitarDelCarrito(id);
        return;
      }

      setCarrito((prev) =>
        prev.map((i) => {
          if (i.producto.id !== id) return i;
          const promo = calcularPrecioPromocional(i.producto, cantidad);
          return { ...i, cantidad, subtotal: promo.subtotal };
        })
      );
    };

    const quitarDelCarrito = (id: number) => {
      setCarrito((prev) =>
        prev.filter((i) => i.producto.id !== id)
      );
    };

    const total = carrito.reduce(
      (s, i) => s + i.subtotal,
      0
    );
    const cambio = efectivo - total;

    const redondearPrecio = (valor: number) => Math.round(valor * 100) / 100;

    const calcularPrecioPromocional = (producto: Producto, cantidad = 1) => {
      if (!producto.promocionTipo) {
        return {
          precioUnitario: producto.precioVenta,
          subtotal: redondearPrecio(producto.precioVenta * cantidad),
          descuento: 0,
        };
      }

      const valor = Number(producto.promocionValor || 0);
      if (producto.promocionTipo === "PORCENTAJE") {
        const precioUnitario = redondearPrecio(producto.precioVenta * (1 - valor / 100));
        const subtotal = redondearPrecio(precioUnitario * cantidad);
        return { precioUnitario, subtotal, descuento: redondearPrecio(producto.precioVenta * cantidad - subtotal) };
      }

      if (producto.promocionTipo === "MONTO_FIJO") {
        const precioUnitario = redondearPrecio(Math.max(producto.precioVenta - valor, 0));
        const subtotal = redondearPrecio(precioUnitario * cantidad);
        return { precioUnitario, subtotal, descuento: redondearPrecio(producto.precioVenta * cantidad - subtotal) };
      }

      const pares = Math.floor(cantidad / 2);
      const subtotal = redondearPrecio(producto.precioVenta * cantidad - producto.precioVenta * pares);
      return { precioUnitario: producto.precioVenta, subtotal, descuento: redondearPrecio(producto.precioVenta * pares) };
    };

    // ✅ PROCESAR VENTA
    const procesarVenta = async () => {
      if (carrito.length === 0 || cobrando.current) return;

      if (
        metodoPago === "EFECTIVO" &&
        efectivo < total
      ) {
        setErrorMsg(
          "El efectivo recibido es menor al total"
        );
        return;
      }

      const dto = {
        metodoPago,
        idCliente,
        subtotal: total,
        total,
        descuento: 0,
        detalles: carrito.map((i) => ({
          idProducto: i.producto.id,
          cantidad: i.cantidad,
          precioUnitario:
            i.producto.precioVenta,
          subtotal: i.subtotal,
          descuento: 0,
        })),
      };

      cobrando.current = true;
      setProcesando(true);
      try {
        if (modoDiario) {
          if (metodoPago !== "EFECTIVO") throw new Error("La caja preparada admite solo efectivo.");
          const operacion = await registrar("VENTA", Math.round(total * 100) / 100, "Venta de mostrador",
            carrito.map(i => ({ idProducto: i.producto.id, cantidad: i.cantidad })));
          setUltimaVenta({
            id: 0, folio: `PROVISIONAL ${operacion.id}`, fecha: operacion.captura,
            total: operacion.monto,
            detalles: carrito.map(i => ({
              id: i.producto.id, idProducto: i.producto.id, nombreProducto: i.producto.nombre,
              cantidad: i.cantidad, precioUnitario: i.producto.precioVenta,
              subtotal: Math.round(i.subtotal * 100) / 100,
            })),
          });
          setEfectivoVenta(efectivo);
          setCarrito([]);
          setBusqueda("");
          setEfectivo(0);
          setTicketVisible(true);
          void sincronizar().catch(error => setErrorMsg(
            error instanceof Error ? error.message : "Venta guardada localmente, sincronización pendiente."));
          return;
        }
        const res = await api.post("/ventas", dto);

        setUltimaVenta(res.data);
        void cargarRecientes();

        // ✅ alerta stock agotado
        res.data.detalles.forEach(
          (d: DetalleVenta) => {
            const prod = productos.find(
              (p) => p.id === d.idProducto
            );

            if (
              prod &&
              prod.stock - d.cantidad <= 0
            ) {
              setErrorMsg(
                `⚠️ ${d.nombreProducto} se quedó sin stock`
              );
            }
          }
        );

        await api
          .get("/productos")
          .then((r) => setProductos(r.data));

        setEfectivoVenta(efectivo);
        setCarrito([]);
        setBusqueda("");
        setEfectivo(0);
        setTicketVisible(true);

        setTimeout(() => {
          window.print();
        }, 300);


      } catch (error) {
        const err = error as AxiosError<{
          message?: string;
          error?: string;
        }>;

        const msg =
          err.response?.data?.error ||
          err.response?.data?.message ||
          (error instanceof Error ? error.message : "") ||
          "Error al procesar la venta";

        setErrorMsg(msg);
      } finally {
        cobrando.current = false;
        setProcesando(false);
      }
    
    };

    return (
      <Layout>
        {!verificandoTurno && !turnoAbierto && (
          <div className="ventas-turno-alert" role="alert">
            <div>
              <strong>Abre tu turno de caja antes de cobrar.</strong>
              <p>Las ventas se registran dentro de un turno para poder conciliar el efectivo al cierre.</p>
            </div>
            <Link className="btn-primary" to="/caja">Ir a caja</Link>
          </div>
        )}
        <div className="ventas-pos-grid pos-grid">

          {/* PRODUCTOS */}
          <div className="pos-productos ventas-productos">
            <div className="card ventas-products-card">

              <div className="card-header ventas-products-header">
                <input
                  aria-label="Buscar producto"
                  className="search-input ventas-search"
                  placeholder="Buscar producto..."
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                />
              </div>

              <div className="productos-grid ventas-products-grid">
                {filtrados.map((p) => {
                  const lowStock = p.stock > 0 && p.stock <= (p.stockMinimo || 0);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      className={`ventas-product-card producto-card ${lowStock ? "is-low" : ""} ${p.stock === 0 ? "is-empty" : ""}`}
                      disabled={p.stock === 0}
                      onClick={() => agregarAlCarrito(p)}
                    >
                      <div className="producto-nombre">{p.nombre}</div>
                      {p.promocionTipo && (
                        <div className="ventas-promo-badge">{p.promocionNombre || (p.promocionTipo === "DOS_X_UNO" ? "2x1" : "Promoción")}</div>
                      )}
                      {p.promocionTipo ? (
                        <>
                          <div className="producto-precio ventas-promo-price">
                            ${calcularPrecioPromocional(p, 1).precioUnitario.toFixed(2)}
                          </div>
                          <div className="ventas-original-price">${p.precioVenta.toFixed(2)}</div>
                        </>
                      ) : (
                        <div className="producto-precio">${p.precioVenta.toFixed(2)}</div>
                      )}

                      <div className="producto-stock">
                        Stock: {p.stock}
                        {lowStock && <span className="ventas-low-stock">⚠️ Bajo</span>}
                      </div>
                    </button>
                  );
                })}
              </div>

            </div>
          </div>

          {/* CARRITO */}
          <div className="pos-carrito ventas-carrito">
            <div className="card ventas-cart-card">

              <div className="card-header">
                <h3 className="card-title">🛒 Carrito</h3>
                <span className="ventas-cart-count">{carrito.length} artículo(s)</span>
              </div>

              <div className="carrito-items">
                {carrito.length === 0 && (
                  <div className="carrito-empty">Agrega productos para iniciar la venta</div>
                )}

                {carrito.map((item) => (
                  <div key={item.producto.id} className="carrito-item">
                    <div className="carrito-item-nombre">{item.producto.nombre}</div>

                    <div className="carrito-item-controles">
                      <button className="qty-btn" type="button" onClick={() => cambiarCantidad(item.producto.id, item.cantidad - 1)}>−</button>
                      <input
                        aria-label={`Cantidad de ${item.producto.nombre}`}
                        type="number"
                        className="qty-input"
                        value={item.cantidad}
                        min={1}
                        max={item.producto.stock}
                        onChange={(e) => cambiarCantidad(item.producto.id, Number(e.target.value))}
                      />{" "}
                      <button className="qty-btn" type="button" onClick={() => cambiarCantidad(item.producto.id, item.cantidad + 1)}>+</button>
                    </div>

                    <div className="carrito-item-precio">${item.subtotal.toFixed(2)}</div>

                    <button className="carrito-remove" type="button" aria-label={`Quitar ${item.producto.nombre}`} onClick={() => quitarDelCarrito(item.producto.id)}>✕</button>
                  </div>
                ))}
              </div>

              <div className="carrito-footer">
                <div className="carrito-total">
                  <span>Total</span>
                  <span className="total-amount">${total.toFixed(2)}</span>
                </div>

                <div className="form-field">
                  <label htmlFor="venta-metodo">Método de pago</label>
                  <select id="venta-metodo" disabled={modoDiario} value={metodoPago} onChange={(e) => setMetodoPago(e.target.value)}>
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="TARJETA">Tarjeta</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="venta-cliente">Cliente</label>
                  <select id="venta-cliente" value={idCliente || ""} onChange={(e) => setIdCliente(e.target.value ? +e.target.value : null)}>
                    <option value="">Público en general</option>
                    {clientes.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                  </select>
                </div>

                {metodoPago === "EFECTIVO" && (
                  <div className="form-field">
                    <label htmlFor="venta-efectivo">Efectivo recibido</label>
                    <input
                      id="venta-efectivo"
                      type="number"
                      value={efectivo}
                      onChange={(e) => setEfectivo(Number(e.target.value))}
                      className={efectivo > 0 && efectivo < total ? "input-error" : ""}
                    />
                    {efectivo > 0 && <span className="ventas-change">Cambio: ${cambio.toFixed(2)}</span>}
                  </div>
                )}

                <button
                  type="button"
                  className="btn-primary ventas-cobrar"
                  disabled={procesando || !turnoAbierto || carrito.length === 0 || total <= 0 || (metodoPago === "EFECTIVO" && efectivo < total)}
                  onClick={() => void procesarVenta()}
                >
                  Cobrar ${total.toFixed(2)}
                </button>
              </div>
            </div>
          </div>

        </div>

        <section className="card ventas-recientes" aria-labelledby="ventas-recientes-title">
          <div className="card-header">
            <div>
              <h3 className="card-title" id="ventas-recientes-title">Últimas 10 ventas</h3>
              <p className="ventas-recientes-note">Consulta el folio y los artículos para identificar una devolución. Solo incluye ventas confirmadas por el servidor.</p>
            </div>
            <button type="button" className="btn-secondary" disabled={cargandoRecientes}
              onClick={() => void cargarRecientes()}>Actualizar</button>
          </div>
          <ListadoVentasRecientes cargando={cargandoRecientes} error={errorRecientes}
            ventas={ventasRecientes} puedeDevolver={puedeDevolver} />
        </section>

        {/* ERROR */}
        {errorMsg && (
  <Modal label="Atención" className="ticket" onClose={() => setErrorMsg(null)}>

      <div className="ticket-header">
        <h2 style={{ color: "#dc2626" }}>⚠️ Atención</h2>
      </div>

      <div className="ticket-divider" />

      <p style={{ textAlign: "center", margin: "16px 0" }}>
        {errorMsg}
      </p>

      <button
        type="button"
        className="btn-primary"
        style={{ width: "100%" }}
        onClick={() => setErrorMsg(null)}
      >
        Aceptar
      </button>

  </Modal>
)}

        {/* TICKET */}
{ticketVisible && ultimaVenta && (
  <Modal label={`Ticket ${ultimaVenta.folio}`} className="ticket" onClose={() => setTicketVisible(false)}>

        <div className="ticket-header">
          <img src={logo} alt="Tienda" 
            style={{
              width: "50px",
              display: "block",
              margin: "0 auto 6px auto"
            }}
          />

      <h2>🏪 TIENDITA DE PRUEBA 🏪</h2>
      <p style={{ fontSize: "12px" }}>
        CP 52420 - León Guzmán No. 5
      </p>
      <p style={{ fontSize: "12px" }}>
        San Ramón, Tenancingo de Degollado
      </p>
      <p style={{ fontSize: "12px", marginBottom: "8px" }}>
        Estado de México
      </p>
      <p>Folio: {ultimaVenta.folio}</p>
      <p>{new Date(ultimaVenta.fecha).toLocaleString("es-MX")}</p>
    </div>
<div className="ticket-row">
  <span>Cliente:</span>
  <span>{clientes.find(c => c.id === idCliente)?.nombre || "Público en general"}</span>
</div>
      <div className="ticket-divider" />

      <table className="ticket-table">
        <thead>
          <tr>
            <th>Producto</th>
            <th>Cant.</th>
            <th>Total</th>
          </tr>
        </thead>

        <tbody>
          {ultimaVenta.detalles.map((d) => (
            <tr key={d.id}>
              <td>{d.nombreProducto}</td>
              <td>{d.cantidad}</td>
              <td>${d.subtotal.toFixed(2)}</td>
            </tr>
          ))}

        </tbody>
      </table>

    <div className="ticket-divider" />

    <div className="ticket-row ">
      <span>TIPO DE PAGO:</span>
      <span>{metodoPago}</span>
    </div>

    <div className="ticket-row ticket-total">
      <span>TOTAL</span>
      <span>${ultimaVenta.total.toFixed(2)}</span>
    </div>

      {metodoPago === "EFECTIVO" && (
        <>
          <div className="ticket-total">
            <span>EFECTIVO</span>
            <span>${efectivoVenta.toFixed(2)}</span>
          </div>

          <div className="ticket-total">
            <span>CAMBIO</span>
            <span style={{ color: "#16a34a" }}>
              ${(efectivoVenta - ultimaVenta.total).toFixed(2)}
            </span>
          </div>
        </>
      )}

      <p style={{ fontSize: "13px", textAlign: "center" }}>
        Le atendió:
      </p>

      <p style={{ fontWeight: "bold", textAlign: "center" }}>
        {user?.nombre || " Usuario " }
      </p>
      
      <p style={{ fontSize: "11px", textAlign: "center", marginTop: "6px" }}>
        Conserve su ticket para cualquier aclaración.
      </p>

      <p className="ticket-gracias">¡Gracias por su compra!</p>
       <p className="ticket-gracias">¡Síguenos en Facebook e Instagram como: @TuTienda!</p>

      <div style={{ display: "flex", gap: "10px", marginTop: "16px" }}>

      <button
        type="button"
        className="btn-secondary no-print"
        onClick={() => window.print()}
      >
        🖨️ Imprimir
      </button>


        <button
          type="button"
          className="btn-primary no-print "
          style={{ flex: 2 }}
          onClick={() => setTicketVisible(false)}
        >
          Cerrar
        </button>
      </div>

  </Modal>
)}
      </Layout>
    );
  }