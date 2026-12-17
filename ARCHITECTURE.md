# Lift 架构指导纲领

状态：方案已获用户确认；本文定义后续开发目标，不代表所有功能已经实现。
确认日期：2026-10-26。

## 产品定位与首版边界

Lift 面向一家实体健身房或工作室，为管理员、教练和会员提供个性化训练服务管理。
产品名与实际服务单位名称分别配置。首版聚焦会员管理、个性化计划、教练干预和训练反馈。

核心业务链路：管理员绑定教练与会员 → 训练画像/记录 → 规则推荐 → 教练调整并推送 → 会员采纳或拒绝 → 训练执行 → 教练查看反馈。

## 数据库升级目标

使用增量迁移，保留已有用户、计划和训练数据。旧账号默认迁移为 MEMBER，不补造旧记录中不存在的训练时长。

| 表 | 关键字段或变更 | 约束与职责 |
| --- | --- | --- |
| gym | id, name, status, create_time | 机构归属；首版允许只有一家机构 |
| user | 保留原字段；增加 role, gym_id, real_name, fitness_level, weekly_training_days, available_equipment, training_limitations, active_plan_id, token_version, update_time | role 为 ADMIN/COACH/MEMBER；status 只表示账号状态；训练阶段另设字段 |
| coach_member | id, gym_id, coach_id, member_id, status, bound_at, ended_at, created_by | 一会员仅一条有效主教练绑定；一教练可绑定多会员；转教练结束旧关系并保留历史；有效绑定唯一约束与事务共同防重 |
| plan | 增加来源、创建人、来源计划及冻结标记；建议字段 source, creator_id, origin_plan_id, is_frozen | 区分 DIY/RULE/COACH；规则版本及推荐理由可追溯；已推送版本不能被草稿修改 |
| plan_push | id, gym_id, coach_id, member_id, snapshot_plan_id, status, coach_note, reject_reason, accepted_plan_id, sent_at, read_at, responded_at, expires_at | 推送冻结内容、会员处理结果和来源追溯 |
| workout_session | id, user_id, plan_id, started_at, completed_at, status, request_id | 一条记录表示一次训练；唯一请求标识与场次状态防止重复完成 |
| record | 增加 session_id | 动作记录归属训练场次，保留原重量/次数/组数/日期 |

会员当前计划由服务端 `active_plan_id` 决定，Pinia 只缓存结果，保证跨设备一致性。
训练记录关联实际使用的计划版本，后续修改计划不得改变已发生的训练历史。

### 推送状态与事务

- 状态：PENDING、ACCEPTED、REJECTED、CANCELLED、EXPIRED。
- 推送时保留冻结计划快照，不引用仍可编辑的草稿内容。
- 采纳时在同一事务中复制会员个人计划、更新当前计划、写入 accepted_plan_id 并更新推送状态。
- 服务端以条件状态更新/锁与唯一约束保证幂等；重复点击只产生一次采纳结果。
- 拒绝保留原有个人计划，原因可选；解除绑定后撤销尚未处理的推送。
- 推送及响应使用数据库持久化；应用内收件箱、角标、进入页面刷新和前台轮询负责送达。
- 锁屏通知、微信订阅消息等属于独立通知渠道，不与应用内计划送达混淆。

## 身份与权限

后端使用与现有 Spring Boot 兼容的 Spring Security + JWT Bearer Token。
UniApp 与 Web 各自登录，调用同一身份体系；服务端统一验证身份、角色及对象权限。

- 身份：验证 Token、有效期、账号启用状态与 token_version。
- 角色：ADMIN 管理账号与绑定，COACH 管理名下会员，MEMBER 管理本人训练。
- 对象：每次读取会员资料、推送计划或处理推送，都检查机构、有效绑定或接收者归属。
- 会员接口从认证身份获取用户 ID，不信任客户端任意传入的 userId。
- 新注册只获得 MEMBER；教练/管理员身份由管理员授权，客户端不得自行选择生效。
- 登录资料不返回密码；沿用 BCrypt 密码存储。
- CORS 按开发/生产环境配置来源白名单，不作为权限控制的替代。
- 退出、账号停用与角色调整应让旧凭证失效；密钥与数据库密码不放入前端。

阶段②已落地：Spring Security + JWT、账号状态与 token_version 校验、机构管理员权限、有效教练绑定范围、会员计划/记录归属校验及服务端当前计划。客户端不再发送 userId；兼容旧请求时仍拒绝冒用其他用户 ID。运行与验证细节见 `BACKEND.md`。

## Web 教练管理后台

选择 Vue 3 + Vite + TypeScript + Vue Router + Pinia + Element Plus，图表使用 ECharts。
在同一 Git 仓库新增独立 `coach-web/` 应用，拥有自己的依赖和构建产物；UniApp 根目录及标准 pages/api 目录保持不变，后端独立部署。

页面：Login.vue、Dashboard.vue、Members.vue、MemberDetail.vue、PushPlan.vue、PushHistory.vue、BindMember.vue。
看板指标可点击进入会员列表/详情，再执行计划干预，不能成为孤立的展示图表。

