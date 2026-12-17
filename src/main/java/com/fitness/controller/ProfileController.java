package com.fitness.controller;
import com.fitness.common.Result;
import com.fitness.dto.TrainingProfile;
import com.fitness.dto.ProfileOptions;
import com.fitness.service.ProfileService;
import org.springframework.web.bind.annotation.*;
@RestController
@RequestMapping("/api/profile")
public class ProfileController {
    private final ProfileService service;
    public ProfileController(ProfileService service) { this.service=service; }
    @GetMapping("/options") public Result<ProfileOptions> options() { return Result.success(service.options()); }
    @GetMapping public Result<TrainingProfile> get() { return Result.success(service.get()); }
    @PostMapping public Result<TrainingProfile> save(@RequestBody TrainingProfile profile) { return Result.success(service.save(profile)); }
}
