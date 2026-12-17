package com.fitness.controller;
import com.fitness.common.Result;
import com.fitness.dto.ActionPerformance;
import com.fitness.dto.ActionPerformance.Option;
import com.fitness.service.PerformanceService;
import java.util.List;
import org.springframework.web.bind.annotation.*;
@RestController
public class PerformanceController {
    private final PerformanceService service;
    public PerformanceController(PerformanceService service){this.service=service;}
    @GetMapping("/api/stats/actions")
    public Result<List<Option>> mine(){return Result.success(service.options(null));}
    @GetMapping("/api/stats/action/{actionId}")
    public Result<ActionPerformance> mine(@PathVariable Long actionId,@RequestParam(defaultValue="WEIGHT_REPS") String mode){return Result.success(service.detail(null,actionId,mode));}
    @GetMapping("/api/coach/member/{memberId}/performance")
    public Result<List<Option>> member(@PathVariable Long memberId){return Result.success(service.options(memberId));}
    @GetMapping("/api/coach/member/{memberId}/performance/{actionId}")
    public Result<ActionPerformance> member(@PathVariable Long memberId,@PathVariable Long actionId,@RequestParam(defaultValue="WEIGHT_REPS") String mode){return Result.success(service.detail(memberId,actionId,mode));}
}
