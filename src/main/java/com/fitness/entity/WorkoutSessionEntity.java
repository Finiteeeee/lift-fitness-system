package com.fitness.entity;

import com.baomidou.mybatisplus.annotation.*;
import java.time.LocalDateTime;
import lombok.Data;
import com.fasterxml.jackson.annotation.JsonIgnore;

@Data
@TableName("workout_session")
public class WorkoutSessionEntity {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long userId;
    private Long planId;
    private LocalDateTime startedAt;
    private LocalDateTime completedAt;
    private String status;
    private String requestId;
    private String recordFormat;
    private String completionType;
    private Integer completedSets;
    private Integer plannedSets;
    private Integer version;
    private LocalDateTime updatedAt;
    @JsonIgnore private String lastSaveKey;
    @JsonIgnore private String lastSaveHash;
    @JsonIgnore private String planSnapshot;
}
