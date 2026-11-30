import { NavLink } from "react-router-dom";

interface Props {
  open?: boolean;
  onNavigate?: () => void;
}

export default function Sidebar({ onNavigate }: Props) {
  const user = JSON.parse(localStorage.getItem("user") || "{}");
  const rol = user?.rol;

  const menuItems = [
    { icon: "🏠", label: "Dashboard",   path: "/",           roles: ["ADMINISTRADOR", "ENCARGADO", "EMPLEADO"] },
    { icon: "💰", label: "Ventas",      path: "/ventas",     roles: ["ADMINISTRADOR", "ENCARGADO", "EMPLEADO"] },
    { icon: "🧾", label: "Caja",        path: "/caja",       roles: ["ADMINISTRADOR", "ENCARGADO", "EMPLEADO"] },
    { icon: "🛒", label: "Compras",     path: "/compras",    roles: ["ADMINISTRADOR", "ENCARGADO"] },
    { icon: "↩️", label: "Devoluciones",path: "/devoluciones",roles: ["ADMINISTRADOR", "ENCARGADO"] },
    { icon: "📦", label: "Productos",   path: "/productos",  roles: ["ADMINISTRADOR", "ENCARGADO"] },
    { icon: "🏷️", label: "Categorías",  path: "/categorias", roles: ["ADMINISTRADOR", "ENCARGADO"] },
    { icon: "🏷️", label: "Promociones", path: "/promociones",roles: ["ADMINISTRADOR", "ENCARGADO"] },
    { icon: "🚚", label: "Proveedores", path: "/proveedores",roles: ["ADMINISTRADOR", "ENCARGADO"] },
    { icon: "👥", label: "Clientes",    path: "/clientes",   roles: ["ADMINISTRADOR", "ENCARGADO"] },
    { icon: "📊", label: "Reportes",    path: "/reportes",   roles: ["ADMINISTRADOR", "ENCARGADO"] },
    { icon: "👤", label: "Usuarios",    path: "/usuarios",   roles: ["ADMINISTRADOR"] },
  ].filter(item => item.roles.includes(rol));

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <span className="sidebar-logo-icon" aria-hidden="true">🏪</span>
        <span className="sidebar-logo-text">Mi tiendita</span>
      </div>

      <nav className="sidebar-nav" aria-label="Navegación principal">
        {menuItems.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === "/"}
            className={({ isActive }) => `sidebar-item ${isActive ? "active" : ""}`}
            onClick={() => {
              onNavigate?.();
            }}
          >
            <span className="sidebar-item-icon" aria-hidden="true">{item.icon}</span>
            <span className="sidebar-item-label">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <span className="sidebar-version">v1.0.0</span>
      </div>
    </aside>
  );
}