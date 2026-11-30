import { useEffect, useState } from "react";
import Layout from "../layout/Layout";
import api from "../api/axios";

interface Categoria { id: number; nombre: string; }
interface Producto {
  id: number;
  codigo: string;
  nombre: string;
  precioVenta: number;
  precioCompra: number;
  stock: number;
  stockMinimo: number;
  activo: boolean;
  idCategoria?: number;
  nombreCategoria?: string;
}

const EMPTY: Producto = {
  id: 0, codigo: "", nombre: "", precioVenta: 0,
  precioCompra: 0, stock: 0, stockMinimo: 0, activo: true,
};

export default function Productos() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<Producto>(EMPTY);
  const [editando, setEditando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [confirmarEliminar, setConfirmarEliminar] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [cargandoListado, setCargandoListado] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [toastTipo, setToastTipo] = useState<"success" | "error">("success");
  const [errors, setErrors] = useState({ nombre: "", precioVenta: "" });

  const showToast = (msg: string, tipo: "success" | "error" = "success") => {
    setToastTipo(tipo);
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const cargar = async () => {
    setCargandoListado(true);
    try {
      const [productosResponse, categoriasResponse] = await Promise.all([
        api.get("/productos"),
        api.get("/categorias"),
      ]);
      setProductos(productosResponse.data);
      setCategorias(categoriasResponse.data);
    } catch {
      showToast("No se pudo cargar el catálogo", "error");
    } finally {
      setCargandoListado(false);
    }
  };

  useEffect(() => { cargar(); }, []);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModal(false);
        setConfirmar(false);
        setConfirmarEliminar(null);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

  const filtrados = productos.filter((p) =>
    p.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
    p.codigo?.toLowerCase().includes(busqueda.toLowerCase())
  );

  const validate = () => {
    const newErrors = { nombre: "", precioVenta: "" };
    let valid = true;
    if (!form.nombre) { newErrors.nombre = "Nombre requerido"; valid = false; }
    if (!form.precioVenta || form.precioVenta <= 0) { newErrors.precioVenta = "Precio inválido"; valid = false; }
    setErrors(newErrors);
    return valid;
  };

  const abrirNuevo = () => { setForm(EMPTY); setEditando(false); setErrors({ nombre: "", precioVenta: "" }); setModal(true); };
  const abrirEditar = (p: Producto) => { setForm(p); setEditando(true); setErrors({ nombre: "", precioVenta: "" }); setModal(true); };

  const guardar = () => { if (!validate()) return; setConfirmar(true); };

  const guardarDatos = async () => {
    if (editando) {
      const response = await api.put(`/productos/${form.id}`, form);
      return response.data as Producto;
    }

    const response = await api.post("/productos", form);
    return response.data as Producto;
  };

  const eliminarDatos = async () => {
    if (!confirmarEliminar) return;
    await api.delete(`/productos/${confirmarEliminar}`);
  };

  return (
    <Layout>
      <div className="page-header">
        <h1 className="page-title">Productos</h1>
        <p className="page-sub">Gestiona tu catálogo de productos</p>
      </div>

      <div className="card">
        <div className="card-header card-header-actions productos-card-header">
          <div className="productos-card-heading">
            <h3 className="card-title">Catálogo</h3>
            <span className="productos-result-count">
              {cargandoListado ? "Cargando…" : `${filtrados.length} resultado${filtrados.length === 1 ? "" : "s"}`}
            </span>
          </div>
          <div className="toolbar productos-toolbar">
            <input className="search-input productos-search" placeholder="Buscar producto..." value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            <button className="productos-new-button" onClick={abrirNuevo}>+ Nuevo producto</button>
          </div>
        </div>

        <div className="table-wrap productos-table-wrap">
          <table className="table productos-table">
            <thead>
              <tr>
                <th>Producto</th><th>Categoría</th><th>Precio venta</th>
                <th>Stock</th><th>Estado</th><th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargandoListado ? (
                <tr>
                  <td colSpan={6} className="productos-loading-state">
                    <span className="productos-loading-spinner" aria-hidden="true" />
                    Cargando productos...
                  </td>
                </tr>
              ) : filtrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="productos-empty-state">
                    <span className="productos-empty-icon" aria-hidden="true">⌕</span>
                    <strong>{busqueda.trim() ? "No se encontraron coincidencias" : "No hay productos registrados"}</strong>
                    <small>{busqueda.trim() ? `No existen productos para “${busqueda.trim()}”.` : "Agrega el primer producto al catálogo."}</small>
                  </td>
                </tr>
              ) : (
                filtrados.map((p) => {
                  const stockBajo = p.stock <= p.stockMinimo;
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="producto-name-cell">
                          <strong>{p.nombre}</strong>
                          {p.codigo && <code>SKU · {p.codigo}</code>}
                        </div>
                      </td>
                      <td>{p.nombreCategoria || "Sin categoría"}</td>
                      <td><strong className="producto-price">${p.precioVenta?.toFixed(2)}</strong></td>
                      <td>
                        <div className={`producto-stock-cell ${stockBajo ? "is-low" : ""}`}>
                          <span className="producto-stock-number">{p.stock}</span>
                          {stockBajo && <span className="producto-low-stock"><span aria-hidden="true">⚠</span> Bajo</span>}
                        </div>
                      </td>
                      <td>
                        <span className={`producto-status ${p.activo ? "is-active" : "is-inactive"}`}>
                          <span aria-hidden="true" />{p.activo ? "Activo" : "Inactivo"}
                        </span>
                      </td>
                      <td>
                        <div className="table-actions productos-actions">
                          <button className="producto-action producto-action-edit" onClick={() => abrirEditar(p)}>
                            <span aria-hidden="true">✎</span> Editar
                          </button>
                          <button className="producto-action producto-action-delete" onClick={() => setConfirmarEliminar(p.id)}>
                            <span aria-hidden="true">♲</span> Eliminar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL FORM */}
      {modal && (
        <div className="modal-overlay" onClick={() => setModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>{editando ? "Editar producto" : "Nuevo producto"}</h3>
              <button className="modal-close" onClick={() => setModal(false)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="form-field">
                  <label>Nombre *</label>
                  <input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Nombre del producto" className={errors.nombre ? "input-error" : ""} />
                  {errors.nombre && <span className="error">{errors.nombre}</span>}
                </div>
                <div className="form-field">
                  <label>Código de barras</label>
                  <input value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} placeholder="Ej. 7501000..." />
                </div>
                <div className="form-field">
                  <label>Precio venta *</label>
                  <input type="number" value={form.precioVenta} onChange={(e) => setForm({ ...form, precioVenta: +e.target.value })} className={errors.precioVenta ? "input-error" : ""} />
                  {errors.precioVenta && <span className="error">{errors.precioVenta}</span>}
                </div>
                <div className="form-field">
                  <label>Precio compra</label>
                  <input type="number" value={form.precioCompra} onChange={(e) => setForm({ ...form, precioCompra: +e.target.value })} />
                </div>
                <div className="form-field">
                  <label>Stock inicial</label>
                  <input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: +e.target.value })} />
                </div>
                <div className="form-field">
                  <label>Stock mínimo</label>
                  <input type="number" value={form.stockMinimo} onChange={(e) => setForm({ ...form, stockMinimo: +e.target.value })} />
                </div>
                <div className="form-field">
                  <label>Categoría</label>
                  <select
                    value={form.idCategoria ?? ""}
                    onChange={(e) => setForm({
                      ...form,
                      idCategoria: e.target.value ? +e.target.value : undefined,
                    })}
                  >
                    <option value="">Sin categoría</option>
                    {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                  </select>
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn-secondary" onClick={() => setModal(false)}>Cancelar</button>
              <button className="btn-primary" onClick={guardar}>Guardar</button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRMAR GUARDAR */}
      {confirmar && (
        <div className="modal-overlay">
          <div className="modal small">
            {!loading ? (
              <>
                <div className="modal-header">
                  <h3>{editando ? "¿Guardar cambios?" : "¿Crear producto?"}</h3>
                </div>
                <div className="modal-body">
                  <p style={{ color: "#64748b", fontSize: "14px" }}>
                    {editando ? "Se actualizarán los datos del producto." : "Se agregará el producto al catálogo."}
                  </p>
                </div>
                <div className="modal-footer">
                  <button className="btn-secondary" onClick={() => setConfirmar(false)}>Cancelar</button>
                  <button className="btn-primary" onClick={async () => {
                    setLoading(true);
                    await new Promise((r) => setTimeout(r, 500));
                    try {
                      const productoGuardado = await guardarDatos();
                      setProductos((actuales) => editando
                        ? actuales.map((producto) => producto.id === productoGuardado.id ? productoGuardado : producto)
                        : [productoGuardado, ...actuales]);
                      showToast(editando ? "Producto actualizado correctamente" : "Producto creado correctamente");
                      setConfirmar(false);
                      setModal(false);
                      await cargar();
                    } catch {
                      showToast("No se pudo guardar el producto", "error");
                      setConfirmar(false);
                    } finally {
                      setLoading(false);
                    }
                  }}>Confirmar</button>
                </div>
              </>
            ) : (
              <div className="loading-box">
                <div className="spinner" />
                <p>Guardando producto...</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONFIRMAR ELIMINAR */}
      {confirmarEliminar && (
        <div className="modal-overlay" onClick={() => !loading && setConfirmarEliminar(null)}>
          <div className="modal small producto-delete-modal" onClick={(e) => e.stopPropagation()}>
            {!loading ? (
              <>
                <div className="producto-delete-icon" aria-hidden="true">♲</div>
                <div className="modal-header producto-delete-header">
                  <h3>Eliminar producto</h3>
                  <button className="modal-close" onClick={() => setConfirmarEliminar(null)}>✕</button>
                </div>
                <div className="modal-body producto-delete-body">
                  <p>¿Deseas eliminar este producto?</p>
                  <span>Esta acción no se puede deshacer.</span>
                </div>
                <div className="modal-footer">
                  <button className="btn-secondary" onClick={() => setConfirmarEliminar(null)}>Cancelar</button>
                  <button className="producto-delete-confirm" onClick={async () => {
                    setLoading(true);
                    await new Promise((r) => setTimeout(r, 500));
                    try {
                      await eliminarDatos();
                      setProductos((actuales) => actuales.filter((producto) => producto.id !== confirmarEliminar));
                      showToast("Producto eliminado");
                      setConfirmarEliminar(null);
                      await cargar();
                    } catch {
                      showToast("No se pudo eliminar el producto", "error");
                    } finally {
                      setLoading(false);
                    }
                  }}>Eliminar</button>
                </div>
              </>
            ) : (
              <div className="loading-box">
                <div className="spinner" />
                <p>Eliminando producto...</p>
              </div>
            )}
          </div>
        </div>
      )}

      {toast && <div className={`toast ${toastTipo}`}>{toast}</div>}
    </Layout>
  );
}