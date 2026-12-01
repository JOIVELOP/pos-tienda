package com.pos.pos.tienda;

import com.pos.pos.tienda.security.JwtUtil;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtUtilTest {
    @Test
    void generatedTokenPreservesClaimsAndConfiguredLifetime() {
        String secret = "jwt-unit-test-key-not-for-production-1234567890";
        long lifetimeMillis = 3_600_000L;
        JwtUtil jwt = new JwtUtil();
        ReflectionTestUtils.setField(jwt, "secret", secret);
        ReflectionTestUtils.setField(jwt, "expiration", lifetimeMillis);
        Instant before = Instant.now().minusSeconds(1);

        String token = jwt.generateToken("encargado", "ENCARGADO");

        Instant after = Instant.now();
        var claims = Jwts.parserBuilder().setSigningKey(Keys.hmacShaKeyFor(secret.getBytes()))
                .build().parseClaimsJws(token).getBody();
        Instant issuedAt = claims.getIssuedAt().toInstant();
        assertFalse(issuedAt.isBefore(before));
        assertFalse(issuedAt.isAfter(after));
        assertEquals(issuedAt.plusMillis(lifetimeMillis), claims.getExpiration().toInstant());
        assertEquals("encargado", jwt.extractUsername(token));
        assertEquals("ENCARGADO", jwt.extractRol(token));
        assertTrue(jwt.isTokenValid(token));
    }
}
