package com.fitness.controller;

import com.fitness.common.Result;
import com.fitness.dto.LastTrainingRecordResponse;
import com.fitness.dto.RecordBatchRequest;
import com.fitness.dto.RecordBatchSaveResponse;
import com.fitness.service.RecordService;
import com.fitness.service.AuthService;
import com.fitness.service.RecordService.ActionNotFoundException;
import com.fitness.service.RecordService.UserNotFoundException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/record")
public class RecordController {
    private final RecordService recordService;
    private final AuthService auth;

    public RecordController(RecordService recordService, AuthService auth) {
        this.recordService = recordService;
        this.auth = auth;
    }

    @GetMapping("/last")
    public ResponseEntity<Result<LastTrainingRecordResponse>> last(
            @RequestParam(required = false) Long userId,
            @RequestParam Long actionId) {
        try {
            auth.checkRequestedUser(userId);
            return ResponseEntity.ok(Result.success(recordService.getLastRecord(auth.currentUserId(), actionId)));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Result.error(400, exception.getMessage()));
        }
    }

    @PostMapping("/save-batch")
    public ResponseEntity<Result<RecordBatchSaveResponse>> saveBatch(
            @RequestBody(required = false) RecordBatchRequest request) {
        try {
            if (request == null) throw new IllegalArgumentException("请求不能为空");
            auth.checkRequestedUser(request.userId());
            return ResponseEntity.ok(Result.success(recordService.saveBatch(new RecordBatchRequest(
                    auth.currentUserId(), request.records()))));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Result.error(400, exception.getMessage()));
        } catch (UserNotFoundException exception) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Result.error(404, exception.getMessage()));
        } catch (ActionNotFoundException exception) {
            return ResponseEntity.badRequest().body(Result.error(400, exception.getMessage()));
        }
    }
}
