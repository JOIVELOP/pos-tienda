import { useEffect, useState } from "react";
import Layout from "../layout/Layout";
import Modal from "../components/Modal";
import api from "../api/axios";
import "../styles/management.css";

interface Cliente {
  id: number;
  nombre: string;
  telefono: string;
  email: string;
  rfc: string;
  razonSocial: string;
  activo: boolean;
}

const EMPTY: Cliente = {
  id: 0, nombre: "", telefono: "", email: "",
  rfc: "", razonSocial: "", activo: true,
};

export default function Clientes() {
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<Cliente>(EMPTY);
  const [editando, setEditando] = useState(false);
  const [error, setError] = useState("");

  const cargar = async () => {
    try {
      setClientes((await api.get("/clientes")).data);
    } catch {
      setError("No se pudo cargar la lista de clientes.");
    }
  };
  useEffect(() => { void cargar(); }, []);

  const filtrados = clientes.filter((c) =>
    c.nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
    c.rfc?.toLowerCase().includes(busqueda.toLowerCase())
  );

  const abrirNuevo = () => { setForm(EMPTY); setEditando(false); setModal(true); };
  const abrirEditar = (c: Cliente) => { setForm(c); setEditando(true); setModal(true); };

  const guardar = async () => {
    if (!form.nombre) return;
    setError("");
    try {
      if (editando) {
        await api.put(`/clientes/${form.id}`, form);
      } else {
        await api.post("/clientes", form);
      }
      setModal(false);
      await cargar();
    } catch {
      setError("No se pudo guardar el cliente.");
    }
  };

  const eliminar = async (id: number) => {
    if (!confirm("¿Eliminar cliente?")) return;
    setError("");
    try {
      await api.delete(`/clientes/${id}`);
      await cargar();
    } catch {
      setError("No se pudo eliminar el cliente.");
    }
  };

  return (
    <Layout>
      <div className="page-header">
        <h1 className="page-title">Clientes</h1>
        <p className="page-sub">Gestiona tu cartera de clientes</p>
      </div>

      {error && !modal && <p role="alert">{error}</p>}
      <div className="card">
        <div className="card-header card-header-actions">
          <h3 className="card-title">Lista de clientes</h3>
          <div className="toolbar">
            <input
              aria-label="Buscar cliente"
              className="search-input"
              placeholder="Buscar cliente..."
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
            <button type="button" className="btn-primary" onClick={abrirNuevo}>+ Nuevo cliente</button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Teléfono</th>
                <th>Email</th>
                <th>RFC</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtrados.map((c) => (
                <tr key={c.id}>
                  <td>{c.nombre}</td>
                  <td>{c.telefono || "—"}</td>
                  <td>{c.email || "—"}</td>
                  <td><code>{c.rfc || "—"}</code></td>
                  <td>
                    <span className={c.activo ? "badge badge-success" : "badge badge-danger"}>
                      {c.activo ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td>
                    <div className="table-actions">
                      <button type="button" className="btn-sm" onClick={() => abrirEditar(c)}>Editar</button>
                      <button type="button" className="btn-sm btn-danger" onClick={() => void eliminar(c.id)}>Eliminar</button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtrados.length === 0 && (
                <tr><td colSpan={6} className="empty-state">No hay clientes</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <Modal label={editando ? "Editar cliente" : "Nuevo cliente"} onClose={() => setModal(false)}>
            <div className="modal-header">
              <h3>{editando ? "Editar cliente" : "Nuevo cliente"}</h3>
              <button type="button" aria-label="Cerrar" className="modal-close" onClick={() => setModal(false)}>✕</button>
            </div>
            <div className="modal-body">
              {error && <p role="alert">{error}</p>}
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="cliente-nombre">Nombre *</label>
                  <input id="cliente-nombre" value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Nombre completo" />
                </div>
                <div className="form-field">
                  <label htmlFor="cliente-telefono">Teléfono</label>
                  <input id="cliente-telefono" value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} placeholder="55 1234 5678" />
                </div>
                <div className="form-field">
                  <label htmlFor="cliente-email">Email</label>
                  <input id="cliente-email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="correo@ejemplo.com" />
                </div>
                <div className="form-field">
                  <label htmlFor="cliente-rfc">RFC</label>
                  <input id="cliente-rfc" value={form.rfc} onChange={(e) => setForm({ ...form, rfc: e.target.value })} placeholder="XAXX010101000" />
                </div>
                <div className="form-field">
                  <label htmlFor="cliente-razon">Razón social</label>
                  <input id="cliente-razon" value={form.razonSocial} onChange={(e) => setForm({ ...form, razonSocial: e.target.value })} placeholder="Empresa S.A. de C.V." />
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn-secondary" onClick={() => setModal(false)}>Cancelar</button>
              <button type="button" className="btn-primary" onClick={() => void guardar()}>
                {editando ? "Guardar cambios" : "Crear cliente"}
              </button>
            </div>
        </Modal>
      )}
    </Layout>
  );
}