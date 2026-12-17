# 训练历史与训练详情

## 使用入口

- 会员：我的 → 训练历史 → 点击一场训练。列表按完成时间倒序，支持刷新、加载更多和失败重试。详情展示开始/完成时间、计划名称、动作顺序、实际重量/组数/次数、逐动作容量和总容量。
- 教练：我的会员 → 会员详情 → 已完成训练 → 查看训练。分页列表与详情抽屉仅展示当前有效绑定会员的场次；解绑后接口立即拒绝新请求。
- 新训练详情显示“开始时计划组次”，用于对照实际执行。此版本只读，不提供修改/删除历史记录，避免破坏统计口径。

## 接口定位

| 请求 | 权限与用途 |
| --- | --- |
| GET /api/workout/history?page=1&pageSize=10 | MEMBER，只查本人已完成场次 |
| GET /api/workout/detail/{sessionId} | MEMBER，只查本人已完成场次详情 |
| GET /api/coach/member/{memberId}/workouts?page=1&pageSize=10 | COACH，同机构有效绑定会员的历史 |
| GET /api/coach/member/{memberId}/workout/{sessionId} | COACH，先检查绑定，再检查场次归属 |

统一Result封装。列表data为 `{items,total,page,pageSize}`，详情data为 `{session,records}`。每页1–50条，页码1–100000；默认10条，服务端按completed_at DESC、id DESC稳定排序。不存在、未完成或不属于当前可见会员的场次统一403，避免泄露他人场次是否存在；参数不合法400，未登录401。

session包含id、planId、planName、startedAt、completedAt、actionCount、totalVolume、snapshotAvailable。records包含actionId、actionName、targetMuscle、equipment、weight、sets、reps、volume、plannedSets、plannedReps。

## 真实数据与快照

- 历史单位是workout_session，只有COMPLETED进入列表，容量Σ(record.weight × reps × sets)，与现有统计接口一致。IN_PROGRESS/CANCELLED及session_id为NULL的旧动作记录不会被补造成训练场次。
- Flyway V4增加可空JSON列 `workout_session.plan_snapshot`，并增加用户/状态/完成时间/ID复合索引；不重建旧表、不回填虚构历史。
- 从本版本开始，在训练开始时冻结PlanDetailResponse：计划名称、动作名称/肌群/器械/顺序和原定组次。后续改名、调整计划不会改变已保存快照。
- 完成训练按开始时的动作集合校验，允许按实际负荷/组次记录。详情按照快照顺序排列，重量/组次/容量始终读取实际record行，而非原定处方。
- 早期场次快照为NULL，仍可回看实际负荷；名称使用当前资料，页面明确提示无法还原当时名称与原定组次，plannedSets/plannedReps返回NULL。没有伪造训练时长或历史推荐理由。
- plan_snapshot不出现在开始/完成接口实体响应中；历史接口只返回展示必需字段，不返回密码、Token或内部请求标识。

## 直观的代码结构

| 层 | 文件 |
| --- | --- |
| 会员页面 | src/pages/history/index.vue、detail.vue；src/pages/mine/index.vue入口 |
| 会员API | src/api/workout.ts |
| 教练页面 | coach-web/src/pages/MemberDetail.vue、coach-web/src/components/WorkoutHistory.vue |
| 教练API | coach-web/src/api/workout.ts |
| 后端入口 | src/main/java/com/fitness/controller/WorkoutController.java、CoachController.java |
| 查询与权限 | src/main/java/com/fitness/service/WorkoutHistoryService.java |
| 分页/聚合SQL | src/main/java/com/fitness/mapper/WorkoutHistoryMapper.java |
| 开始快照/完成校验 | src/main/java/com/fitness/service/WorkoutService.java |
| 迁移 | src/main/resources/db/migration/V4__workout_history_snapshot.sql |

页面沿用现有AppPage/AppCard、暗黑色阶与荧光绿，不增加UI运行依赖。列表分页错误保留已加载内容；详情错误不展示旧详情；教练切换会员时，迟到响应不能覆盖当前会员内容。

## 验证与本地复测

- 后端集成测试在fitness_stage2_test隔离库执行，覆盖已完成筛选、统计一致、分页稳定排序、空结果、参数边界、名称/原定组次快照、动作顺序、开始后计划变更、旧NULL快照、会员越权及教练解绑。
- tests/e2e/history.spec.js覆盖三视口下入口、分页失败重试、实际/计划对照、旧历史提示、未登录门禁、无效ID和403错误。
- tests/coach/history.spec.js覆盖真实Element Plus抽屉、失败重试、切换会员时的迟到响应及组件解析警告。
- scripts/smoke-history.mjs创建并清理独立测试账号，验证真实MySQL/HTTP和两端页面：20kg×2组×10次＋60kg×3组×8次＝1840kg；计划改名后历史仍保留原名，非本人和解绑访问403。
- 运行真实脚本时，8081指向fitness_stage2_test，会员5173以VITE_API_BASE_URL=http://127.0.0.1:8081启动，教练5184以LIFT_API_PROXY=http://127.0.0.1:8081启动；在本机进程设置MYSQL_PWD后执行 `node scripts/smoke-history.mjs`。所有账号和业务数据在finally清理，截图在已忽略的.backups/history-visual。
- H5、微信、App构建检查通过不等同于本轮新增页面的真机验收；新历史页的微信/Android设备视觉与交互仍需设备可用时补测。

本机正式库V4已应用，迁移前SQL备份与全表原字段哈希在.backups/history-before-20261027-164858.sql/.json，迁移后核对原有数据无变化。正式库当前没有完成场次，原6条旧动作记录保留；完成一次新训练后历史列表才会出现对应场次。


## 逐组格式升级（2026-10-31）

新版SET场次按实际完成组展示setRecords，摘要返回completionType和completedSets/plannedSets；提前结束仍是已结束训练，但明确标识完成比例。SUMMARY保持旧版汇总，不能还原每组。新旧记录通过workout_record只读视图合并统计，不双写record；完整约束与验收见WORKOUT_SETS.md。
