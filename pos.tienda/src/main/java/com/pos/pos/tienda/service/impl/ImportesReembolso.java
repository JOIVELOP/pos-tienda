package com.pos.pos.tienda.service.impl;

import com.pos.pos.tienda.config.BusinessException;
import com.pos.pos.tienda.model.DetalleVenta;
import com.pos.pos.tienda.model.Venta;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.Map;

final class ImportesReembolso {
    private ImportesReembolso() {}

    static Map<DetalleVenta, BigDecimal> porDetalle(Venta venta) {
        Map<DetalleVenta, BigDecimal> importes = new LinkedHashMap<>();
        if (venta.getDetalles().isEmpty()) return importes;
        BigDecimal subtotal = venta.getDetalles().stream()
                .map(DetalleVenta::getSubtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (subtotal.signum() <= 0 || venta.getTotal() == null
                || venta.getTotal().signum() < 0 || venta.getTotal().compareTo(subtotal) > 0) {
            throw new BusinessException("Los importes de la venta requieren conciliacion antes del reembolso");
        }
        BigDecimal acumulado = BigDecimal.ZERO;
        BigDecimal asignado = BigDecimal.ZERO;
        // Rounded cumulative boundaries distribute every cent, including historical discounts.
        for (DetalleVenta detalle : venta.getDetalles().stream()
                .sorted(Comparator.comparing(DetalleVenta::getId,
                        Comparator.nullsLast(Comparator.naturalOrder()))).toList()) {
            if (detalle.getSubtotal().signum() < 0) {
                throw new BusinessException("La venta contiene un importe de articulo invalido");
            }
            acumulado = acumulado.add(detalle.getSubtotal());
            BigDecimal limite = venta.getTotal().multiply(acumulado)
                    .divide(subtotal, 2, RoundingMode.HALF_UP);
            importes.put(detalle, limite.subtract(asignado));
            asignado = limite;
        }
        return importes;
    }
}
