package com.fitness.controller;

import com.fitness.common.Result;
import com.fitness.entity.ActionEntity;
import com.fitness.service.ActionService;
import com.fitness.service.ActionGuideService;
import com.fitness.dto.ActionGuideResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/action")
public class ActionController {
    private final ActionService actionService;
    private final ActionGuideService guides;

    public ActionController(ActionService actionService,ActionGuideService guides) {
        this.actionService = actionService;
        this.guides=guides;
    }

    @GetMapping("/list")
    public Result<List<ActionEntity>> list() {
        return Result.success(actionService.listAll());
    }
    @GetMapping("/detail/{id}")
    public ResponseEntity<Result<ActionGuideResponse>> detail(@PathVariable Long id) {
        var value=guides.detail(id);
        return value==null?ResponseEntity.status(404).body(Result.error(404,"动作不存在")):ResponseEntity.ok(Result.success(value));
    }
}
