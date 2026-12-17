package com.fitness.controller;
import com.fitness.common.Result;
import com.fitness.dto.*;
import com.fitness.service.PushService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/push")
public class PushController {
    private final PushService service;
    public PushController(PushService service) { this.service=service; }
    public record RejectRequest(String reason) {}
    @GetMapping("/list") public Result<PushPageResponse> list(@RequestParam(defaultValue="1") int page) { return Result.success(service.list(page,false)); }
    @GetMapping("/unread-count") public Result<Long> unread() { return Result.success(service.unreadCount()); }
    @GetMapping("/detail/{id}") public Result<PushResponse> detail(@PathVariable Long id) { return Result.success(service.detail(id)); }
    @PostMapping("/read/{id}") public Result<Void> read(@PathVariable Long id) { service.read(id); return Result.success(); }
    @PostMapping("/accept/{id}") public Result<PushResponse> accept(@PathVariable Long id) { return Result.success(service.accept(id)); }
    @PostMapping("/reject/{id}") public Result<PushResponse> reject(@PathVariable Long id,@RequestBody(required=false) RejectRequest body) {
        return Result.success(service.reject(id,body==null ? null : body.reason()));
    }
}
