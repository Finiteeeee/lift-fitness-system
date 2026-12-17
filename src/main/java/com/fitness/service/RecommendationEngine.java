package com.fitness.service;

import com.fitness.dto.RecommendationResponse;
import com.fitness.dto.ProfileOptions;
import com.fitness.dto.RecommendationResponse.RecommendedAction;
import com.fitness.entity.*;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Lift rule-v1: a deterministic, explainable ranking, not a medical prescription or a learned model.
 * Hard constraints run BEFORE scoring. Unknown equipment/difficulty cannot be rewarded into eligibility.
 * Score = 2 * min(days since last muscle training, 28) + goal match (0/10) + level match (0/8).
 * No history is assigned a disclosed 14-day neutral priority, NEVER described as "14 days untrained".
 */
public class RecommendationEngine {
    public static final String VERSION="lift-rule-v1";
    public RecommendationResponse recommend(UserEntity user,List<ActionEntity> actions,Map<String,LocalDate> history,LocalDate today) {
        // 第一步：校验画像。缺失信息明确返回，不把“未填写器械”当作拥有健身房全部器械。
        var reasons=new ArrayList<String>(); var warnings=new ArrayList<String>();
        if(!Integer.valueOf(1).equals(user.getStatus())) return empty("账号未启用，不能生成计划");
        if(user.getAvailableEquipment()==null || user.getAvailableEquipment().isBlank()) return empty("请先填写真实可用器械，再获取建议");
        if(!Set.of("增肌","减脂","力量","保持健康").contains(Objects.toString(user.getGoal(),""))) return empty("请先填写支持的训练目标");
        int level=level(user.getFitnessLevel());
        if(level<0) return empty("请先填写训练等级");
        String limitations=Objects.toString(user.getTrainingLimitations(),"").trim();
        if(!limitations.isBlank() && !ProfileOptions.noLimitations(limitations))
            return new RecommendationResponse(VERSION,"需要教练评估",List.of("已填写训练限制："+limitations),
                    List.of("规则引擎不能判断伤病或自由文本限制；请教练先评估，再手动定制，不自动推荐动作。"),List.of());
        if(limitations.isBlank()) warnings.add("训练限制尚未确认，请先与会员核实。");
        var equipment=ProfileOptions.equipment(user.getAvailableEquipment());
        var candidates=new ArrayList<RecommendedAction>();
        var allMuscles=new HashMap<Long,List<String>>();
        int excluded=0;
        for(var action:actions) {
            // 第二步：先执行硬约束，评分再高也不能绕过等级、器械附件和恢复条件。
            int difficulty=level(action.getDifficulty());
            var muscles=muscles(action.getTargetMuscle()+"、"+Objects.toString(action.getSecondaryMuscles(),""));
            allMuscles.put(action.getId(),muscles);
            var required=requiredEquipment(action);
            if(difficulty<0 || difficulty>level || muscles.isEmpty() || required==null || !equipment.containsAll(required)
                    || "DURATION".equals(action.getRecordMode()) || Objects.toString(action.getName(),"").contains("平板支撑")) { excluded++; continue; }
            // A multi-muscle action is excluded if ANY of its target regions was trained in the last 48h (calendar-day approximation).
            var latest=muscles.stream().map(history::get).filter(Objects::nonNull).max(LocalDate::compareTo).orElse(null);
            long gap=latest==null ? 14 : ChronoUnit.DAYS.between(latest,today);
            if(gap<2) { excluded++; continue; }
            int goalBonus=goalBonus(user.getGoal(),action);
            // 第三步：线性加权评分，系数可在论文中逐项解释；无历史的默认值不伪装成真实缺练天数。
            int score=(int)Math.min(gap,28)*2+goalBonus+(difficulty==level?8:0);
            var why=new ArrayList<String>();
            why.add(latest==null ? "暂无"+String.join("/",muscles)+"训练记录，按无历史默认优先级评分"
                    : String.join("/",muscles)+"最近记录为"+latest+"，距今"+gap+"天");
            why.add(required.isEmpty()?"无需外部器械":"已确认器械："+String.join("、",new TreeSet<>(required)));
            why.add("动作难度不超过会员等级"+(goalBonus>0?"；匹配"+user.getGoal()+"目标":""));
            int sets=level==0?2:3;
            int reps="力量".equals(user.getGoal())?6:"减脂".equals(user.getGoal())?12:10;
            candidates.add(new RecommendedAction(action.getId(),action.getName(),action.getTargetMuscle(),action.getEquipment(),sets,reps,0,score,why));
        }
        candidates.sort(Comparator.comparingInt(RecommendedAction::score).reversed().thenComparing(RecommendedAction::actionId));
        // 第四步：同分按ID稳定排序；先覆盖不同肌群，再补充动作，避免同一部位占满整套计划。
        // Prefer coverage first. Then fill at most two actions for any one region, up to four actions total.
        var selected=new ArrayList<RecommendedAction>(); var used=new HashMap<String,Integer>();
        for(int pass=0;pass<2;pass++) for(var a:candidates) {
            var groups=allMuscles.get(a.actionId());
            final int max=pass+1;
            if(selected.size()<4 && selected.stream().noneMatch(s->s.actionId().equals(a.actionId()))
                    && groups.stream().allMatch(g->used.getOrDefault(g,0)<max)) {
                selected.add(new RecommendedAction(a.actionId(),a.name(),a.targetMuscle(),a.equipment(),a.sets(),a.reps(),selected.size(),a.score(),a.reasons()));
                groups.forEach(g->used.merge(g,1,Integer::sum));
            }
        }
        reasons.add("建议基准日期："+today+"；训练记录用于恢复间隔判断，不将身体测量变化直接解释为训练效果");
        reasons.add("每周可训练天数："+Objects.toString(user.getWeeklyTrainingDays(),"未填写")+"；本次只生成一次训练建议，周安排由教练审核");
        reasons.add("按"+user.getGoal()+"目标和"+user.getFitnessLevel()+"等级，先校验器械/恢复间隔，再按近期缺练部位排序");
        reasons.add("评分＝缺练天数（上限28）×2＋目标匹配分（0/10）＋等级匹配分（0/8）；同分按动作ID排序");
        reasons.add("硬筛选排除"+excluded+"个动作；优先覆盖不同肌群，最多4个动作");
        warnings.add("组次是保守初始建议，重量由会员记录；教练应结合动作质量调整。减脂目标不估算热量消耗。");
        if(selected.isEmpty()) warnings.add("当前动作库没有满足器械、等级和恢复条件的动作；请完善画像或由教练手动定制，不能放宽硬约束兜底。");
        return new RecommendationResponse(VERSION,"个性化训练建议",reasons,warnings,selected);
    }
    private RecommendationResponse empty(String reason) {
        return new RecommendationResponse(VERSION,"暂不能生成建议",List.of(reason),List.of(),List.of());
    }
    private int level(String value) {
        return switch(Objects.toString(value,"")) {
            case "BEGINNER","初级" -> 0;
            case "INTERMEDIATE","中级" -> 1;
            case "ADVANCED","高级" -> 2;
            default -> -1;
        };
    }
    public static List<String> muscles(String value) {
        var groups=new ArrayList<String>(); String text=Objects.toString(value,"");
        if(text.contains("胸")) groups.add("胸部");
        if(text.contains("背")) groups.add("背部");
        if(text.contains("腿") || text.contains("臀")) groups.add("下肢");
        if(text.contains("肩")) groups.add("肩部");
        if(text.contains("手臂") || text.contains("二头") || text.contains("三头")) groups.add("手臂");
        if(text.contains("核心") || text.contains("腹")) groups.add("核心");
        return groups;
    }
    private Set<String> requiredEquipment(ActionEntity action) {
        // 扩充目录显式列出附件，不能按名称猜测或遗漏训练凳、支架等条件。
        if(action.getRequiredEquipment()!=null) {
            var required=ProfileOptions.equipment(action.getRequiredEquipment());
            var known=new HashSet<String>();
            ProfileOptions.defaults().equipmentGroups().forEach(group->known.addAll(group.items()));
            return known.containsAll(required)?required:null;
        }
        String value=Objects.toString(action.getEquipment(),"");
        if(Set.of("无器械","自重").contains(value)) return Set.of();
        if(!Set.of("杠铃","哑铃","引体向上杆","高位下拉器械","坐姿划船器械","绳索器械").contains(value)) return null;
        var required=new HashSet<String>(); required.add(value);
        String name=Objects.toString(action.getName(),"");
        if(name.equals("深蹲")) required.add("深蹲架");
        if(name.contains("卧推") || name.contains("飞鸟")) required.add(name.contains("上斜")?"可调训练凳":"训练凳");
        return required;
    }
    private int goalBonus(String goal,ActionEntity a) {
        boolean compound=Set.of("卧推","深蹲","硬拉","引体向上","高位下拉","坐姿划船","上斜哑铃卧推").contains(a.getName());
        return switch(goal) {
            case "力量","增肌" -> compound?10:0;
            case "减脂","保持健康" -> muscles(a.getTargetMuscle()).contains("下肢") || compound?10:0;
            default -> 0;
        };
    }
}
