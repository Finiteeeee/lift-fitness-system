package com.fitness.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.fitness.dto.PlanActionDetailResponse;
import com.fitness.entity.PlanDetailEntity;
import java.util.List;
import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

public interface PlanDetailMapper extends BaseMapper<PlanDetailEntity> {
    @Insert({
        "<script>",
        "INSERT INTO plan_detail (plan_id, action_id, sets, reps, sort_order) VALUES",
        "<foreach collection='details' item='detail' separator=','>",
        "(#{detail.planId}, #{detail.actionId}, #{detail.sets}, #{detail.reps}, #{detail.sortOrder})",
        "</foreach>",
        "</script>"
    })
    int insertBatch(@Param("details") List<PlanDetailEntity> details);

    @Select("""
            SELECT pd.action_id AS actionId,
                   pd.sets AS sets,
                   pd.reps AS reps,
                   pd.sort_order AS sortOrder,
                   a.name AS actionName,
                   a.target_muscle AS targetMuscle,
                   a.equipment AS equipment,
                   a.difficulty AS difficulty,
                   a.description AS description, a.record_mode AS recordMode
            FROM plan_detail pd
            INNER JOIN action a ON a.id = pd.action_id
            WHERE pd.plan_id = #{planId}
            ORDER BY pd.sort_order ASC, pd.id ASC
            """)
    List<PlanActionDetailResponse> selectActionDetailsByPlanId(@Param("planId") Long planId);
}
