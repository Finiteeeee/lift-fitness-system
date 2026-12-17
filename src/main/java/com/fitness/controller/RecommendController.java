package com.fitness.controller;
import com.fitness.common.Result;
import com.fitness.dto.RecommendationResponse;
import com.fitness.service.RecommendService;
import org.springframework.web.bind.annotation.*;
@RestController
@RequestMapping("/api/recommend")
public class RecommendController {
    private final RecommendService service;
    public RecommendController(RecommendService service) { this.service=service; }
    public record Request(Long memberId) {}
    @PostMapping("/plan") public Result<RecommendationResponse> plan(@RequestBody(required=false) Request request) {
        return Result.success(service.recommend(request==null?null:request.memberId()));
    }
}
