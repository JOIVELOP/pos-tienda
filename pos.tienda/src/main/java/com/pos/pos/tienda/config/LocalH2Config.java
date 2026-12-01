package com.pos.pos.tienda.config;

import com.pos.pos.tienda.model.Usuario;
import com.pos.pos.tienda.repository.UsuarioRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;

import javax.sql.DataSource;

@Configuration
@Profile("dev-h2")
public class LocalH2Config {
    private static final Logger log = LoggerFactory.getLogger(LocalH2Config.class);

    @Bean
    ApplicationRunner localAdmin(UsuarioRepository usuarios, PasswordEncoder encoder,
                                DataSource dataSource,
                                @Value("${local.admin.password:}") String password) {
        if (password.isBlank() || password.length() < 12) {
            throw new IllegalStateException(
                    "Define POS_LOCAL_ADMIN_PASSWORD con al menos 12 caracteres para el perfil dev-h2");
        }
        return args -> {
            try (var connection = dataSource.getConnection()) {
                if (!connection.getMetaData().getURL().startsWith("jdbc:h2:mem:")) {
                    throw new IllegalStateException("El perfil dev-h2 requiere H2 en memoria");
                }
            }
            if (!usuarios.existsByUsername("admin.local")) {
                Usuario admin = new Usuario();
                admin.setNombre("Administrador");
                admin.setApellido("Local");
                admin.setUsername("admin.local");
                admin.setPassword(encoder.encode(password));
                admin.setRol(Usuario.Rol.ADMINISTRADOR);
                usuarios.saveAndFlush(admin);
            }
            log.warn("Perfil dev-h2: solo pruebas locales. Usuario admin.local; los datos se borran al detener el backend.");
        };
    }
}
