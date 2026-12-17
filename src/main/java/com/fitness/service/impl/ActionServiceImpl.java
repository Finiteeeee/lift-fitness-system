package com.fitness.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fitness.entity.ActionEntity;
import com.fitness.mapper.ActionMapper;
import com.fitness.service.ActionService;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class ActionServiceImpl implements ActionService {
    private final ActionMapper actionMapper;

    public ActionServiceImpl(ActionMapper actionMapper) {
        this.actionMapper = actionMapper;
    }

    @Override
    public List<ActionEntity> listAll() {
        return actionMapper.selectList(Wrappers.<ActionEntity>lambdaQuery().orderByAsc(ActionEntity::getId));
    }
}
