package com.fitness.service;

import com.fitness.entity.*;
import java.time.LocalDate;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class RecommendationEngineTest {
    private final RecommendationEngine engine=new RecommendationEngine();
    private final LocalDate today=LocalDate.of(2026,10,26);
    private UserEntity member() {
        var u=new UserEntity();u.setStatus(1);u.setGoal("增肌");u.setFitnessLevel("INTERMEDIATE");
        u.setAvailableEquipment("杠铃、深蹲架、训练凳、哑铃");u.setTrainingLimitations("无");return u;
    }
    private ActionEntity action(long id,String name,String muscle,String equipment,String level) {
        var a=new ActionEntity();a.setId(id);a.setName(name);a.setTargetMuscle(muscle);a.setEquipment(equipment);a.setDifficulty(level);return a;
    }
    private List<ActionEntity> actions() {
        return List.of(action(1,"深蹲","腿部、臀部","杠铃","中级"),action(2,"卧推","胸部","杠铃","中级"),
                action(3,"哑铃侧平举","肩部","哑铃","初级"),action(4,"硬拉","背部、腿部","杠铃","高级"));
    }
    @Test void ranksNeglectedMusclesAndExplainsActualHistoryAndEquipment() {
        var r=engine.recommend(member(),actions(),Map.of("下肢",today.minusDays(14),"胸部",today.minusDays(3)),today);
        assertEquals(1L,r.actions().get(0).actionId());
        assertTrue(r.actions().get(0).reasons().stream().anyMatch(s->s.contains("14天")));
        assertTrue(r.actions().get(0).reasons().stream().anyMatch(s->s.contains("深蹲架")));
        assertEquals(46,r.actions().get(0).score());
        assertTrue(r.reasons().stream().anyMatch(s -> s.contains(today.toString())));
        assertTrue(r.reasons().stream().anyMatch(s -> s.contains("只生成一次训练建议")));
    }
    @Test void missingEquipmentAndAccessoryAreHardConstraints() {
        var u=member();u.setAvailableEquipment("杠铃");
        assertTrue(engine.recommend(u,actions(),Map.of(),today).actions().isEmpty());
    }
    @Test void neverInventsEquipmentWhenProfileIsMissing() {
        var u=member();u.setAvailableEquipment(null);
        var r=engine.recommend(u,actions(),Map.of(),today);
        assertTrue(r.actions().isEmpty());assertTrue(r.reasons().get(0).contains("器械"));
    }
    @Test void noviceAndRecentRecoveryExcludeEvenHighScoringActions() {
        var u=member();u.setFitnessLevel("BEGINNER");
        var r=engine.recommend(u,actions(),Map.of("肩部",today.minusDays(1)),today);
        assertTrue(r.actions().isEmpty());
    }
    @Test void unknownDifficultyIsExcludedAndEmptyPoolDoesNotRelaxRules() {
        var a=action(99,"新动作","腿部","杠铃","未知");
        assertTrue(engine.recommend(member(),List.of(a),Map.of(),today).actions().isEmpty());
    }
    @Test void freeTextLimitationsRequireHumanAssessment() {
        var u=member();u.setTrainingLimitations("避免肩关节过度外展");
        var r=engine.recommend(u,actions(),Map.of(),today);
        assertTrue(r.actions().isEmpty());assertTrue(r.warnings().get(0).contains("教练"));
    }
    @Test void noHistoryIsDisclosedInsteadOfClaimingAnUntrainedFortnight() {
        var r=engine.recommend(member(),actions(),Map.of(),today);
        assertTrue(r.actions().get(0).reasons().get(0).contains("暂无"));
        assertFalse(r.actions().get(0).reasons().get(0).contains("距今14天"));
        assertEquals(r,engine.recommend(member(),actions(),Map.of(),today));
    }
    @Test void disabledOrUnknownProfileCannotGenerateActions() {
        var u=member();u.setStatus(0);assertTrue(engine.recommend(u,actions(),Map.of(),today).actions().isEmpty());
        u.setStatus(1);u.setFitnessLevel("UNKNOWN");assertTrue(engine.recommend(u,actions(),Map.of(),today).actions().isEmpty());
    }
    @Test void blankLimitationsAreDisclosedToCoach() {
        var u=member();u.setTrainingLimitations("");
        assertTrue(engine.recommend(u,actions(),Map.of(),today).warnings().stream().anyMatch(w->w.contains("尚未确认")));
    }
    @Test void catalogAccessoriesAndSecondaryMusclesRemainHardConstraints() {
        var a=action(100,"上斜哑铃弯举","手臂","哑铃","初级");
        a.setRequiredEquipment("哑铃、可调训练凳");a.setSecondaryMuscles("肩");
        assertTrue(engine.recommend(member(),List.of(a),Map.of(),today).actions().isEmpty());
        var u=member();u.setAvailableEquipment("哑铃、可调训练凳");
        assertEquals(1,engine.recommend(u,List.of(a),Map.of(),today).actions().size());
        assertTrue(engine.recommend(u,List.of(a),Map.of("肩部",today.minusDays(1)),today).actions().isEmpty());
        a.setRecordMode("DURATION");
        assertTrue(engine.recommend(u,List.of(a),Map.of(),today).actions().isEmpty());
    }
}
