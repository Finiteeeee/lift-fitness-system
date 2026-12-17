package com.fitness.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("plan_detail")
public class PlanDetailEntity {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long planId;
    private Long actionId;
    private Integer sets;
    private Integer reps;
    private Integer sortOrder;
}
