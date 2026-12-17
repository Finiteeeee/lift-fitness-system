package com.fitness.config;

import com.fitness.common.Result;
import com.fitness.mapper.UserMapper;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.core.OAuth2AuthenticationException;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class SecurityConfig {
    @Bean
    SecretKeySpec jwtKey(@Value("${auth.jwt-secret}") String secret) {
        byte[] bytes = Base64.getDecoder().decode(secret);
        if (bytes.length < 32) throw new IllegalArgumentException("JWT_SECRET 至少需要 32 个随机字节的 Base64");
        return new SecretKeySpec(bytes, "HmacSHA256");
    }
    @Bean
    JwtEncoder jwtEncoder(SecretKeySpec key) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(key));
    }
    @Bean
    JwtDecoder jwtDecoder(SecretKeySpec key, @Value("${auth.issuer}") String issuer) {
        var decoder = NimbusJwtDecoder.withSecretKey(key).macAlgorithm(MacAlgorithm.HS256).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(issuer));
        return decoder;
    }
    @Bean
    SecurityFilterChain security(HttpSecurity http, UserMapper users, ObjectMapper json,
            @Value("${auth.cors-origins}") String origins) throws Exception {
        var cors = new CorsConfiguration();
        cors.setAllowedOrigins(Arrays.stream(origins.split(",")).map(String::trim).toList());
        cors.setAllowedMethods(List.of("GET", "POST", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        cors.setAllowCredentials(false);
        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cors);
        http.cors(c -> c.configurationSource(source))
            .csrf(c -> c.disable())
            .sessionManagement(c -> c.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(c -> c
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/api/auth/login", "/api/user/login", "/api/action/list").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/action/detail/**").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .requestMatchers("/api/coach/**").hasRole("COACH")
                .requestMatchers("/api/push/**").hasRole("MEMBER")
                .requestMatchers("/api/workout/**", "/api/stats/**", "/api/profile/**", "/api/body/**").hasRole("MEMBER")
                .requestMatchers("/api/recommend/**").hasAnyRole("MEMBER", "COACH")
                .anyRequest().authenticated())
            .oauth2ResourceServer(c -> c.jwt(j -> j.jwtAuthenticationConverter(jwt -> {
                try {
                    var user = users.selectById(Long.valueOf(jwt.getSubject()));
                    Object claim = jwt.getClaim("ver");
                    if (!(claim instanceof Number version) || user == null || !Integer.valueOf(1).equals(user.getStatus())
                            || !Long.valueOf(version.longValue()).equals(user.getTokenVersion())) {
                        throw new IllegalArgumentException();
                    }
                    return new JwtAuthenticationToken(jwt,
                            List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole())), jwt.getSubject());
                } catch (IllegalArgumentException ex) {
                    throw new OAuth2AuthenticationException("invalid_token");
                }
            })).authenticationEntryPoint((req, res, error) -> {
                res.setStatus(401);
                res.setContentType("application/json;charset=UTF-8");
                json.writeValue(res.getWriter(), Result.error(401, "登录已失效，请重新登录"));
            }))
            .exceptionHandling(c -> c
                .authenticationEntryPoint((req, res, error) -> {
                    res.setStatus(401);
                    res.setContentType("application/json;charset=UTF-8");
                    json.writeValue(res.getWriter(), Result.error(401, "请先登录"));
                })
                .accessDeniedHandler((req, res, error) -> {
                    res.setStatus(403);
                    res.setContentType("application/json;charset=UTF-8");
                    json.writeValue(res.getWriter(), Result.error(403, "无权执行此操作"));
                }));
        return http.build();
    }
}
