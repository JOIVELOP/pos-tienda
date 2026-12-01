package com.pos.pos.tienda;

import com.pos.pos.tienda.config.BusinessException;
import com.pos.pos.tienda.dto.AuthDTO;
import com.pos.pos.tienda.dto.VentaDTO;
import com.pos.pos.tienda.dto.DetalleVentaDTO;
import com.pos.pos.tienda.dto.DevolucionDTO;
import com.pos.pos.tienda.model.Producto;
import com.pos.pos.tienda.model.TurnoCaja;
import com.pos.pos.tienda.model.Usuario;
import com.pos.pos.tienda.model.Venta;
import com.pos.pos.tienda.repository.UsuarioRepository;
import com.pos.pos.tienda.repository.VentaRepository;
import com.pos.pos.tienda.repository.ProductoRepository;
import com.pos.pos.tienda.repository.TurnoCajaRepository;
import com.pos.pos.tienda.security.JwtUtil;
import com.pos.pos.tienda.service.AuthService;
import com.pos.pos.tienda.service.VentaService;
import com.pos.pos.tienda.service.DevolucionService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.transaction.annotation.Transactional;

import javax.sql.DataSource;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties = "local.admin.password=local-integration-test-only")
@ActiveProfiles("dev-h2")
class LocalH2IntegrationTest {
    @Autowired UsuarioRepository usuarios;
    @Autowired AuthService auth;
    @Autowired PasswordEncoder encoder;
    @Autowired JwtUtil jwt;
    @Autowired DataSource dataSource;
    @Autowired ApplicationRunner localAdmin;
    @Autowired CorsConfigurationSource corsConfigurationSource;
    @Autowired VentaRepository ventas;
    @Autowired VentaService ventaService;
    @Autowired ProductoRepository productos;
    @Autowired TurnoCajaRepository turnos;
    @Autowired DevolucionService devolucionService;

    @Test
    @Transactional
    void discountedRefundThenCancellationCannotDuplicateStockOrOverpay() {
        VentaDTO venta = crearVentaConDescuento();
        var result = devolucionService.crear(devolver(venta), "admin.local");

        assertEquals(new BigDecimal("1.00"), result.getTotalReembolsado());
        assertEquals(new BigDecimal("1.00"), venta.getDetalles().get(0).getImporteReembolsable());
        Long idVenta = venta.getId();
        assertThrows(BusinessException.class, () -> ventaService.cancelar(idVenta));
        assertEquals(10, productos.findById(venta.getDetalles().get(0).getIdProducto()).orElseThrow().getStock());
        assertEquals(Venta.Estatus.COMPLETADA, ventas.findById(venta.getId()).orElseThrow().getEstatus());
    }

    @Test
    @Transactional
    void cancelledSaleCannotBeRefundedAndRestockedAgain() {
        VentaDTO venta = crearVentaConDescuento();
        ventaService.cancelar(venta.getId());

        var request = devolver(venta);
        assertThrows(BusinessException.class, () -> devolucionService.crear(request, "admin.local"));
        assertEquals(10, productos.findById(venta.getDetalles().get(0).getIdProducto()).orElseThrow().getStock());
    }

    private VentaDTO crearVentaConDescuento() {
        TurnoCaja turno = new TurnoCaja();
        turno.setFolio("TEST-SECURITY");
        turno.setUsuarioApertura(usuarios.findByUsername("admin.local").orElseThrow());
        turno.setFondoInicial(new BigDecimal("100.00"));
        turnos.saveAndFlush(turno);
        Producto producto = new Producto();
        producto.setCodigo(UUID.randomUUID().toString());
        producto.setNombre("Producto seguridad");
        producto.setStock(10);
        producto.setPrecioCompra(BigDecimal.ONE);
        producto.setPrecioVenta(new BigDecimal("100.00"));
        productos.saveAndFlush(producto);
        DetalleVentaDTO detalle = new DetalleVentaDTO();
        detalle.setIdProducto(producto.getId());
        detalle.setCantidad(1);
        detalle.setPrecioUnitario(new BigDecimal("100.00"));
        detalle.setSubtotal(new BigDecimal("100.00"));
        VentaDTO venta = new VentaDTO();
        venta.setMetodoPago(Venta.MetodoPago.EFECTIVO);
        venta.setSubtotal(new BigDecimal("100.00"));
        venta.setDescuento(new BigDecimal("99.00"));
        venta.setTotal(BigDecimal.ONE);
        venta.setDetalles(List.of(detalle));
        return ventaService.save(venta, "admin.local");
    }

