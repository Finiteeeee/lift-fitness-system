package com.fitness.dto;
import com.fitness.entity.ActionEntity;
import java.util.List;
public record ActionGuideResponse(ActionEntity action, List<String> steps, String tips, String illustrationPath) {}
