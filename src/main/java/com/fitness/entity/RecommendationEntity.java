package com.fitness.entity;
import com.baomidou.mybatisplus.annotation.*;
import java.time.LocalDateTime;
import lombok.Data;
@Data
@TableName("recommendation")
public class RecommendationEntity {
    @TableId(type=IdType.AUTO)
    private Long id;
    private Long gymId;
    private Long memberId;
    private Long requestedBy;
    private String ruleVersion;
    private String inputSnapshot;
    private String resultSnapshot;
    private LocalDateTime createTime;
}
