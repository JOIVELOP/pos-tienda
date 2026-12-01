import { useEffect, useState } from "react";
import Layout from "../layout/Layout";
import Modal from "../components/Modal";
import api from "../api/axios";
import "../styles/management.css";

interface Proveedor {
  id: number;
  nombre: string;
  rfc: string;
  telefono: string;
  email: string;
  direccion: string;
  activo: boolean;
}

const EMPTY: Proveedor = {
  id: 0, nombre: "", rfc: "", telefono: "",
  email: "", direccion: "", activo: true,
};

export default function Proveedores() {
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<Proveedor>(EMPTY);
  const [editando, setEditando] = useState(false);
  const [error, setError] = useState("");

  const cargar = async () => {
    try {
      setProveedores((await api.get("/proveedores")).data);
    } catch {
      setError("No se pudo cargar la lista de proveedores.");
    }
  };
  useEffect(() => { void cargar(); }, []);

  const filtrados = proveedores.filter((p) =>
    p.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
    p.rfc?.toLowerCase().includes(busqueda.toLowerCase())
  );

  const abrirNuevo = () => { setForm(EMPTY); setEditando(false); setModal(true); };
  const abrirEditar = (p: Proveedor) => { setForm(p); setEditando(true); setModal(true); };

  const guardar = async () => {
    if (!form.nombre) return;
    setError("");
    try {
      if (editando) {
        await api.put(`/proveedores/${form.id}`, form);
      } else {
        await api.post("/proveedores", form);
      }
      setModal(false);
      await cargar();
    } catch {
      setError("No se pudo guardar el proveedor.");
    }
  };

  const eliminar = async (id: number) => {
    if (!confirm("¿Eliminar proveedor?")) return;
    setError("");
    try {
      await api.delete(`/proveedores/${id}`);
      await cargar();
    } catch {
      setError("No se pudo eliminar el proveedor.");
    }
  };

  return (
    <Layout>
      <div className="page-header">
        <h1 className="page-title">Proveedores</h1>
        <p className="page-sub">Gestiona tus proveedores</p>
      </div>

      {error && !modal && <p role="alert">{error}</p>}
      <div className="card">
        <div className="card-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h3 className="card-title">Lista de proveedores</h3>
          <div style={{ display: "flex", gap: "10px" }}>
            <input
              aria-label="Buscar proveedor"
              className="search-input"
              placeholder="Buscar proveedor..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
            <button type="button" className="btn-primary" onClick={abrirNuevo}>+ Nuevo proveedor</button>
          </div>
        </div>

        <table className="table">
          <thead>
            <tr>
              <th>Nombre</th>
              <th>RFC</th>
              <th>Teléfono</th>
              <th>Email</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filtrados.map((p) => (
              <tr key={p.id}>
                <td>{p.nombre}</td>
                <td><code>{p.rfc || "—"}</code></td>
                <td>{p.telefono || "—"}</td>
                <td>{p.email || "—"}</td>
                <td>
                  <span className={p.activo ? "badge badge-success" : "badge badge-danger"}>
                    {p.activo ? "Activo" : "Inactivo"}
                  </span>
                </td>
                <td>
                  <div style={{ display: "flex", gap: "6px" }}>
                    <button type="button" className="btn-sm" onClick={() => abrirEditar(p)}>Editar</button>
                    <button type="button" className="btn-sm btn-danger" onClick={() => void eliminar(p.id)}>Eliminar</button>
                  </div>
                </td>
              </tr>
            ))}
            {filtrados.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: "center", color: "#64748b", padding: "32px" }}>
                No hay proveedores
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {modal && (
        <Modal label={editando ? "Editar proveedor" : "Nuevo proveedor"} onClose={() => setModal(false)}>
            <div className="modal-header">
              <h3>{editando ? "Editar proveedor" : "Nuevo proveedor"}</h3>
              <button type="button" aria-label="Cerrar" className="modal-close" onClick={() => setModal(false)}>✕</button>
            </div>
            <div className="modal-body">
              {error && <p role="alert">{error}</p>}
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="proveedor-nombre">Nombre *</label>
                  <input id="proveedor-nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Nombre del proveedor" />
                </div>
                <div className="form-field">
                  <label htmlFor="proveedor-rfc">RFC</label>
                  <input id="proveedor-rfc" value={form.rfc} onChange={(e) => setForm({ ...form, rfc: e.target.value })} placeholder="RFC del proveedor" />
                </div>
                <div className="form-field">
                  <label htmlFor="proveedor-telefono">Teléfono</label>
                  <input id="proveedor-telefono" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} placeholder="55 1234 5678" />
                </div>
                <div className="form-field">
                  <label htmlFor="proveedor-email">Email</label>
                  <input id="proveedor-email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="contacto@proveedor.com" />
                </div>
                <div className="form-field" style={{ gridColumn: "span 2" }}>
                  <label htmlFor="proveedor-direccion">Dirección</label>
                  <input id="proveedor-direccion" value={form.direccion} onChange={(e) => setForm({ ...form, direccion: e.target.value })} placeholder="Calle, colonia, ciudad" />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-secondary" onClick={() => setModal(false)}>Cancelar</button>
              <button type="button" className="btn-primary" onClick={() => void guardar()}>
                {editando ? "Guardar cambios" : "Crear proveedor"}
              </button>
            </div>
        </Modal>
      )}
    </Layout>
  );
}