package com.fitness.controller;

import com.fitness.common.Result;
import com.fitness.dto.*;
import com.fitness.service.AuthService;
import org.springframework.web.bind.annotation.*;

@RestController
public class AuthController {
    private final AuthService auth;
    public AuthController(AuthService auth) { this.auth = auth; }
    // The old URL remains an alias, with the same token response envelope.
    @PostMapping({"/api/auth/login", "/api/user/login"})
    public Result<LoginResponse> login(@RequestBody LoginRequest request) {
        return Result.success(auth.login(request.username(), request.password(), "coach-web".equals(request.client())));
    }
    @GetMapping("/api/auth/me")
    public Result<UserProfileResponse> me() { return Result.success(UserProfileResponse.from(auth.currentUser())); }
    @PostMapping("/api/auth/logout")
    public Result<Void> logout() { auth.logout(); return Result.success(); }
}