| 功能 | 前端页面 / API 文件 | 接口 | 后端入口 |
| --- | --- | --- | --- |
| 登录 | Login.vue / auth.ts | POST /api/auth/login | AuthController |
| 当前身份 | auth.ts | GET /api/auth/me | AuthController |
| 退出 | auth.ts | POST /api/auth/logout | AuthController |
| 查看名下会员 | Members.vue / coach.ts | GET /api/coach/members | CoachController |
| 查看会员详情 | MemberDetail.vue / coach.ts | GET /api/coach/member/{memberId} | CoachController |
| 教练看板 | Dashboard.vue / coach.ts | GET /api/coach/dashboard | CoachController |
| 教练推送计划 | PushPlan.vue / coach.ts | POST /api/coach/push | CoachController |
| 会员推送列表 | pages/push/index.vue / push.ts | GET /api/push/list | PushController |
| 采纳计划 | pages/push/index.vue / push.ts | POST /api/push/accept/{pushId} | PushController |
| 拒绝计划 | pages/push/index.vue / push.ts | POST /api/push/reject/{pushId} | PushController |
| 规则推荐 | coach-web/src/api/recommend.ts / PushPlan.vue | POST /api/recommend/plan | RecommendController / RecommendService / RecommendationEngine |
| 开始/完成训练场次 | pages/workout/index.vue / workout.ts | POST /api/workout/start、/complete | WorkoutController / WorkoutService |
| 会员训练统计 | pages/mine/index.vue / stats.ts | GET /api/stats/me | StatsController / StatsService |
| 教练趋势/活跃排行 | Dashboard.vue / stats.ts | GET /api/coach/stats | CoachController / StatsService |
| 训练画像 | pages/profile/index.vue / profile.ts | GET、POST /api/profile | ProfileController / ProfileService |

阶段②会员端沿用 `src/api/user.ts` 封装登录/当前身份/退出；没有为了命名重复再建 auth.ts。`CurrentPlanController` 对应 `/api/plan/current`，`AdminController` 对应账号角色/状态及教练绑定。阶段③完成 Web 页面、教练看板和推送采纳；阶段④完成规则推荐、场次保存与统计，公式及验收口径见 `RECOMMENDATION.md`。

阶段③补充映射：`PushHistory.vue / coach.ts` → `GET /api/coach/push/history`；`BindMember.vue / admin.ts` → `/api/admin/users`、`/bindings`、`/bind`、`/unbind/{memberId}`；会员收件箱 `/api/push/unread-count`、`/detail/{id}`、`/read/{id}` 由 `PushController` 承担。推送列表与历史每页20条。

Web 登录附带 `client: "coach-web"`，只校验已有管理账号、不执行自动注册；会员端继续原登录/自动注册。Web 的 token 存在 sessionStorage，移动端由 Pinia/UniApp 存储管理；双方使用同一 JWT 后端，不共享浏览器存储作为鉴权依据。

事务统一先锁会员行，再锁涉及的教练行（多个教练按ID升序），最后锁绑定/推送行。采纳读取最新有效绑定；转绑和采纳串行化，避免旧教练在绑定失效后仍交付计划。快照不进入普通计划列表，不能直接设为当前计划。

继续使用直白的 controller/service/mapper/entity/dto 分层，业务集中在 CoachService、PushService、RecommendService 等明确命名的文件中。
路由和权限配置使用可直接查看的表，不引入难以追踪的动态菜单生成或多层领域框架。

## 个性化与统计口径

推荐输入为目标、训练经验、器械、可训练天数、训练限制及近期记录。
先进行硬约束筛选，再依据目标/难度/近期训练规则评分，输出方案、推荐理由和规则版本。
教练调整动作、组次并记录说明，会员有权采纳或拒绝，后续记录用于下一轮调整。
首版采用可解释、可复现的规则，不将当前静态“推荐”标签视为算法已实现。

- 活跃会员：近七日完成过训练的名下会员。
- 训练次数：COMPLETED 训练场次数量，不是 record 动作行数。
- 最近训练时间：最近完成场次的时间。
- 计划采纳情况：待处理、采纳、拒绝分别统计，注明统计周期和口径。
- 未建立训练日程前，不展示无依据的出勤率或计划完成率。

阶段③实际看板尚未启用 workout_session：展示“近7日有训练记录会员”和“每天有记录的名下会员人数”，按 record.train_date 去重；待跟进为启用且近7日无记录的会员。推送待处理数排除过期，反馈按 responded_at 的近30日统计。以上是当前实现口径，不等同于上面的目标场次统计。

阶段④新增已完成场次容量趋势与会员活跃排行，会员总天数/场次/容量均按 workout_session 聚合；旧 record.session_id=NULL 不混入统计，保留用于历史参考。原记录口径跟进列表仍保留并标注。新增 recommendation 表记录原始输入/输出，plan.recommendation_id 从冻结计划传递到采纳后的个人计划，支持算法建议和教练干预对比；无需引入复杂规则框架，纯Java按固定日期可复现。

## 跨端基线

会员端目标为 H5、微信小程序和 Android App。保持 UniApp Vue 页面渲染路线。
编译通过、开发工具启动和真机业务通过必须分别记录，不能互相替代。

