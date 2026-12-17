package com.fitness.mapper;

import com.baomidou.mybatisplus.core.mapper.BaseMapper;
import com.fitness.entity.PlanEntity;

public interface PlanMapper extends BaseMapper<PlanEntity> {
    @org.apache.ibatis.annotations.Select("SELECT * FROM plan WHERE id=#{id} FOR UPDATE")
    PlanEntity lockPlan(Long id);
}
