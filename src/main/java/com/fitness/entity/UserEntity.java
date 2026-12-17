package com.fitness.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import lombok.Data;

@Data
@TableName("user")
public class UserEntity {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String username;
    private String password;
    private String gender;
    private Integer age;
    private BigDecimal height;
    private BigDecimal weight;
    private String goal;
    private Integer status;
    private LocalDateTime createTime;
    private String role;
    private Long gymId;
    private String realName;
    private String fitnessLevel;
    private Integer weeklyTrainingDays;
    private String availableEquipment;
    private String trainingLimitations;
    private String trainingPhase;
    private Long activePlanId;
    private Long tokenVersion;
    private LocalDateTime updateTime;
}
