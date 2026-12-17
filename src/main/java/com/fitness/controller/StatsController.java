package com.fitness.controller;
import com.fitness.common.Result;
import com.fitness.dto.TrainingStatsResponse;
import com.fitness.service.StatsService;
import org.springframework.web.bind.annotation.*;
@RestController
@RequestMapping("/api/stats")
public class StatsController {
    private final StatsService service;
    public StatsController(StatsService service) { this.service=service; }
    @GetMapping("/me") public Result<TrainingStatsResponse> mine() { return Result.success(service.mine()); }
}
