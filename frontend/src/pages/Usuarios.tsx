    import { useEffect, useState } from "react";
    import { isAxiosError } from "axios";
    import Layout from "../layout/Layout";
    import Modal from "../components/Modal";
    import api from "../api/axios";
    import "../styles/management.css";

    interface Usuario {
    id: number;
    nombre: string;
    apellido: string;
    username: string;
    password: string;
    rol: string;
    activo: boolean;
    }

    const EMPTY: Usuario = {
    id: 0,
    nombre: "",
    apellido: "",
    username: "",
    password: "",
    rol: "EMPLEADO",
    activo: true,
    };

    function mensajeError(error: unknown): string {
        if (isAxiosError<unknown>(error)) {
            if (error.code === "ECONNABORTED") {
                return "El servidor tardó demasiado en responder. Actualiza la lista antes de reintentar para comprobar si se guardó.";
            }
            if (!error.response) return "No se pudo contactar al servidor. Revisa la conexión y la URL del backend.";
            if (error.response.status === 401) return "La sesión no es válida. Inicia sesión de nuevo.";
            if (error.response.status === 403) return "No tienes autorización. Se requiere una cuenta activa con rol ADMINISTRADOR.";
            if (error.response.status === 400 && typeof error.response.data === "object" && error.response.data !== null) {
                const mensajes = Object.values(error.response.data)
                    .filter((value): value is string => typeof value === "string");
                if (mensajes.length) return mensajes.join(" ");
            }
            return `La operación falló (HTTP ${error.response.status}). Revisa el registro del backend para conocer la causa.`;
        }
        return "No se pudo completar la operación. Revisa la consola y el registro del backend.";
    }

    export default function Usuarios() {

    const [usuarios, setUsuarios] = useState<Usuario[]>([]);
    const [modal, setModal] = useState(false);
    const [form, setForm] = useState<Usuario>(EMPTY);
    const [editando, setEditando] = useState(false);

    const [confirmar, setConfirmar] = useState(false);
    const [confirmarEliminar, setConfirmarEliminar] = useState<number | null>(null);
    const [loading, setLoading] = useState(false);
    const [errorOperacion, setErrorOperacion] = useState("");

    // ✅ TOAST
    const [toast, setToast] = useState<string | null>(null);

    const [errors, setErrors] = useState({
        nombre: "",
        apellido: "",
        username: "",
        password: "",
    });

    const showToast = (message: string) => {
        setToast(message);
        setTimeout(() => setToast(null), 2000);
    };

    const cargar = async () => {
        try {
            const response = await api.get<Usuario[]>("/usuarios");
            setUsuarios(response.data);
        } catch (error) {
            setErrorOperacion(`No se pudo actualizar la lista. ${mensajeError(error)}`);
        }
    };

    useEffect(() => {
        void cargar();
    }, []);

    const abrirNuevo = () => {
        setErrorOperacion("");
        setForm(EMPTY);
        setEditando(false);
        setModal(true);
    };

    const abrirEditar = (u: Usuario) => {
        setErrorOperacion("");
        setForm({ ...u, password: "" });
        setEditando(true);
        setModal(true);
    };

    const validate = () => {
        const newErrors = {
        nombre: "",
        apellido: "",
        username: "",
        password: "",
        };

        let valid = true;

        if (!form.nombre) {
        newErrors.nombre = "Nombre requerido";
        valid = false;
        }

        if (!form.apellido) {
        newErrors.apellido = "Apellido requerido";
        valid = false;
        }

        if (!form.username) {
        newErrors.username = "Username requerido";
        valid = false;
        }

        if (!form.password) {
        newErrors.password = "Contraseña requerida";
        valid = false;
        }

        setErrors(newErrors);
        return valid;
    };

    const guardar = () => {
        if (!validate()) return;
        setConfirmar(true);
    };

        const guardarDatos = async () => {
            if (editando) {
                await api.put(`/usuarios/${form.id}`, form);
            } else {
                const { id, ...nuevo } = form;
                await api.post("/usuarios", nuevo);
            }
        };

    const eliminar = (id: number) => {
        setErrorOperacion("");
        setConfirmarEliminar(id);
    };

    const eliminarDatos = async () => {
        if (!confirmarEliminar) return;
        await api.delete(`/usuarios/${confirmarEliminar}`);
    };

    const confirmarGuardado = async () => {
        setLoading(true);
        setErrorOperacion("");
        try {
            await guardarDatos();
            showToast(editando ? "Usuario actualizado correctamente" : "Usuario agregado correctamente");
            setConfirmar(false);
            setModal(false);
            await cargar();
        } catch (error) {
            setErrorOperacion(mensajeError(error));
        } finally {
            setLoading(false);
        }
    };

    const confirmarBorrado = async () => {
        setLoading(true);
        setErrorOperacion("");
        try {
            await eliminarDatos();
            showToast("🗑️ Usuario eliminado");
            setConfirmarEliminar(null);
            await cargar();
        } catch (error) {
            setErrorOperacion(mensajeError(error));
        } finally {
            setLoading(false);
        }
    };

    const rolColor: Record<string, string> = {
        ADMINISTRADOR: "badge-danger",
        EMPLEADO: "badge-success",
        ENCARGADO: "badge-warning",
    };

    return (
        <Layout>

        <div className="page-header">
            <h1 className="page-title">Usuarios</h1>
            <p className="page-sub">Gestiona los accesos al sistema</p>
        </div>

        {errorOperacion && !modal && !confirmar && !confirmarEliminar && (
            <div className="card" role="alert" style={{ padding: 16, color: "#b91c1c" }}>
                {errorOperacion}
                <button type="button" className="btn-secondary" onClick={() => {
                    setErrorOperacion("");
                    void cargar();
                }}>Actualizar lista</button>
            </div>
        )}

        <div className="card">
            <div className="card-header" style={{ display: "flex", justifyContent: "space-between" }}>
            <h3 className="card-title">Lista de usuarios</h3>
            <button type="button" className="btn-primary" onClick={abrirNuevo}>
                + Nuevo usuario
            </button>
            </div>

            <table className="table">
            <thead>
                <tr>
                <th>Nombre</th>
                <th>Apellido</th>
                <th>Username</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Acciones</th>
                </tr>
            </thead>

            <tbody>
                {usuarios.map((u) => (
                <tr key={u.id}>
                    <td>{u.nombre}</td>
                    <td>{u.apellido}</td>
                    <td><code>{u.username}</code></td>

                    <td>
                    <span className={`badge ${rolColor[u.rol]}`}>
                        {u.rol === "ADMINISTRADOR" && "🛡️ "}
                        {u.rol === "EMPLEADO" && "👤 "}
                        {u.rol === "ENCARGADO" && "📦 "}
                        {u.rol}
                    </span>
                    </td>

                    <td>
                    <span className={u.activo ? "badge badge-success" : "badge badge-danger"}>
                        {u.activo ? "Activo" : "Inactivo"}
                    </span>
                    </td>

                    <td>
                    <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" className="btn-sm" onClick={() => abrirEditar(u)}>
                        Editar
                        </button>

                        <button type="button" className="btn-sm btn-danger" onClick={() => eliminar(u.id)}>
                        Eliminar
                        </button>
                    </div>
                    </td>
                </tr>
                ))}
            </tbody>
            </table>
        </div>

        {/* MODAL FORM */}
        {modal && (
            <Modal label={editando ? "Editar usuario" : "Nuevo usuario"} onClose={() => setModal(false)}>

                <div className="modal-header">
                <h3>{editando ? "Editar usuario" : "Nuevo usuario"}</h3>
                <button type="button" aria-label="Cerrar" className="modal-close" onClick={() => setModal(false)}>✕</button>
                </div>

                <div className="modal-body">
                {errorOperacion && <p role="alert">{errorOperacion}</p>}
                <div className="form-grid">

                    <div className="form-field">
                    <label htmlFor="usuario-nombre">Nombre *</label>
                    <input id="usuario-nombre" value={form.nombre}
                        onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                        className={errors.nombre ? "input-error" : ""} />
                    {errors.nombre && <span className="error">{errors.nombre}</span>}
                    </div>

                    <div className="form-field">
                    <label htmlFor="usuario-apellido">Apellido *</label>
                    <input id="usuario-apellido" value={form.apellido}
                        onChange={(e) => setForm({ ...form, apellido: e.target.value })}
                        className={errors.apellido ? "input-error" : ""} />
                    {errors.apellido && <span className="error">{errors.apellido}</span>}
                    </div>

                    <div className="form-field">
                    <label htmlFor="usuario-username">Username *</label>
                    <input id="usuario-username" value={form.username}
                        onChange={(e) => setForm({ ...form, username: e.target.value })}
                        className={errors.username ? "input-error" : ""} />
                    {errors.username && <span className="error">{errors.username}</span>}
                    </div>

                    <div className="form-field">
                    <label htmlFor="usuario-password">Contraseña *</label>
                    <input id="usuario-password" type="password"
                        value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                        className={errors.password ? "input-error" : ""} />
                    {errors.password && <span className="error">{errors.password}</span>}
                    </div>

                    <div className="form-field">
                    <label htmlFor="usuario-rol">Rol</label>
                    <select id="usuario-rol" value={form.rol}
                        onChange={(e) => setForm({ ...form, rol: e.target.value })}>
                        <option>ADMINISTRADOR</option>
                        <option>EMPLEADO</option>
                        <option>ENCARGADO</option>
                    </select>
                    </div>

                </div>
                </div>

                <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setModal(false)}>
                    Cancelar
                </button>

                <button type="button" className="btn-primary" onClick={guardar}>
                    Guardar
                </button>
                </div>
            </Modal>
        )}

        {/* CONFIRMAR GUARDAR */}
        {confirmar && (
            <Modal label="Confirmar guardado del usuario" className="modal small" onClose={() => setConfirmar(false)}>

                {!loading ? (
                <>
                {errorOperacion && <p role="alert" style={{ padding: 16, color: "#b91c1c" }}>{errorOperacion}</p>}
    
                <h3>
                {editando
                    ? "¿Deseas modificar los datos?"
                    : "¿Deseas crear este usuario?"}
                </h3>


                <div className="modal-footer">
                <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setConfirmar(false)}
                >
                    Cancelar
                </button>

                <button
                    type="button"
                    className="btn-primary"
                    onClick={() => void confirmarGuardado()}
                >
                    Guardar
                </button>
                </div>
                </>
                ) : (
                <div className="loading-box">
                    <div className="spinner"></div>
                    <p>Guardando cambios...</p>
                </div>
                )}

            </Modal>
        )}

    {/* CONFIRMAR ELIMINAR */}
    {confirmarEliminar && (
    <Modal label="Eliminar usuario" className="modal small" onClose={() => setConfirmarEliminar(null)}>

        {!loading ? (
            <>
            {errorOperacion && <p role="alert" style={{ padding: 16, color: "#b91c1c" }}>{errorOperacion}</p>}
            <div className="modal-header">
                <h3>Eliminar usuario</h3>
                <button
                type="button"
                aria-label="Cerrar"
                className="modal-close"
                onClick={() => setConfirmarEliminar(null)}
                >
                ✕
                </button>
            </div>


        <div>
            <div className="form-field text-center">
                
                <p>¿Deseas eliminar este usuario?</p>
           
                <p className="danger-text">
                Esta acción no se puede deshacer
                </p>
                
            </div>
            </div>

            <div className="modal-footer">
                <button
                type="button"
                className="btn-secondary"
                onClick={() => setConfirmarEliminar(null)}
                >
                Cancelar
                </button>

                <button
                type="button"
                className="btn-primary"
                style={{ background: "#ef4444" }}
                onClick={() => void confirmarBorrado()}
                >
                🗑️ Eliminar
                </button>
            </div>
            </>
        ) : (
            <div className="loading-box">
            <div className="spinner"></div>
            <p>Eliminando usuario...</p>
            </div>
        )}

    </Modal>
    )}

        {/* TOAST */}
        {toast && (
            <div className="toast success">
            {toast}
            </div>
        )}

        </Layout>
    );
    }