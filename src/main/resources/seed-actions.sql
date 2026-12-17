INSERT INTO `action` (`name`, `target_muscle`, `equipment`, `difficulty`, `description`)
SELECT seed.`name`, seed.`target_muscle`, seed.`equipment`, seed.`difficulty`, seed.`description`
FROM (
    SELECT '卧推' AS `name`, '胸部' AS `target_muscle`, '杠铃' AS `equipment`, '中级' AS `difficulty`, '仰卧推举杠铃，锻炼胸大肌、三角肌前束和肱三头肌。' AS `description`
    UNION ALL SELECT '上斜哑铃卧推', '上胸', '哑铃', '中级', '上斜凳推举哑铃，重点刺激胸大肌上部。'
    UNION ALL SELECT '哑铃飞鸟', '胸部', '哑铃', '初级', '仰卧打开并合拢双臂，增加胸部伸展与收缩。'
    UNION ALL SELECT '深蹲', '腿部、臀部', '杠铃', '中级', '屈髋屈膝下蹲后站起，训练股四头肌和臀肌。'
    UNION ALL SELECT '硬拉', '背部、腿部', '杠铃', '高级', '保持脊柱中立，将杠铃从地面拉起，锻炼后链肌群。'
    UNION ALL SELECT '引体向上', '背部、手臂', '引体向上杆', '高级', '悬垂后将身体拉向横杆，训练背阔肌和肱二头肌。'
    UNION ALL SELECT '高位下拉', '背部', '高位下拉器械', '初级', '将横杆从头顶拉向上胸，训练背阔肌。'
    UNION ALL SELECT '坐姿划船', '背部', '坐姿划船器械', '初级', '坐姿将把手拉向躯干，训练中背部肌群。'
    UNION ALL SELECT '哑铃侧平举', '肩部', '哑铃', '初级', '双臂向身体两侧抬起哑铃，训练三角肌中束。'
    UNION ALL SELECT '杠铃弯举', '手臂', '杠铃', '初级', '屈肘将杠铃举向肩部，训练肱二头肌。'
    UNION ALL SELECT '绳索下压', '手臂', '绳索器械', '初级', '伸肘下压绳索把手，训练肱三头肌。'
    UNION ALL SELECT '平板支撑', '核心', '无器械', '初级', '保持俯撑姿势和躯干稳定，训练核心肌群。'
) AS seed
WHERE NOT EXISTS (
    SELECT 1 FROM `action` AS existing_action WHERE existing_action.`name` = seed.`name`
);
