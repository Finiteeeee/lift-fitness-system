package com.fitness.entity;
import com.baomidou.mybatisplus.annotation.*;
import java.time.LocalDateTime;
import lombok.Data;

@Data
@TableName("plan_push")
public class PlanPushEntity {
    @TableId(type = IdType.AUTO) private Long id;
    private Long gymId;
    private Long coachId;
    private Long memberId;
    private Long snapshotPlanId;
    private String status;
    private String coachNote;
    private String rejectReason;
    private Long acceptedPlanId;
    private LocalDateTime sentAt;
    private LocalDateTime readAt;
    private LocalDateTime respondedAt;
    private LocalDateTime expiresAt;
}
