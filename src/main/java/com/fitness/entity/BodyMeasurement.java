package com.fitness.entity;

import com.baomidou.mybatisplus.annotation.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Data;

@Data
@TableName("body_measurement")
public class BodyMeasurement {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long userId;
    private LocalDate measuredOn;
    private BigDecimal weight;
    private BigDecimal bodyFat;
    private BigDecimal waist;
    private Integer version;
}
