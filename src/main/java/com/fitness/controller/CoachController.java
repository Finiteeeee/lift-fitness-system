package com.fitness.controller;

import com.fitness.common.Result;
import com.fitness.dto.*;
import com.fitness.service.PushService;
import com.fitness.service.CoachService;
import com.fitness.service.StatsService;
import com.fitness.service.WorkoutHistoryService;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/coach")
public class CoachController {
    private final CoachService service;
    private final PushService pushes;
    private final StatsService stats;
    private final WorkoutHistoryService history;
    public CoachController(CoachService service,PushService pushes,StatsService stats,WorkoutHistoryService history) { this.service = service; this.pushes=pushes; this.stats=stats; this.history=history; }
    @GetMapping("/member/{memberId}/workouts") public Result<WorkoutHistoryPage> workouts(@PathVariable Long memberId,@RequestParam(defaultValue="1") int page,@RequestParam(defaultValue="10") int pageSize) {
        return Result.success(history.member(memberId,page,pageSize));
    }
    @GetMapping("/member/{memberId}/workout/{sessionId}") public Result<WorkoutDetailResponse> workout(@PathVariable Long memberId,@PathVariable Long sessionId) {
        return Result.success(history.memberDetail(memberId,sessionId));
    }
    @GetMapping("/stats") public Result<CoachStatsResponse> stats() { return Result.success(stats.coach()); }
    @GetMapping("/members")
    public Result<List<MemberSummaryResponse>> members() {
        return Result.success(service.members());
    }
    @GetMapping("/member/{memberId}")
    public Result<MemberDetailResponse> member(@PathVariable Long memberId) {
        return Result.success(service.member(memberId));
    }
    @GetMapping("/dashboard") public Result<CoachDashboardResponse> dashboard() { return Result.success(service.dashboard()); }
    @PostMapping("/push") public Result<PushResponse> push(@RequestBody PushPlanRequest body) { return Result.success(pushes.send(body)); }
    @GetMapping("/push/history") public Result<PushPageResponse> history(@RequestParam(defaultValue="1") int page) { return Result.success(pushes.list(page,true)); }
}