- 对齐 @dcloudio 编译依赖版本，补齐 mp-weixin 与 app-plus 目标配置。
- 避免内联 SVG；导航与功能图标使用打包静态资源或经过验证的跨端图标方案。
- 玻璃模糊与光晕属于增强效果；无模糊时仍有深色可读底板和边缘高光。
- H5 专有选择器/弹窗样式使用条件编译，检查小程序组件宿主、样式隔离和安全区。
- 请求地址按环境配置，手机不能以 localhost 访问电脑服务；正式小程序使用已配置的 HTTPS 域名。
- 倒计时后续使用结束时间戳及前台校正，震动按平台传参且保留失败降级。
- AppID、扫码授权、证书或 IDE 手动设置需要用户操作时，立即停止相关步骤并说明操作方法。

## 分阶段验收

1. 基线与多端探路：目标依赖与配置、阻塞问题、微信工具及 HBuilderX/Android 启动登录页和首页。
2. 数据库与鉴权：迁移、角色、绑定、凭证、对象权限、服务端当前计划，原会员流程可用。
3. 人工定制闭环：Web 推送 → UniApp 采纳/拒绝 → Web 状态回看，验证并发和幂等。
4. 个性化与看板：训练场次、规则推荐、推荐说明、真实统计。
5. 完整体验与三端回归：空状态、错误恢复、长表单、三端关键业务与测试证据。
6. 答辩整理：功能定位表、接口文档、ER 图、标注清楚的演示数据及演示流程。

每阶段执行相关测试、更新进度并提交 Git commit。验收包含教练跨会员越权被拒绝、重复采纳防重、会员拒绝不改变当前计划等业务边界。

## 训练历史增量（2026-10-27）

workout_session.plan_snapshot（V4，可空JSON）在开始训练时冻结计划详情，完成训练校验原始动作集合；历史列表只读COMPLETED、容量来自真实record。旧NULL快照明确降级为当前名称，不补造历史处方。会员/教练共用WorkoutHistoryService/WorkoutHistoryMapper，教练仍逐请求验证机构和有效绑定；接口与文件定位见WORKOUT_HISTORY.md。


## 批次③ 动作目录与计划追加

ActionEntity扩展catalog_key/required_equipment/secondary_muscles，目录及中文要领在catalog/actions.json维护，V7冻结初始增量数据。ActionGuideService提供只读详情，图片只在前端static；ActionFilters/ActionImage负责统一筛选和失败降级。CurrentPlanService.addAction按会员→计划锁定、校验expectedPlanId并幂等追加，绝不写训练/推送快照。完整映射与验收见ACTION_LIBRARY.md。

## 批次② 档案选择化

ProfileOptions定义选择目录并通过鉴权接口提供给前端；ProfileService校验及RecommendationEngine分词共用规则。沿用既有字段和教练查询，未知旧资料不静默删除。SelectSheet只负责界面，profile-form.js负责可逆回显/序列化，页面直接管理保存和返回；无数据库迁移或新运行依赖。见PROFILE_GUIDE.md。

## 批次① 真实逐组记录落地

workout_set作为新训练事实，每组记录模式为WEIGHT_REPS、REPS_ONLY或DURATION；旧record只保留既有汇总。workout_session新增record_format区分来源，status仍为IN_PROGRESS/COMPLETED/CANCELLED，COMPLETED再以completion_type FULL/PARTIAL区分全部完成或提前结束，completed_sets/planned_sets提供真实完成比例。

WorkoutSetService负责保存/恢复/结束/放弃和版本控制，WorkoutHistoryService按格式返回旧汇总或setRecords。workout_record是只读兼容视图，仅纳入完成场次的已勾选新组；StatsMapper、CoachMapper、RecommendationMapper读取同源事实，草稿与放弃不产生训练成绩。

接口与手工验收见WORKOUT_SETS.md；旧完成接口保留兼容，不允许覆盖SET草稿。迁移不补造旧记录每组明细，快照与角色/归属/有效教练绑定边界继续有效。


## 身体数据（V8）

独立body_measurement表按(user_id, measured_on)唯一；weight必填，body_fat/waist可空，version用于修改冲突检查。BodyController → BodyService → BodyMapper，会员JWT本人写入，教练同机构有效绑定只读。原user.weight保留为档案数据，测量不参与当前推荐评分。会员采用原生组件趋势，教练ECharts；接口与边界见BODY_DATA.md。


批次⑤（2026-11-01）：原动作记录口径的教练活跃/待跟进查询已替换为已完成场次口径，历史段落仅描述当时实现。CoachMapper负责统一最近完成日/训练天数/每日活跃人数；规则推荐仍可参考旧记录作恢复保护，审计使用统一北京时间基准日。


## 体验日志：动作成绩

PerformanceController → PerformanceService → PerformanceMapper按动作/记录方式/已保存场次查询同一实际代表组及历史最佳；会员本人、教练有效绑定同机构隔离。ActionPerformance返回latest/previous/best/history，无新表。统计trend新增sessions，容量字段仅兼容保留；新主看板展示完成场次。接口及口径见ACTION_PERFORMANCE.md。

