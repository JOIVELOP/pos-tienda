package com.pos.pos.tienda.config;

import com.pos.pos.tienda.security.JwtFilter;
import com.pos.pos.tienda.security.JwtUtil;
import com.pos.pos.tienda.repository.UsuarioRepository;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableWebSecurity
public class SecurityConfig {
    private static final String ADMINISTRADOR = "ADMINISTRADOR";
    private static final String ENCARGADO = "ENCARGADO";

    @Value("${app.cors.allowed-origins:http://localhost:5173}")
    private List<String> allowedOrigins;

    @Bean
    public JwtFilter jwtFilter(JwtUtil jwtUtil, UsuarioRepository usuarios) {
        return new JwtFilter(jwtUtil, usuarios);
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }


    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, JwtFilter jwtFilter) {
        // API stateless: JwtFilter solo autentica Bearer en Authorization; no cookies,
        // sesión ni credenciales enviadas automáticamente por el navegador. CORS no permite
        // credenciales. Revisar CSRF si se introduce autenticación por cookie, sesión o Basic.
        http
                .csrf(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, exception) ->
                                response.sendError(HttpServletResponse.SC_UNAUTHORIZED)))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/auth/**").permitAll()
                        .requestMatchers("/api/usuarios/**").hasRole(ADMINISTRADOR)
                        .requestMatchers("/api/reportes/**").hasAnyRole(ADMINISTRADOR, ENCARGADO)
                        .requestMatchers("/api/compras/**", "/api/devoluciones/**")
                        .hasAnyRole(ADMINISTRADOR, ENCARGADO)
                        .requestMatchers(HttpMethod.GET, "/api/productos/**", "/api/clientes/**")
                        .authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/ventas/reporte")
                        .hasAnyRole(ADMINISTRADOR, ENCARGADO)
                        .requestMatchers(HttpMethod.PATCH, "/api/ventas/*/cancelar")
                        .hasAnyRole(ADMINISTRADOR, ENCARGADO)
                        .requestMatchers("/api/productos/**", "/api/categorias/**",
                                "/api/proveedores/**", "/api/promociones/**", "/api/clientes/**")
                        .hasAnyRole(ADMINISTRADOR, ENCARGADO)
                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();

        config.setAllowedOrigins(allowedOrigins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept"));
        config.setAllowCredentials(false);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}