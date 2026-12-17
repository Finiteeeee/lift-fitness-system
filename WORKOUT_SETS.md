# 逐组训练记录与验收指南

本批把训练结果从“动作统一重量和组次”升级为真实逐组记录。会员可暂存、恢复、提前结束或放弃；旧记录保持原样，教练端同步查看新格式。

## 会员验收步骤

1. 打开会员端，登录后在计划页创建一个只含卧推的计划，设置4组，并选为今日计划。
2. 首页应显示这个计划的真实名称和当前星期。点击“开始训练”。
3. 第1组填写60kg、10次，点击“完成本组”；第2组可点击“沿用上一组”，再改为55kg、8次，点击“完成本组”。其余两组不勾选。进度应为2/4组。
4. 点击“暂存并退出”。首页显示“继续训练”。重新进入或刷新页面后再进入，两组数据和完成状态应恢复；此时训练历史和统计不应新增已完成训练。
5. 点击“结束并保存”，确认“提前结束”。打开“我的 → 训练历史 → 详情”，应显示“提前结束 · 完成2/4组”，逐组分别为60kg×10次和55kg×8次；容量为1040kg，未完成组不算成绩。教练会员详情中应看到相同结果。
6. 再开始一次训练，把4组都完成后保存；首页主按钮应显示“今日已训练完成”，鼓励语同一天刷新不变，仍可用“再练一次”开启新场次。
7. 新开始一次训练并点击“放弃本次训练”，取消确认应留在训练页；确认放弃后不新增历史，重新开始不应带回被放弃的数据。
8. 点击60秒后“暂停”，观察数秒数字应不变；点击“继续”后恢复倒计时；“清零”后显示00:00且不再提醒。
9. 可创建包含平板支撑的计划测试计时记录；新增计划的计时动作编辑器使用“每组秒数”。引体向上按自重次数记录，不要求输入重量。

这些重量仅用于软件验收，可填写模拟数据，无需真的完成对应负重。

## 数据与接口

- V5新增workout_set，扩展workout_session的record_format、completion_type、completed_sets、planned_sets、version、最近保存键/摘要及更新时间；action新增record_mode。V6只校准自重动作的新记录方式字段。
- workout_set每行保存一个真实组：client_set_id、action_id、set_number、record_mode、weight、reps、duration_seconds、completed。外键依附场次，稳定客户端组ID用于识别一组，事务替换草稿时不依赖数据库行ID。
- record_format=SUMMARY代表旧版汇总，SET代表新版逐组；不拆分或伪造旧记录。新格式不回写旧record表，避免双份统计。
- IN_PROGRESS是草稿，不计入训练历史/活跃度/容量；COMPLETED配合FULL或PARTIAL表示结束结果；CANCELLED不计成绩。完整度以训练开始快照的组数为下限，加组增加目标，删除原定未完成组不能伪造全部完成。
- 至少实际完成一组才能结束保存；没有完成组仍可暂存或放弃。部分结束也是一次真实训练，但必须显示完成X/Y组。
- 只读workout_record视图统一旧汇总与已结束场次的已勾选组，统计、最近记录、推荐历史和教练查询读取一致来源；计时/自重不被编造成负重容量。

| 接口 | 用途 |
| --- | --- |
| POST /api/workout/start | 新前端传resume=true，按本人和计划恢复未结束场次，否则创建并冻结计划快照 |
| GET /api/workout/state/{id} | 本人的云端草稿、版本和开始时计划 |
| GET /api/workout/last-sets?actionId= | 最近一次已结束训练中该动作实际完成的组 |
| POST /api/workout/save | sessionId、version、requestId、finish、sets；finish=false暂存，true结束 |
| POST /api/workout/cancel | sessionId与version；放弃草稿，不删除历史成绩 |
| GET /api/workout/today?planId= | 服务端日期、当日完成/部分完成、可恢复草稿ID |
| GET /api/workout/history、/detail/{id} | 原接口增加完成比例和setRecords，会员/教练详情保留旧格式兼容 |

旧/api/workout/complete只供未进入SET格式的旧客户端使用，新前端不调用；已进入逐组格式的草稿不能从旧入口覆盖。

## 保存与恢复边界

- 本机以会员ID和计划ID隔离草稿，修改后先落本机；700ms防抖同步云端，保存请求串行，显式暂存/结束等待队列。
- 最近一次保存请求的响应丢失，可以原样重试同一requestId；摘要不同则409。已接受其他更新的旧版本不能自动重放覆盖。
- 版本冲突保留本机输入并阻止继续覆盖。用户确认重新读取云端时，本机内容另存为冲突备份；不会悄悄抹掉另一设备的记录。
- 网络失败时提示尚未同步；暂存返回失败可选择保留本机并退出。本机草稿不是跨设备同步保证，清除App数据或浏览器缓存前应确认云端已同步。
- 结束和放弃需确认；编辑已完成组会取消该组勾选，沿用上一组只复制数据、不自动标记完成。
- 训练页优先返回原首页，避免重复首页造成状态陈旧；物理返回同样走暂存流程。完成状态按服务端当日和计划判定，提前结束不能显示为全部完成。

## 代码位置

| 功能 | 文件 |
| --- | --- |
| 事务、版本、逐组校验、暂存/结束/放弃 | src/main/java/com/fitness/service/WorkoutSetService.java |
| 接口入口 | src/main/java/com/fitness/controller/WorkoutController.java |
| 逐组表访问 | src/main/java/com/fitness/mapper/WorkoutSetMapper.java |
| 双端真实逐组历史 | src/main/java/com/fitness/service/WorkoutHistoryService.java |
| 训练输入与本机恢复 | src/pages/workout/index.vue |
| 暂停/继续/清零 | src/components/RestTimer.vue |
| 真实首页状态 | src/pages/index/index.vue |
| 会员历史 | src/pages/history/index.vue、detail.vue |
| 教练历史 | coach-web/src/components/WorkoutHistory.vue |

## 验证

- 本批通过后端78项、会员浏览器48项、教练浏览器6项、基础15项、平台产物4项；三端资源和教练生产构建通过。会员体验入口为http://localhost:5180，教练入口为http://localhost:5182。
- Maven使用LIFT_TEST_DB_URL指向fitness_stage2_test启用真实MySQL集成测试；包含旧功能回归和新增逐组/并发/模式/权限用例。
- pnpm test:e2e在390/768/1440三视口测试实际页面交互，API替身只在测试中；覆盖保存失败、响应丢失、冲突、暂存/放弃、每日状态、计时及记录模式。
- scripts/smoke-workout-sets.mjs在隔离8081后端、5173会员和5184教练服务验证真实1040kg及双端2/4组，无业务API替身；临时账号在finally清理。
- scripts/smoke-android-sets.mjs在Android10模拟器实际WebView验证相同流程及原生保存确认、暂停/清零；需ADB将模拟器8080映射至隔离8081。勿与源码热重载同时运行。
- 截图位于本机忽略目录.backups/workout-sets-visual。模拟器不等于实体手机性能或物理震感验收；微信本批以编译检查为准。

## 本批范围

保留暗黑主题，不扩充动作库、不改推荐评分，不把容量换成卡路里，不新增身体记录。上述内容继续按已批准的后续批次推进。
