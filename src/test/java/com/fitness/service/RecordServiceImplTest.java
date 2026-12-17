package com.fitness.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.fitness.dto.RecordBatchRequest;
import com.fitness.dto.RecordEntryRequest;
import com.fitness.entity.ActionEntity;
import com.fitness.entity.RecordEntity;
import com.fitness.entity.UserEntity;
import com.fitness.mapper.ActionMapper;
import com.fitness.mapper.RecordMapper;
import com.fitness.mapper.UserMapper;
import com.fitness.service.impl.RecordServiceImpl;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.annotation.Transactional;

@ExtendWith(MockitoExtension.class)
class RecordServiceImplTest {
    @Mock
    private RecordMapper recordMapper;

    @Mock
    private UserMapper userMapper;

    @Mock
    private ActionMapper actionMapper;

    @InjectMocks
    private RecordServiceImpl recordService;

    @Test
    void returnsNullWhenThereIsNoPreviousRecord() {
        when(recordMapper.selectLatestByUserAndAction(4L, 9L)).thenReturn(null);

        assertNull(recordService.getLastRecord(4L, 9L));
    }

    @Test
    void returnsWeightRepsAndSetsFromMostRecentRecord() {
        RecordEntity latest = new RecordEntity();
        latest.setWeight(new BigDecimal("62.50"));
        latest.setReps(8);
        latest.setSets(4);
        when(recordMapper.selectLatestByUserAndAction(4L, 9L)).thenReturn(latest);

        var result = recordService.getLastRecord(4L, 9L);

        assertEquals(new BigDecimal("62.50"), result.weight());
        assertEquals(8, result.reps());
        assertEquals(4, result.sets());
    }

    @Test
    void batchSaveSetsCurrentDateAndInsertsAllEntries() {
        when(userMapper.selectById(4L)).thenReturn(new UserEntity());
        ActionEntity action1 = new ActionEntity();
        action1.setId(9L);
        ActionEntity action2 = new ActionEntity();
        action2.setId(10L);
        when(actionMapper.selectList(any(Wrapper.class))).thenReturn(List.of(action1, action2));
        when(recordMapper.insertBatch(any())).thenReturn(2);
        RecordBatchRequest request = new RecordBatchRequest(4L, List.of(
                new RecordEntryRequest(9L, new BigDecimal("60.00"), 8, 4),
                new RecordEntryRequest(10L, new BigDecimal("15.50"), 12, 3)));

        var response = recordService.saveBatch(request);

        assertEquals(2, response.savedCount());
        assertEquals(LocalDate.now(), response.trainDate());
        ArgumentCaptor<List<RecordEntity>> captor = ArgumentCaptor.forClass(List.class);
        verify(recordMapper).insertBatch(captor.capture());
        assertEquals(2, captor.getValue().size());
        assertEquals(4L, captor.getValue().get(0).getUserId());
        assertEquals(response.trainDate(), captor.getValue().get(1).getTrainDate());
    }

    @Test
    void rejectsInvalidRecordsBeforeDatabaseWrites() {
        RecordBatchRequest request = new RecordBatchRequest(4L, List.of(
                new RecordEntryRequest(9L, new BigDecimal("-1.00"), 8, 4)));

        assertThrows(IllegalArgumentException.class, () -> recordService.saveBatch(request));
    }

    @Test
    void batchSaveRunsInTransaction() throws Exception {
        Transactional transactional = RecordServiceImpl.class
                .getMethod("saveBatch", RecordBatchRequest.class)
                .getAnnotation(Transactional.class);

        assertTrue(transactional != null);
        assertTrue(transactional.rollbackFor().length > 0);
    }
}
