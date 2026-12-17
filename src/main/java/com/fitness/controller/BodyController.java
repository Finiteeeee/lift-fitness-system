package com.fitness.controller;

import com.fitness.common.Result;
import com.fitness.dto.BodyDashboard;
import com.fitness.dto.BodySaveRequest;
import com.fitness.entity.BodyMeasurement;
import com.fitness.service.BodyService;
import org.springframework.web.bind.annotation.*;

@RestController
public class BodyController {
    private final BodyService service;

    public BodyController(BodyService service) {
        this.service = service;
    }

    @GetMapping("/api/body")
    public Result<BodyDashboard> mine(@RequestParam(defaultValue = "90") int days) {
        return Result.success(service.mine(days));
    }

    @PostMapping("/api/body/save")
    public Result<BodyMeasurement> save(@RequestBody BodySaveRequest body) {
        return Result.success(service.save(body));
    }

    @GetMapping("/api/coach/member/{memberId}/body")
    public Result<BodyDashboard> member(@PathVariable Long memberId,
            @RequestParam(defaultValue = "90") int days) {
        return Result.success(service.member(memberId, days));
    }
}
