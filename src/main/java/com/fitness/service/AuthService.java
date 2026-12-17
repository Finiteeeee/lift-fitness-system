package com.fitness.service;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fitness.dto.UserProfileResponse;
import com.fitness.dto.LoginResponse;
import com.fitness.entity.UserEntity;
import com.fitness.mapper.UserMapper;
import java.time.Instant;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;

@Service
public class AuthService {
    private final UserMapper users;
    private final UserService userService;
    private final JwtEncoder encoder;
    private final String issuer;
    private final long ttl;
    public AuthService(UserMapper users, UserService userService, JwtEncoder encoder,
            @Value("${auth.issuer}") String issuer, @Value("${auth.ttl-seconds}") long ttl) {
        this.users = users;
        this.userService = userService;
        this.encoder = encoder;
        this.issuer = issuer;
        this.ttl = ttl;
    }
    public LoginResponse login(String username, String password) {
        return login(username,password,false);
    }
    public LoginResponse login(String username, String password, boolean management) {
        if (username == null || username.isBlank() || username.trim().length() > 64
                || password == null || password.isBlank()
                || password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 72) {
            throw new IllegalArgumentException("请输入有效账号和密码（密码最多 72 字节）");
        }
        var user = management ? userService.loginExisting(username.trim(),password) : userService.loginOrRegister(username.trim(), password);
        if(management && !java.util.Set.of("ADMIN","COACH").contains(user.getRole()))
            throw new AccessDeniedException("此账号尚未获得教练或管理员授权，请在会员端使用");
        var now = Instant.now();
        var claims = JwtClaimsSet.builder().issuer(issuer).subject(user.getId().toString())
                .issuedAt(now).expiresAt(now.plusSeconds(ttl)).claim("ver", user.getTokenVersion()).build();
        var token = encoder.encode(JwtEncoderParameters.from(
                JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        return new LoginResponse(token, "Bearer", ttl, UserProfileResponse.from(user));
    }
    public UserEntity currentUser() {
        return users.selectById(Long.valueOf(SecurityContextHolder.getContext().getAuthentication().getName()));
    }
    public Long currentUserId() {
        return Long.valueOf(SecurityContextHolder.getContext().getAuthentication().getName());
    }
    public void checkRequestedUser(Long requestedId) {
        if (requestedId != null && !currentUserId().equals(requestedId)) {
            throw new AccessDeniedException("不能访问其他会员的数据");
        }
    }
    public void logout() {
        users.update(null, Wrappers.<UserEntity>update().eq("id", currentUserId())
                .setSql("token_version = token_version + 1"));
    }
}
