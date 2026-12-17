package com.fitness.service.impl;

import com.baomidou.mybatisplus.core.toolkit.Wrappers;
import com.fitness.dto.LastTrainingRecordResponse;
import com.fitness.dto.RecordBatchRequest;
import com.fitness.dto.RecordBatchSaveResponse;
import com.fitness.dto.RecordEntryRequest;
import com.fitness.entity.ActionEntity;
import com.fitness.entity.RecordEntity;
import com.fitness.mapper.ActionMapper;
import com.fitness.mapper.RecordMapper;
import com.fitness.mapper.UserMapper;
import com.fitness.service.RecordService;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RecordServiceImpl implements RecordService {
    private static final BigDecimal MAX_WEIGHT = new BigDecimal("99999.99");

    private final RecordMapper recordMapper;
    private final UserMapper userMapper;
    private final ActionMapper actionMapper;

    public RecordServiceImpl(RecordMapper recordMapper, UserMapper userMapper, ActionMapper actionMapper) {
        this.recordMapper = recordMapper;
        this.userMapper = userMapper;
        this.actionMapper = actionMapper;
    }

    @Override
    public LastTrainingRecordResponse getLastRecord(Long userId, Long actionId) {
        validateId(userId, "userId");
        validateId(actionId, "actionId");
        RecordEntity record = recordMapper.selectLatestByUserAndAction(userId, actionId);
        if (record == null) {
            return null;
        }
        return new LastTrainingRecordResponse(record.getWeight(), record.getReps(), record.getSets());
    }

    @Override
    @Transactional(rollbackFor = Exception.class)
    public RecordBatchSaveResponse saveBatch(RecordBatchRequest request) {
        validate(request);
        if (userMapper.selectById(request.userId()) == null) {
            throw new UserNotFoundException("用户不存在");
        }

        Set<Long> requestedActionIds = request.records().stream()
                .map(RecordEntryRequest::actionId)
                .collect(Collectors.toCollection(HashSet::new));
        Set<Long> existingActionIds = actionMapper.selectList(Wrappers.<ActionEntity>query()
                        .in("id", requestedActionIds)).stream()
                .map(ActionEntity::getId)
                .collect(Collectors.toSet());
        if (!existingActionIds.containsAll(requestedActionIds)) {
            throw new ActionNotFoundException("训练记录中包含不存在的动作");
        }

        LocalDate trainDate = LocalDate.now();
        List<RecordEntity> records = request.records().stream()
                .map(entry -> toEntity(request.userId(), entry, trainDate))
                .toList();
        int savedCount = recordMapper.insertBatch(records);
        if (savedCount != records.size()) {
            throw new IllegalStateException("训练记录写入不完整");
        }
        return new RecordBatchSaveResponse(savedCount, trainDate);
    }

    private void validate(RecordBatchRequest request) {
        if (request == null) {
            throw new IllegalArgumentException("请求内容不能为空");
        }
        validateId(request.userId(), "userId");
        if (request.records() == null || request.records().isEmpty()) {
            throw new IllegalArgumentException("records 不能为空");
        }
        for (RecordEntryRequest entry : request.records()) {
            if (entry == null) {
                throw new IllegalArgumentException("records 不能包含空记录");
            }
            validateId(entry.actionId(), "actionId");
            if (entry.weight() == null || entry.weight().compareTo(BigDecimal.ZERO) < 0
                    || entry.weight().compareTo(MAX_WEIGHT) > 0 || entry.weight().scale() > 2) {
                throw new IllegalArgumentException("weight 必须在 0 到 99999.99 之间，最多两位小数");
            }
            if (entry.reps() == null || entry.reps() < 1 || entry.reps() > 65535
                    || entry.sets() == null || entry.sets() < 1 || entry.sets() > 65535) {
                throw new IllegalArgumentException("reps 和 sets 必须在 1 到 65535 之间");
            }
        }
    }

    private void validateId(Long id, String fieldName) {
        if (id == null || id <= 0) {
            throw new IllegalArgumentException(fieldName + " 必须为正整数");
        }
    }

    private RecordEntity toEntity(Long userId, RecordEntryRequest entry, LocalDate trainDate) {
        RecordEntity record = new RecordEntity();
        record.setUserId(userId);
        record.setActionId(entry.actionId());
        record.setWeight(entry.weight());
        record.setReps(entry.reps());
        record.setSets(entry.sets());
        record.setTrainDate(trainDate);
        return record;
    }
}
