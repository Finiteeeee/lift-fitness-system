package com.fitness.entity;
import com.baomidou.mybatisplus.annotation.*;
import java.math.BigDecimal;
import lombok.Data;
@Data @TableName("workout_set")
public class WorkoutSetEntity {
 @TableId(type=IdType.AUTO) private Long id;
 private Long sessionId; private Long actionId; private String clientSetId;
 private Integer setNumber; private String recordMode; private BigDecimal weight;
 private Integer reps; private Integer durationSeconds; private Boolean completed;
}
