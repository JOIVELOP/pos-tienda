package com.pos.pos.tienda.service.impl;

import com.pos.pos.tienda.model.DetalleVenta;
import com.pos.pos.tienda.model.Venta;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ImportesReembolsoTest {
    @Test
    void globalDiscountAllocationIsStableAndDoesNotLoseCents() {
        DetalleVenta primero = linea(1L);
        DetalleVenta segundo = linea(2L);
        DetalleVenta tercero = linea(3L);
        Venta venta = new Venta();
        venta.setDetalles(List.of(tercero, primero, segundo));
        venta.setTotal(new BigDecimal("0.02"));

        var importes = ImportesReembolso.porDetalle(venta);

        assertEquals(new BigDecimal("0.01"), importes.get(primero));
        assertEquals(new BigDecimal("0.00"), importes.get(segundo));
        assertEquals(new BigDecimal("0.01"), importes.get(tercero));
        assertEquals(venta.getTotal(), importes.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add));
    }

    @Test
    void salesWithoutGlobalDiscountKeepOriginalLineAmounts() {
        Venta venta = new Venta();
        DetalleVenta primero = linea(1L);
        DetalleVenta segundo = linea(2L);
        venta.setDetalles(List.of(primero, segundo));
        venta.setTotal(new BigDecimal("2.00"));

        var importes = ImportesReembolso.porDetalle(venta);

        assertEquals(primero.getSubtotal(), importes.get(primero));
        assertEquals(segundo.getSubtotal(), importes.get(segundo));
    }

    private DetalleVenta linea(Long id) {
        DetalleVenta detalle = new DetalleVenta();
        detalle.setId(id);
        detalle.setSubtotal(new BigDecimal("1.00"));
        return detalle;
    }
}
