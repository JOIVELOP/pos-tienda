import { useEffect, useRef, useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import Layout from "../layout/Layout";
import api from "../api/axios";
import "../styles/management.css";

interface ProductoVendido {
  nombreProducto: string;
  cantidadVendida: number;
  totalGenerado: number;
}

interface VentaDiaria {
  fecha: string;
  cantidadVentas: number;
  totalVentas: number;
}

interface Reporte {
  totalVentas: number;
  cantidadVentas: number;
  promedioVenta: number;
  productosMasVendidos: ProductoVendido[];
  ventasPorDia: VentaDiaria[];
}

export default function Reportes() {
  const [reporte, setReporte] = useState<Reporte | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const reporteRef = useRef<HTMLDivElement>(null);

  const [inicio, setInicio] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split("T")[0];
  });
  const [fin, setFin] = useState(() => new Date().toISOString().split("T")[0]);

  const cargar = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/ventas/reporte", {
        params: { inicio: `${inicio}T00:00:00`, fin: `${fin}T23:59:59` },
      });
      setReporte(res.data);
    } catch {
      setError("No se pudo generar el reporte. Revisa la conexión e inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void cargar(); }, []);

  const exportarCSV = () => {
    if (!reporte) return;
    const filas = [
      ["Fecha", "Ventas", "Total"],
      ...reporte.ventasPorDia.map((v) => [v.fecha, v.cantidadVentas, v.totalVentas.toFixed(2)]),
      [],
      ["Resumen"],
      ["Total ventas", reporte.totalVentas.toFixed(2)],
      ["Cantidad ventas", reporte.cantidadVentas],
      ["Promedio", reporte.promedioVenta.toFixed(2)],
    ];
    const csv = filas.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reporte_${inicio}_${fin}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportarPDF = () => {
    if (!reporte) return;

    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const margen = 14;
    const pageWidth = pdf.internal.pageSize.getWidth();

    pdf.setFillColor(15, 23, 42);
    pdf.rect(0, 0, pageWidth, 34, "F");
    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18);
    pdf.text("Mi Tiendita", margen, 14);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.text("Reporte de ventas", margen, 23);
    pdf.text(periodoLabel(), pageWidth - margen, 23, { align: "right" });

    pdf.setTextColor(15, 23, 42);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.text("RESUMEN", margen, 44);

    const resumen = [
      ["Total vendido", `$${reporte.totalVentas.toFixed(2)}`],
      ["Número de ventas", String(reporte.cantidadVentas)],
      ["Promedio por venta", `$${reporte.promedioVenta.toFixed(2)}`],
    ];
    autoTable(pdf, {
      startY: 48,
      head: [["Concepto", "Valor"]],
      body: resumen,
      theme: "grid",
      headStyles: { fillColor: [79, 70, 229], textColor: 255, fontStyle: "bold" },
      styles: { fontSize: 10, cellPadding: 3 },
      columnStyles: { 0: { cellWidth: 120 }, 1: { halign: "right" } },
      margin: { left: margen, right: margen },
    });

    if (reporte.ventasPorDia?.length) {
      const ultimaY = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.text("VENTAS POR DÍA", margen, ultimaY + 12);
      autoTable(pdf, {
        startY: ultimaY + 16,
        head: [["Fecha", "Ventas", "Total"]],
        body: reporte.ventasPorDia.map((venta) => [
          new Date(venta.fecha + "T00:00:00").toLocaleDateString("es-MX", {
            day: "2-digit", month: "short", year: "numeric",
          }),
          String(venta.cantidadVentas),
          `$${venta.totalVentas.toFixed(2)}`,
        ]),
        theme: "striped",
        headStyles: { fillColor: [79, 70, 229], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 2.5 },
        columnStyles: { 1: { halign: "center" }, 2: { halign: "right" } },
        margin: { left: margen, right: margen },
      });
    }

    if (reporte.productosMasVendidos?.length) {
      const ultimaY = (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.text("PRODUCTOS MÁS VENDIDOS", margen, ultimaY + 12);
      autoTable(pdf, {
        startY: ultimaY + 16,
        head: [["#", "Producto", "Cantidad", "Total"]],
        body: reporte.productosMasVendidos.map((producto, index) => [
          String(index + 1), producto.nombreProducto,
          String(producto.cantidadVendida), `$${producto.totalGenerado.toFixed(2)}`,
        ]),
        theme: "striped",
        headStyles: { fillColor: [79, 70, 229], textColor: 255 },
        styles: { fontSize: 9, cellPadding: 2.5 },
        columnStyles: { 0: { halign: "center", cellWidth: 12 }, 2: { halign: "right" }, 3: { halign: "right" } },
        margin: { left: margen, right: margen },
      });
    }

    const totalPages = pdf.getNumberOfPages();
    for (let page = 1; page <= totalPages; page++) {
      pdf.setPage(page);
      pdf.setDrawColor(226, 232, 240);
      pdf.line(margen, 282, pageWidth - margen, 282);
      pdf.setTextColor(100, 116, 139);
      pdf.setFontSize(8);
      pdf.text("Mi Tiendita · Reporte generado automáticamente", margen, 287);
      pdf.text(`Página ${page} de ${totalPages}`, pageWidth - margen, 287, { align: "right" });
    }

    pdf.save(`reporte_tienda_${inicio}_${fin}.pdf`);
  };

  const periodoLabel = () => {
    const i = new Date(inicio + "T00:00:00").toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" });
    const f = new Date(fin + "T00:00:00").toLocaleDateString("es-MX", { day: "2-digit", month: "long", year: "numeric" });
    return `${i} — ${f}`;
  };

  return (
    <Layout>
      <div className="page-header report-header">
        <div className="report-header-copy">
          <h1 className="page-title">Reportes</h1>
          <p className="page-sub">Análisis de ventas e inventario</p>
        </div>
        {reporte && reporte.cantidadVentas > 0 && (
          <div className="report-actions no-print">
            <button type="button" className="btn-secondary" onClick={exportarCSV}>📥 Exportar CSV</button>
            <button type="button" className="btn-success" onClick={exportarPDF}>📄 Exportar PDF</button>
          </div>
        )}
      </div>

      {error && <p role="alert">{error}</p>}
      {/* FILTROS */}
      <div className="card no-print" style={{ marginBottom: "20px" }}>
        <div className="card-header">
          <h3 className="card-title">Período</h3>
        </div>
        <div style={{ padding: "16px 20px", display: "flex", gap: "16px", alignItems: "flex-end", flexWrap: "wrap" }}>
          <div className="form-field">
            <label htmlFor="reporte-inicio">Fecha inicio</label>
            <input id="reporte-inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="reporte-fin">Fecha fin</label>
            <input id="reporte-fin" type="date" value={fin} onChange={(e) => setFin(e.target.value)} />
          </div>
          <button type="button" className="btn-primary" onClick={() => void cargar()} disabled={loading}>
            {loading ? "Cargando..." : "Generar reporte"}
          </button>
        </div>
      </div>

      {/* CONTENIDO IMPRIMIBLE */}
      <div ref={reporteRef}>

        {/* ENCABEZADO SOLO EN IMPRESIÓN */}
        <div className="print-only reporte-print-header">
          <h2>Reporte de ventas</h2>
          <p>{periodoLabel()}</p>
        </div>

        {loading && (
          <div style={{ textAlign: "center", padding: "40px", color: "#64748b" }}>
            <div className="spinner" style={{ margin: "0 auto 12px" }} />
            Generando reporte...
          </div>
        )}

        {reporte && !loading && (
          <>
            <div className="stats-grid" style={{ marginBottom: "20px" }}>
              <div className="stat-card">
                <span className="stat-icon">💰</span>
                <div>
                  <p className="stat-label">Total ventas</p>
                  <h2 className="stat-value">${(reporte.totalVentas ?? 0).toFixed(2)}</h2>
                </div>
              </div>
              <div className="stat-card">
                <span className="stat-icon">🧾</span>
                <div>
                  <p className="stat-label">Número de ventas</p>
                  <h2 className="stat-value">{reporte.cantidadVentas ?? 0}</h2>
                </div>
              </div>
              <div className="stat-card">
                <span className="stat-icon">📊</span>
                <div>
                  <p className="stat-label">Promedio por venta</p>
                  <h2 className="stat-value">${(reporte.promedioVenta ?? 0).toFixed(2)}</h2>
                </div>
              </div>
            </div>

            {reporte.ventasPorDia?.length > 0 && (
              <div className="card" style={{ marginBottom: "20px" }}>
                <div className="card-header">
                  <h3 className="card-title">Ventas por día</h3>
                </div>
                <table className="table">
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Número de ventas</th>
                      <th>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reporte.ventasPorDia.map((v) => (
                      <tr key={v.fecha}>
                        <td>{new Date(v.fecha + "T00:00:00").toLocaleDateString("es-MX", { weekday: "long", day: "2-digit", month: "long" })}</td>
                        <td>{v.cantidadVentas}</td>
                        <td><strong>${v.totalVentas?.toFixed(2)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: "#f8fafc" }}>
                      <td><strong>Total</strong></td>
                      <td><strong>{reporte.cantidadVentas}</strong></td>
                      <td><strong>${reporte.totalVentas?.toFixed(2)}</strong></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {reporte.productosMasVendidos?.length > 0 && (
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">Productos más vendidos</h3>
                </div>
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Producto</th>
                      <th>Cantidad vendida</th>
                      <th>Total generado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reporte.productosMasVendidos.map((p, i) => (
                      <tr key={p.nombreProducto}>
                        <td>
                          <span className={`badge ${["badge-danger", "badge-warning"][i] ?? "badge-success"}`}>
                            {i + 1}
                          </span>
                        </td>
                        <td>{p.nombreProducto}</td>
                        <td>{p.cantidadVendida}</td>
                        <td><strong>${p.totalGenerado?.toFixed(2)}</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {reporte.cantidadVentas === 0 && (
              <div className="card">
                <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>
                  No hay ventas en el período seleccionado
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Layout>
  );
}