    private DevolucionDTO.CrearRequest devolver(VentaDTO venta) {
        var request = new DevolucionDTO.CrearRequest();
        request.setIdVenta(venta.getId());
        request.setMotivo("Prueba de seguridad");
        request.setMetodoReembolso(Venta.MetodoPago.EFECTIVO);
        var linea = new DevolucionDTO.LineaRequest();
        linea.setIdDetalleVenta(venta.getDetalles().get(0).getId());
        linea.setCantidad(1);
        linea.setReingresaInventario(true);
        request.setLineas(List.of(linea));
        return request;
    }

    @Test
    @Transactional
    void recentSalesAreLimitedToTenAndOrderedByDateThenId() {
        assertTrue(ventaService.findRecent().isEmpty());
        Usuario admin = usuarios.findByUsername("admin.local").orElseThrow();
        List<Venta> creadas = new ArrayList<>();
        for (int i = 0; i < 12; i++) {
            Venta venta = new Venta();
            venta.setFolio("REC-" + i);
            venta.setFecha(LocalDateTime.of(2026, 11, 30, 12, 0).plusMinutes(i % 3));
            venta.setSubtotal(BigDecimal.TEN);
            venta.setTotal(BigDecimal.TEN);
            venta.setMetodoPago(Venta.MetodoPago.EFECTIVO);
            venta.setEstatus(i == 11 ? Venta.Estatus.CANCELADA : Venta.Estatus.COMPLETADA);
            venta.setUsuario(admin);
            venta.setDetalles(new ArrayList<>());
            creadas.add(ventas.saveAndFlush(venta));
        }
        var esperadas = creadas.stream()
                .sorted(Comparator.comparing(Venta::getFecha).thenComparing(Venta::getId).reversed())
                .limit(10).map(Venta::getId).toList();
        var recientes = ventaService.findRecent();
        assertEquals(10, recientes.size());
        assertEquals(esperadas, recientes.stream().map(VentaDTO::getId).toList());
        assertEquals("Administrador", recientes.get(0).getNombreUsuario());
        assertEquals(Venta.Estatus.CANCELADA, recientes.get(0).getEstatus());
    }

    @Test
    void localAdminCanLoginWithEncodedPasswordAndValidToken() throws Exception {
        try (var connection = dataSource.getConnection()) {
            assertTrue(connection.getMetaData().getURL().startsWith("jdbc:h2:mem:"));
        }
        Usuario admin = usuarios.findByUsername("admin.local").orElseThrow();
        assertEquals(Usuario.Rol.ADMINISTRADOR, admin.getRol());
        assertTrue(admin.getActivo());
        assertNotEquals("local-integration-test-only", admin.getPassword());
        assertTrue(encoder.matches("local-integration-test-only", admin.getPassword()));

        AuthDTO.Login login = new AuthDTO.Login();
        login.setUsername("admin.local");
        login.setPassword("local-integration-test-only");
        var response = auth.login(login);
        assertTrue(jwt.isTokenValid(response.getToken()));
        assertEquals("admin.local", jwt.extractUsername(response.getToken()));
        assertEquals("ADMINISTRADOR", jwt.extractRol(response.getToken()));

        login.setPassword("incorrect");
        assertThrows(BusinessException.class, () -> auth.login(login));
    }

    @Test
    void initializationDoesNotDuplicateOrResetExistingAdmin() throws Exception {
        String encoded = usuarios.findByUsername("admin.local").orElseThrow().getPassword();
        long count = usuarios.count();
        localAdmin.run(null);
        assertEquals(count, usuarios.count());
        assertEquals(encoded, usuarios.findByUsername("admin.local").orElseThrow().getPassword());
    }

    @Test
    void localFrontendOriginsAreAllowedButExternalOriginsAreNot() {
        var config = corsConfigurationSource.getCorsConfiguration(new MockHttpServletRequest());
        assertNotNull(config);
        assertEquals("http://localhost:5173", config.checkOrigin("http://localhost:5173"));
        assertEquals("http://127.0.0.1:5173", config.checkOrigin("http://127.0.0.1:5173"));
        assertNull(config.checkOrigin("https://example.com"));
    }
}
