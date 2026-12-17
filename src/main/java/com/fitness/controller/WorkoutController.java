package com.fitness.controller;

import com.fitness.common.Result;
import com.fitness.dto.*;
import com.fitness.service.WorkoutHistoryService;
import com.fitness.entity.WorkoutSessionEntity;
import com.fitness.service.WorkoutService;
import com.fitness.service.WorkoutSetService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/workout")
public class WorkoutController {
    private final WorkoutService service;
    private final WorkoutHistoryService history;
    private final WorkoutSetService sets;
    public WorkoutController(WorkoutService service, WorkoutHistoryService history, WorkoutSetService sets) { this.service = service; this.history=history;this.sets=sets; }
    @GetMapping("/history") public Result<WorkoutHistoryPage> history(@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="10") int pageSize) {
        return Result.success(history.mine(page,pageSize));
    }
    @GetMapping("/detail/{sessionId}") public Result<WorkoutDetailResponse> detail(@PathVariable Long sessionId) {
        return Result.success(history.myDetail(sessionId));
    }
    public record StartRequest(Long planId, String requestId, Boolean resume) {}
    @PostMapping("/start")
    public Result<WorkoutSessionEntity> start(@RequestBody StartRequest request) {
        return Result.success(Boolean.TRUE.equals(request.resume())?sets.resumeOrStart(request.planId(),request.requestId()):service.start(request.planId(), request.requestId()));
    }
    @GetMapping("/state/{id}") public Result<WorkoutStateResponse> state(@PathVariable Long id){return Result.success(sets.state(id));}
    @GetMapping("/last-sets") public Result<java.util.List<com.fitness.entity.WorkoutSetEntity>> last(@RequestParam Long actionId){return Result.success(sets.last(actionId));}
    @GetMapping("/today") public Result<WorkoutSetService.Today> today(@RequestParam Long planId){return Result.success(sets.today(planId));}
    @PostMapping("/save") public Result<WorkoutSessionEntity> save(@RequestBody WorkoutSaveRequest request){return Result.success(sets.save(request));}
    public record CancelRequest(Long sessionId,Integer version) {}
    @PostMapping("/cancel") public Result<WorkoutSessionEntity> cancel(@RequestBody CancelRequest request){return Result.success(sets.cancel(request.sessionId(),request.version()));}
    @PostMapping("/complete")
    public Result<WorkoutSessionEntity> complete(@RequestBody WorkoutCompleteRequest request) {
        return Result.success(service.complete(request));
    }
}
