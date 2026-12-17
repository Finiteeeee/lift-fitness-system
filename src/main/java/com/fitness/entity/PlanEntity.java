package com.fitness.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.time.LocalDateTime;
import lombok.Data;

@Data
@TableName("plan")
public class PlanEntity {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long userId;
    private String planName;
    private LocalDateTime createTime;
    private String source;
    private Long creatorId;
    private Long originPlanId;
    private Boolean isFrozen;
    private Long recommendationId;
}
