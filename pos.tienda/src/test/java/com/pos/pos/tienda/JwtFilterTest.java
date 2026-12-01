package com.pos.pos.tienda;

import com.pos.pos.tienda.model.Usuario;
import com.pos.pos.tienda.repository.UsuarioRepository;
import com.pos.pos.tienda.security.JwtFilter;
import com.pos.pos.tienda.security.JwtUtil;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class JwtFilterTest {
    private JwtUtil jwt;
    private UsuarioRepository usuarios;
    private JwtFilter filter;

    @BeforeEach
    void setUp() {
        SecurityContextHolder.clearContext();
        jwt = new JwtUtil();
        ReflectionTestUtils.setField(jwt, "secret", "jwt-filter-test-only-key-12345678901234567890");
        ReflectionTestUtils.setField(jwt, "expiration", 60000L);
        usuarios = mock(UsuarioRepository.class);
        filter = new JwtFilter(jwt, usuarios);
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void previousAdminTokenUsesCurrentEmployeeRole() throws Exception {
        Usuario usuario = new Usuario();
        usuario.setRol(Usuario.Rol.EMPLEADO);
        when(usuarios.findByUsername("admin")).thenReturn(Optional.of(usuario));
        var authentication = new AtomicReference<Authentication>();

        var response = authenticate(jwt.generateToken("admin", "ADMINISTRADOR"), authentication);

        assertEquals(200, response.getStatus());
        assertNotNull(authentication.get());
        assertEquals("admin", authentication.get().getName());
        assertEquals("ROLE_EMPLEADO", authentication.get().getAuthorities().iterator().next().getAuthority());
    }

    @Test
    void disabledUserCannotUsePreviouslyIssuedToken() throws Exception {
        Usuario usuario = new Usuario();
        usuario.setActivo(false);
        when(usuarios.findByUsername("admin")).thenReturn(Optional.of(usuario));
        var authentication = new AtomicReference<Authentication>();

        var response = authenticate(jwt.generateToken("admin", "ADMINISTRADOR"), authentication);

        assertEquals(401, response.getStatus());
        assertNull(authentication.get());
        assertNull(SecurityContextHolder.getContext().getAuthentication());
    }

    @Test
    void deletedUserCannotUsePreviouslyIssuedToken() throws Exception {
        when(usuarios.findByUsername("admin")).thenReturn(Optional.empty());

        assertEquals(401, authenticate(jwt.generateToken("admin", "ADMINISTRADOR"),
                new AtomicReference<>()).getStatus());
    }

    @Test
    void expiredTokenDoesNotAuthenticate() throws Exception {
        ReflectionTestUtils.setField(jwt, "expiration", -60000L);
        var authentication = new AtomicReference<Authentication>();

        authenticate(jwt.generateToken("admin", "ADMINISTRADOR"), authentication);

        assertNull(authentication.get());
        verifyNoInteractions(usuarios);
    }

    @Test
    void tokenSignedWithAnotherKeyDoesNotAuthenticate() throws Exception {
        String token = jwt.generateToken("admin", "ADMINISTRADOR");
        ReflectionTestUtils.setField(jwt, "secret", "another-test-only-signing-key-1234567890123456789");
        var authentication = new AtomicReference<Authentication>();

        authenticate(token, authentication);

        assertNull(authentication.get());
        verifyNoInteractions(usuarios);
    }

    private MockHttpServletResponse authenticate(String token,
                                                 AtomicReference<Authentication> authentication) throws Exception {
        var request = new MockHttpServletRequest();
        request.addHeader("Authorization", "Bearer " + token);
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, (req, res) ->
                authentication.set(SecurityContextHolder.getContext().getAuthentication()));
        return response;
    }
}
