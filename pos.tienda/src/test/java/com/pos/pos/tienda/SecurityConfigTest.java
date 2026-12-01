package com.pos.pos.tienda;

import com.pos.pos.tienda.config.SecurityConfig;
import com.pos.pos.tienda.controller.ProductoController;
import com.pos.pos.tienda.security.JwtUtil;
import com.pos.pos.tienda.service.ProductoService;
import com.pos.pos.tienda.repository.UsuarioRepository;
import com.pos.pos.tienda.model.Usuario;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Optional;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {ProductoController.class, SecurityConfigTest.SecuredEndpoints.class})
@Import({SecurityConfig.class, SecurityConfigTest.SecuredEndpoints.class})
class SecurityConfigTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ProductoService productoService;

    @MockitoBean
    private JwtUtil jwtUtil;

    @MockitoBean
    private UsuarioRepository usuarios;

    @Test
    void corsAllowsConfiguredFrontendWithoutCookieCredentials() throws Exception {
        mockMvc.perform(options("/api/productos")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Credentials"));
    }

    @Test
    void corsRejectsUntrustedOrigins() throws Exception {
        mockMvc.perform(options("/api/productos")
                        .header("Origin", "https://example.com")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    void previousAdminTokenCannotAccessAdminRoutesAfterDemotion() throws Exception {
        Usuario usuario = new Usuario();
        usuario.setRol(Usuario.Rol.EMPLEADO);
        when(jwtUtil.isTokenValid("previous-admin-token")).thenReturn(true);
        when(jwtUtil.extractUsername("previous-admin-token")).thenReturn("admin");
        when(usuarios.findByUsername("admin")).thenReturn(Optional.of(usuario));

        mockMvc.perform(get("/api/usuarios").header("Authorization", "Bearer previous-admin-token"))
                .andExpect(status().isForbidden());
    }

    @Test
    void disabledUserTokenIsRejectedBeforeAdminEndpoint() throws Exception {
        Usuario usuario = new Usuario();
        usuario.setRol(Usuario.Rol.ADMINISTRADOR);
        usuario.setActivo(false);
        when(jwtUtil.isTokenValid("disabled-token")).thenReturn(true);
        when(jwtUtil.extractUsername("disabled-token")).thenReturn("admin");
        when(usuarios.findByUsername("admin")).thenReturn(Optional.of(usuario));

        mockMvc.perform(get("/api/usuarios").header("Authorization", "Bearer disabled-token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void apiRespondsWithDefaultSecurityHeaders() throws Exception {
        mockMvc.perform(get("/api/usuarios"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                        .string("X-Content-Type-Options", "nosniff"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                        .string("X-Frame-Options", "DENY"));
    }

    @Test
    void missingSessionReturnsUnauthorizedInsteadOfForbidden() throws Exception {
        mockMvc.perform(get("/api/usuarios"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void invalidTokenReturnsUnauthorizedInsteadOfRoleError() throws Exception {
        when(jwtUtil.isTokenValid("invalid-token")).thenReturn(false);

        mockMvc.perform(get("/api/usuarios").header("Authorization", "Bearer invalid-token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(roles = "EMPLEADO")
    void employeeCanReadProductsForCheckout() throws Exception {
        when(productoService.findAll()).thenReturn(List.of());

        mockMvc.perform(get("/api/productos"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "EMPLEADO")
    void employeeCannotChangeProductPricesOrStock() throws Exception {
        mockMvc.perform(post("/api/productos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/productos/1/stock?cantidad=10"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "EMPLEADO")
    void employeeCanCreateSaleButCannotCancelOrReadReports() throws Exception {
        mockMvc.perform(post("/api/ventas").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isOk());

        mockMvc.perform(patch("/api/ventas/1/cancelar"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/ventas/reporte"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "ENCARGADO")
    void managerCanCancelSaleAndReadReports() throws Exception {
        mockMvc.perform(patch("/api/ventas/1/cancelar"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/ventas/reporte")
                        .param("inicio", "2026-10-01T00:00:00")
                        .param("fin", "2026-10-31T23:59:59"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "EMPLEADO")
    void employeeCannotManageUsers() throws Exception {
        mockMvc.perform(get("/api/usuarios"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/compras").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/devoluciones").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "ADMINISTRADOR")
    void administratorCanManageUsers() throws Exception {
        mockMvc.perform(get("/api/usuarios"))
                .andExpect(status().isOk());
    }

    @Test
    @WithMockUser(roles = "EMPLEADO")
    void authenticatedEmployeeCanOpenCashShift() throws Exception {
        mockMvc.perform(post("/api/caja/abrir")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());
    }

    @RestController
    static class SecuredEndpoints {
        @PostMapping("/api/ventas")
        void createSale() {
            // Fixture sin negocio: solo se verifica autorización del endpoint.
        }

        @PatchMapping("/api/ventas/{id}/cancelar")
        void cancelSale() {
            // Fixture sin negocio: solo se verifica autorización del endpoint.
        }

        @GetMapping("/api/ventas/reporte")
        void report() {
            // Fixture sin negocio: solo se verifica autorización del endpoint.
        }

        @GetMapping("/api/usuarios")
        void users() {
            // Fixture sin negocio: solo se verifica autorización del endpoint.
        }

        @PostMapping("/api/compras")
        void createPurchase() {
            // Fixture sin negocio: solo se verifica autorización del endpoint.
        }

        @PostMapping("/api/devoluciones")
        void createReturn() {
            // Fixture sin negocio: solo se verifica autorización del endpoint.
        }

        @PostMapping("/api/caja/abrir")
        void openCashShift() {
            // Fixture sin negocio: solo se verifica autorización del endpoint.
        }
    }
}
