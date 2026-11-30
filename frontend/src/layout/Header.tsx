import { useLocation } from "react-router-dom";

interface Props {
  readonly onMenuClick: () => void;
}

export default function Header({ onMenuClick }: Props) {
  const location = useLocation();
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  const titles: Record<string, string> = {
    "/": "Dashboard",
    "/ventas": "Ventas",
    "/caja": "Caja",
    "/compras": "Compras",
    "/devoluciones": "Devoluciones",
    "/productos": "Productos",
    "/categorias": "Categorías",
    "/promociones": "Promociones",
    "/proveedores": "Proveedores",
    "/clientes": "Clientes",
    "/reportes": "Reportes",
    "/usuarios": "Usuarios",
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  const getInitials = (nombre: string) =>
    nombre?.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2) || "U";

  return (
    <header className="header">
      <div className="header-title-wrap">
        <button
          className="mobile-menu-button"
          type="button"
          aria-label="Abrir menú"
          onClick={onMenuClick}
        >
          ☰
        </button>
        <div className="header-title">{titles[location.pathname] || "Mi tiendita"}</div>
      </div>

      <div className="header-right">
        <div className="header-avatar" aria-hidden="true">{getInitials(user?.nombre)}</div>
        <div className="header-user">
          <span className="header-nombre">{user?.nombre}</span>
          <span className="header-rol">{user?.rol}</span>
        </div>
        <button className="header-logout" type="button" onClick={logout}>Salir</button>
      </div>
    </header>
  );
}