package com.fitness.dto;

import java.util.*;

/** 档案选择项的唯一目录；器械值也直接供推荐引擎识别。旧版自由文本不强制改写。 */
public record ProfileOptions(List<String> goals, List<Choice> levels, List<Integer> weeklyDays,
        List<EquipmentGroup> equipmentGroups, List<EquipmentPreset> equipmentPresets,
        List<String> limitationParts) {
    public record Choice(String value, String label) {}
    public record EquipmentGroup(String label, List<String> items) {}
    public record EquipmentPreset(String label, List<String> items) {}
    public static ProfileOptions defaults() {
        return new ProfileOptions(List.of("增肌","减脂","力量","保持健康"),
            List.of(new Choice("BEGINNER","入门"),new Choice("INTERMEDIATE","中级"),new Choice("ADVANCED","进阶")),
            List.of(1,2,3,4,5,6,7),
            List.of(new EquipmentGroup("自由重量与附件",List.of("哑铃","杠铃","训练凳","可调训练凳","深蹲架","牧师凳")),
                new EquipmentGroup("固定器械",List.of("引体向上杆","高位下拉器械","坐姿划船器械","绳索器械","推胸器械","蝴蝶机","腿举机","腿屈伸器械","腿弯举器械")),
                new EquipmentGroup("自重训练",List.of("无器械"))),
            List.of(new EquipmentPreset("居家哑铃",List.of("哑铃","无器械")),
                new EquipmentPreset("健身房常见组合",List.of("哑铃","杠铃","训练凳","可调训练凳","深蹲架","引体向上杆","高位下拉器械","坐姿划船器械","绳索器械","无器械"))),
            List.of("肩部","腰背","膝部","手腕","肘部","髋部","踝部","其他情况"));
    }
    /** 同时接受旧版顿号/逗号等分隔形式；未知器械保留但不会获得推荐资格。 */
    public static Set<String> equipment(String value) {
        if(value==null || value.isBlank()) return Set.of();
        return new LinkedHashSet<>(Arrays.asList(value.trim().split("[、,，;；\\s]+")));
    }
    public static boolean noLimitations(String value) {
        return Set.of("无","无特殊限制","无训练限制").contains(Objects.toString(value,"").trim());
    }
}
