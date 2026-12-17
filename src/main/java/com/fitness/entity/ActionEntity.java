package com.fitness.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import lombok.Data;

@Data
@TableName("action")
public class ActionEntity {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String name;
    private String targetMuscle;
    private String equipment;
    private String difficulty;
    private String description;
    private String recordMode;
    private String catalogKey;
    private String requiredEquipment;
    private String secondaryMuscles;
}
