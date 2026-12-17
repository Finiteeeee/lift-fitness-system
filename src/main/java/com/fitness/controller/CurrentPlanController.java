package com.fitness.controller;

import com.fitness.common.Result;
import com.fitness.dto.PlanDetailResponse;
import com.fitness.service.CurrentPlanService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/plan")
public class CurrentPlanController {
    private final CurrentPlanService service;
    public CurrentPlanController(CurrentPlanService service) { this.service = service; }
    @GetMapping("/current")
    public Result<PlanDetailResponse> current() { return Result.success(service.current()); }
    @PostMapping("/current/{planId}")
    public Result<Void> select(@PathVariable Long planId) { service.select(planId); return Result.success(); }
    @PostMapping("/current/actions")
    public Result<CurrentPlanService.AddResult> addAction(@RequestBody com.fitness.dto.PlanAddActionRequest request) {
        return Result.success(service.addAction(request));
    }
}
