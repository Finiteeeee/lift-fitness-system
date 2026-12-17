# 动作成绩与看板口径

## 功能入口

会员：我的→动作成绩与进步（`pages/performance/index`）。教练：我的会员→会员详情→查看/刷新成绩。

仅查询本人或同机构有效绑定会员。每种动作和记录方式单独选择，不比较不同会员的力量，不估算热量或1RM。所有成绩来自已保存的COMPLETED场次，包括提前结束中的完成组；草稿/取消/未勾选组不进入成绩。

## 代表组和历史最佳

- 负重：每个场次取最高负重的一个真实组，同重量优先较多次数。重量和次数来自同一组，绝不把最大重量与另一组次数拼接。
- 自重次数：每次取最多次数的真实单组；计时：取最长单组秒数。
- 本次/上次：按完成时间、场次ID倒序的最近两次，同日多场仍独立。不把“较上次”写成“较昨天”。
- 同重量显示次数差；不同重量同时列重量与次数差，不能只凭重量变化宣称进步/退步。
- 历史最佳查询全部已保存场次，与页面最近30次记录的窗口独立。该“最佳”只是记录中的最高负重组/最多次数组/最长时间，不代表完整训练质量。
- 旧record汇总行以SUMMARY方式单列（历史汇总负重）；没有session_id的零散旧记录留在原历史参考区，不补造训练场次。动作名称使用当前动作库名称，数值保持原记录。

## 看板

会员主统计：训练天数、完成场次、当前目标；近7日展示每天完成场次。教练首页同样显示每日完成场次，活跃排行只按近7日天数/场次排序，同分会员ID升序。容量API字段兼容保留，历史详情可参考，但不是主看板和排行依据。

## 代码定位

| 功能 | 文件 |
| --- | --- |
| 成绩接口 | PerformanceController.java |
| 身份与权限 | PerformanceService.java |
| 代表组/历史最佳SQL | PerformanceMapper.java |
| 返回数据 | dto/ActionPerformance.java |
| 会员页与API | src/pages/performance/index.vue / src/api/performance.ts |
| 双端共享文案与单位 | src/utils/performance.js |
| 纯数据类型 | src/types/performance.ts（教练端不会依赖UniApp请求封装） |
| 教练成绩区 | coach-web/src/components/ActionPerformance.vue |

接口：GET /api/stats/actions；GET /api/stats/action/{actionId}?mode=WEIGHT_REPS。教练对应GET /api/coach/member/{memberId}/performance及其/{actionId}?mode=...。支持WEIGHT_REPS、REPS_ONLY、DURATION、SUMMARY。返回latest、previous、best、history，history最多30个场次，空值明确返回null/空数组。

不新增表、依赖或迁移；使用原有只读workout_record视图及workout_set。SQL先按场次选择一组实际数据，再取最近/最佳；不写入历史记录，也不改变推送快照。

## 验证与边界

PerformanceIntegrationTest覆盖真实组配对、历史最佳超出30次窗口、模式分离、草稿/未完成排除、旧记录隔离及教练解绑权限；训练统计回归确认旧volume兼容与新sessions正确映射。前端覆盖失败重试、实际组展示、对比和窄屏。scripts/smoke-performance.mjs仅对fitness_stage2_test创建隔离账号和明确测试场次，两端实际接口/UI读取一致后finally清理。

本批H5和Web做浏览器及隔离实际接口验证；微信/App做资源编译与产物校验，不沿用旧批次的真机结果声称此新页面已通过实体手机验收。
