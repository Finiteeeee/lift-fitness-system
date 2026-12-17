// API response fixture only. Production choices always come from /api/profile/options.
export const profileOptions = {
  goals: ['增肌', '减脂', '力量', '保持健康'],
  levels: [
    { value: 'BEGINNER', label: '入门' },
    { value: 'INTERMEDIATE', label: '中级' },
    { value: 'ADVANCED', label: '进阶' }
  ],
  weeklyDays: [1, 2, 3, 4, 5, 6, 7],
  equipmentGroups: [
    {
      label: '自由重量与附件',
      items: ['哑铃', '杠铃', '训练凳', '可调训练凳', '深蹲架', '牧师凳']
    },
    {
      label: '固定器械',
      items: [
        '引体向上杆',
        '高位下拉器械',
        '坐姿划船器械',
        '绳索器械',
        '推胸器械',
        '蝴蝶机',
        '腿举机',
        '腿屈伸器械',
        '腿弯举器械'
      ]
    },
    { label: '自重训练', items: ['无器械'] }
  ],
  equipmentPresets: [
    { label: '居家哑铃', items: ['哑铃', '无器械'] },
    {
      label: '健身房常见组合',
      items: [
        '哑铃',
        '杠铃',
        '训练凳',
        '可调训练凳',
        '深蹲架',
        '引体向上杆',
        '高位下拉器械',
        '坐姿划船器械',
        '绳索器械',
        '无器械'
      ]
    }
  ],
  limitationParts: ['肩部', '腰背', '膝部', '手腕', '肘部', '髋部', '踝部', '其他情况']
}
