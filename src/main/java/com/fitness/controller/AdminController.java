package com.fitness.controller;

import com.fitness.common.Result;
import com.fitness.dto.UserProfileResponse;
import com.fitness.service.AdminService;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final AdminService service;
    public AdminController(AdminService service) { this.service = service; }
    public record RoleRequest(String role) {}
    public record StatusRequest(Integer status) {}
    public record BindRequest(Long coachId, Long memberId) {}
    @GetMapping("/users")
    public Result<List<UserProfileResponse>> users() { return Result.success(service.listUsers()); }
    @GetMapping("/bindings")
    public Result<List<com.fitness.dto.BindingResponse>> bindings() { return Result.success(service.listBindings()); }
    @PostMapping("/user/{id}/role")
    public Result<Void> role(@PathVariable Long id, @RequestBody RoleRequest request) {
        service.changeRole(id, request.role()); return Result.success();
    }
    @PostMapping("/user/{id}/status")
    public Result<Void> status(@PathVariable Long id, @RequestBody StatusRequest request) {
        service.changeStatus(id, request.status()); return Result.success();
    }
    @PostMapping("/bind")
    public Result<Void> bind(@RequestBody BindRequest request) {
        service.bind(request.coachId(), request.memberId()); return Result.success();
    }
    @PostMapping("/unbind/{memberId}")
    public Result<Void> unbind(@PathVariable Long memberId) { service.unbind(memberId); return Result.success(); }
}
