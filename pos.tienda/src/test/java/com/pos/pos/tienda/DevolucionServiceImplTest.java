package com.pos.pos.tienda;

import com.pos.pos.tienda.dto.DevolucionDTO;
import com.pos.pos.tienda.model.*;
import com.pos.pos.tienda.repository.*;
import com.pos.pos.tienda.service.impl.DevolucionServiceImpl;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import com.pos.pos.tienda.config.BusinessException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DevolucionServiceImplTest {
    @Mock private VentaRepository ventaRepository;
    @Mock private DevolucionVentaRepository devolucionRepository;
    @Mock private LineaDevolucionRepository lineaDevolucionRepository;
    @Mock private ProductoRepository productoRepository;
    @Mock private UsuarioRepository usuarioRepository;
    @Mock private TurnoCajaRepository turnoCajaRepository;
    @Mock private MovimientoCajaRepository movimientoCajaRepository;

    private DevolucionServiceImpl service;
    private Venta venta;
    private DetalleVenta detalle;
    private Producto producto;
    private Usuario encargado;
    private TurnoCaja turno;

    @BeforeEach
    void setUp() {
        service = new DevolucionServiceImpl(ventaRepository, devolucionRepository,
                lineaDevolucionRepository, productoRepository, usuarioRepository,
                turnoCajaRepository, movimientoCajaRepository);

        encargado = new Usuario();
        encargado.setId(5L);
        encargado.setUsername("encargado");
        encargado.setActivo(true);
        encargado.setRol(Usuario.Rol.ENCARGADO);
        turno = new TurnoCaja();
        turno.setId(8L);
        turno.setFolio("CAJ-0000000008");
        turno.setEstado(TurnoCaja.Estado.ABIERTO);
        turno.setFondoInicial(new BigDecimal("20.00"));
        turno.setUsuarioApertura(encargado);
        producto = new Producto();
        producto.setId(3L);
        producto.setNombre("Globos");
        producto.setStock(4);
        detalle = new DetalleVenta();
        detalle.setId(11L);
        detalle.setCantidad(2);
        detalle.setSubtotal(new BigDecimal("20.00"));
        detalle.setPrecioUnitario(new BigDecimal("10.00"));
        detalle.setProducto(producto);
        venta = new Venta();
        venta.setId(9L);
        venta.setFolio("VTA-0000000009");
        venta.setEstatus(Venta.Estatus.COMPLETADA);
        venta.setDetalles(new ArrayList<>(List.of(detalle)));
        venta.setSubtotal(new BigDecimal("20.00"));
        venta.setTotal(new BigDecimal("20.00"));
        detalle.setVenta(venta);

        when(usuarioRepository.findByUsername("encargado")).thenReturn(Optional.of(encargado));
        when(turnoCajaRepository.findOpenByUsernameForUpdate(
                "encargado", TurnoCaja.Estado.ABIERTO)).thenReturn(Optional.of(turno));
        when(ventaRepository.findByIdForUpdate(9L)).thenReturn(Optional.of(venta));
        when(lineaDevolucionRepository.findByDetalleVentaId(11L)).thenReturn(List.of());
    }

    private void permitirPersistencia() {
        when(devolucionRepository.saveAndFlush(any(DevolucionVenta.class))).thenAnswer(invocation -> {
            DevolucionVenta devolucion = invocation.getArgument(0);
            devolucion.setId(14L);
            return devolucion;
        });
        when(devolucionRepository.save(any(DevolucionVenta.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
    }

    @Test
    void partialCashRefundRestocksOnlyAcceptedItemsAndCreatesCashOutflow() {
        permitirPersistencia();
        when(ventaRepository.sumCashSalesByTurnoId(8L)).thenReturn(new BigDecimal("100.00"));
        when(movimientoCajaRepository.sumMontoByTurnoAndTipo(turno, MovimientoCaja.Tipo.ENTRADA))
                .thenReturn(BigDecimal.ZERO);
        when(movimientoCajaRepository.sumMontoByTurnoAndTipo(turno, MovimientoCaja.Tipo.SALIDA))
                .thenReturn(BigDecimal.ZERO);
        when(productoRepository.findByIdForUpdate(3L)).thenReturn(Optional.of(producto));
        when(productoRepository.save(any(Producto.class))).thenAnswer(invocation -> invocation.getArgument(0));
        when(movimientoCajaRepository.save(any(MovimientoCaja.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        DevolucionDTO.CrearRequest request = request(1, true);
        DevolucionDTO result = service.crear(request, "encargado");

        assertEquals("DEV-0000000014", result.getFolio());
        assertEquals(new BigDecimal("10.00"), result.getTotalReembolsado());
        assertEquals(5, producto.getStock());
        verify(movimientoCajaRepository).save(any(MovimientoCaja.class));
    }

    @Test
    void partialReturnWithoutRestockingLeavesInventoryUnchanged() {
        permitirPersistencia();
        DevolucionDTO.CrearRequest request = request(1, false);

        service.crear(request, "encargado");

        assertEquals(4, producto.getStock());
        verify(productoRepository, never()).save(any(Producto.class));
        verify(movimientoCajaRepository).save(any(MovimientoCaja.class));
    }

    @Test
    void refundUsesAmountActuallyPaidAfterGlobalDiscount() {
        permitirPersistencia();
        venta.setDescuento(new BigDecimal("19.00"));
        venta.setTotal(new BigDecimal("1.00"));

        var result = service.crear(request(2, false), "encargado");

        assertEquals(new BigDecimal("1.00"), result.getTotalReembolsado());
    }

    @Test
    void finalPartialRefundUsesOnlyRemainingCents() {
        permitirPersistencia();
        venta.setTotal(new BigDecimal("1.01"));
        venta.setDescuento(new BigDecimal("18.99"));
        LineaDevolucion anterior = new LineaDevolucion();
        anterior.setDetalleVenta(detalle);
        anterior.setCantidad(1);
        anterior.setMontoReembolsado(new BigDecimal("0.51"));
        when(lineaDevolucionRepository.findByDetalleVentaId(11L)).thenReturn(List.of(anterior));
        DevolucionVenta previa = new DevolucionVenta();
        previa.setTotalReembolsado(new BigDecimal("0.51"));
        when(devolucionRepository.findByVentaIdOrderByFechaAsc(9L)).thenReturn(List.of(previa));

        var result = service.crear(request(1, false), "encargado");

        assertEquals(new BigDecimal("0.50"), result.getTotalReembolsado());
    }

    @Test
    void insufficientCashRejectsRefundBeforeRestockingOrPersisting() {
        turno.setFondoInicial(new BigDecimal("9.99"));
        var request = request(1, true);

        assertThrows(BusinessException.class, () -> service.crear(request, "encargado"));

        verify(productoRepository, never()).findByIdForUpdate(any());
        verify(devolucionRepository, never()).saveAndFlush(any());
        verify(movimientoCajaRepository, never()).save(any());
        assertEquals(4, producto.getStock());
    }

    @Test
    void duplicatedReturnLinesAreRejectedBeforeRestocking() {
        var request = request(1, true);
        var linea = request.getLineas().get(0);
        request.setLineas(List.of(linea, linea));

        assertThrows(BusinessException.class, () -> service.crear(request, "encargado"));

        verify(productoRepository, never()).findByIdForUpdate(any());
        verify(devolucionRepository, never()).saveAndFlush(any());
        assertEquals(4, producto.getStock());
    }

    @Test
    void accumulatedRefundCannotExceedAmountPaidEvenWithHistoricalOverpayment() {
        DevolucionVenta previa = new DevolucionVenta();
        previa.setTotalReembolsado(new BigDecimal("19.00"));
        when(devolucionRepository.findByVentaIdOrderByFechaAsc(9L)).thenReturn(List.of(previa));

        var request = request(1, true);
        assertThrows(BusinessException.class, () -> service.crear(request, "encargado"));

        verify(devolucionRepository, never()).saveAndFlush(any());
        verify(productoRepository, never()).save(any());
        verify(movimientoCajaRepository, never()).save(any());
        assertEquals(4, producto.getStock());
    }

    private DevolucionDTO.CrearRequest request(int quantity, boolean restock) {
        DevolucionDTO.CrearRequest request = new DevolucionDTO.CrearRequest();
        request.setIdVenta(9L);
        request.setMotivo("Producto defectuoso");
        request.setMetodoReembolso(Venta.MetodoPago.EFECTIVO);
        DevolucionDTO.LineaRequest line = new DevolucionDTO.LineaRequest();
        line.setIdDetalleVenta(11L);
        line.setCantidad(quantity);
        line.setReingresaInventario(restock);
        request.setLineas(List.of(line));
        return request;
    }
}
