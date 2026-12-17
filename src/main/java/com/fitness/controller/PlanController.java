package com.fitness.controller;

import com.fitness.common.Result;
import com.fitness.dto.PlanCreateRequest;
import com.fitness.dto.PlanDetailResponse;
import com.fitness.entity.PlanEntity;
import com.fitness.service.PlanService;
import com.fitness.service.AuthService;
import com.fitness.service.PlanService.ActionNotFoundException;
import com.fitness.service.PlanService.UserNotFoundException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/plan")
public class PlanController {
    private final PlanService planService;
    private final AuthService auth;

    public PlanController(PlanService planService, AuthService auth) {
        this.planService = planService;
        this.auth = auth;
    }

    @PostMapping("/create")
    public ResponseEntity<Result<PlanEntity>> create(@RequestBody(required = false) PlanCreateRequest request) {
        try {
            if (request == null) throw new IllegalArgumentException("请求不能为空");
            auth.checkRequestedUser(request.userId());
            return ResponseEntity.ok(Result.success(planService.create(new PlanCreateRequest(
                    auth.currentUserId(), request.planName(), request.actions()))));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Result.error(400, exception.getMessage()));
        } catch (UserNotFoundException exception) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Result.error(404, exception.getMessage()));
        } catch (ActionNotFoundException exception) {
            return ResponseEntity.badRequest().body(Result.error(400, exception.getMessage()));
        }
    }

    @PostMapping("/update/{planId}")
    public ResponseEntity<Result<PlanEntity>> update(
            @PathVariable Long planId, @RequestBody(required = false) PlanCreateRequest request) {
        try {
            if (request == null) throw new IllegalArgumentException("请求不能为空");
            auth.checkRequestedUser(request.userId());
            return ResponseEntity.ok(Result.success(planService.update(planId, new PlanCreateRequest(
                    auth.currentUserId(), request.planName(), request.actions()))));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Result.error(400, exception.getMessage()));
        } catch (ActionNotFoundException exception) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Result.error(404, exception.getMessage()));
        }
    }

    @GetMapping("/list")
    public ResponseEntity<Result<List<PlanEntity>>> list(@RequestParam(required = false) Long userId) {
        try {
            auth.checkRequestedUser(userId);
            return ResponseEntity.ok(Result.success(planService.listByUserId(auth.currentUserId())));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Result.error(400, exception.getMessage()));
        }
    }

    @GetMapping("/detail/{planId}")
    public ResponseEntity<Result<PlanDetailResponse>> detail(@PathVariable Long planId) {
        try {
            PlanDetailResponse detail = planService.getDetail(planId);
            if (detail == null) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Result.error(404, "训练计划不存在"));
            }
            auth.checkRequestedUser(detail.userId());
            return ResponseEntity.ok(Result.success(detail));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Result.error(400, exception.getMessage()));
        }
    }
}
