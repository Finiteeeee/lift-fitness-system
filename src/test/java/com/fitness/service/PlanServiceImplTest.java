package com.fitness.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.baomidou.mybatisplus.core.conditions.Wrapper;
import com.fitness.dto.PlanActionRequest;
import com.fitness.dto.PlanCreateRequest;
import com.fitness.entity.ActionEntity;
import com.fitness.entity.PlanEntity;
import com.fitness.entity.UserEntity;
import com.fitness.mapper.ActionMapper;
import com.fitness.mapper.PlanDetailMapper;
import com.fitness.mapper.PlanMapper;
import com.fitness.mapper.UserMapper;
import com.fitness.service.impl.PlanServiceImpl;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.annotation.Transactional;

@ExtendWith(MockitoExtension.class)
class PlanServiceImplTest {
    @Mock
    private PlanMapper planMapper;

    @Mock
    private PlanDetailMapper planDetailMapper;

    @Mock
    private ActionMapper actionMapper;

    @Mock
    private UserMapper userMapper;

    @InjectMocks
    private PlanServiceImpl planService;

    @Test
    void createsPlanAndBatchInsertsItsActions() {
        when(userMapper.selectById(7L)).thenReturn(new UserEntity());
        ActionEntity action = new ActionEntity();
        action.setId(3L);
        when(actionMapper.selectList(any(Wrapper.class))).thenReturn(List.of(action));
        when(planMapper.insert(any(PlanEntity.class))).thenAnswer(invocation -> {
            ((PlanEntity) invocation.getArgument(0)).setId(15L);
            return 1;
        });
        when(planDetailMapper.insertBatch(any())).thenReturn(2);

        PlanEntity created = planService.create(new PlanCreateRequest(7L, "周一胸+三头", List.of(
                new PlanActionRequest(3L, 4, 8, 0),
                new PlanActionRequest(3L, 3, 12, 1))));

        assertEquals(15L, created.getId());
        assertEquals("周一胸+三头", created.getPlanName());
        ArgumentCaptor<List<com.fitness.entity.PlanDetailEntity>> captor = ArgumentCaptor.forClass(List.class);
        verify(planDetailMapper).insertBatch(captor.capture());
        assertEquals(2, captor.getValue().size());
        assertEquals(15L, captor.getValue().get(0).getPlanId());
        assertEquals(1, captor.getValue().get(1).getSortOrder());
    }

    @Test
    void rejectsInvalidRequestBeforeWritingAnything() {
        assertThrows(IllegalArgumentException.class,
                () -> planService.create(new PlanCreateRequest(7L, "周一计划", List.of(
                        new PlanActionRequest(3L, 0, 8, 0)))));
    }

    @Test
    void creationRunsInTransaction() throws Exception {
        Transactional transactional = PlanServiceImpl.class
                .getMethod("create", PlanCreateRequest.class)
                .getAnnotation(Transactional.class);

        assertTrue(transactional != null);
        assertTrue(transactional.rollbackFor().length > 0);
    }
}
