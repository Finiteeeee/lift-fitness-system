# Lift 教练工作台

Vue 3 + Vite + TypeScript + Element Plus + ECharts。与 UniApp 共用 Spring Boot API 和 JWT 身份体系；此目录独立安装和构建，不另建嵌套 Git 仓库。

## 启动

先在根目录启动 MySQL 和后端（已启动8080时不要重复启动）：

```powershell
mvn spring-boot:run
```

另开终端，在项目根目录执行：

```powershell
pnpm --dir coach-web install
pnpm --dir coach-web dev
```

访问 `http://127.0.0.1:5182/#/login`。后台默认通过 Vite `/api` 代理到 `http://127.0.0.1:8080`。如5182占用，请关闭之前的工作台终端，不会自动跳到未知端口。运行环境要求 Node 22.12+ 或受支持的更新版本，建议 Node 24 LTS。

## 第一次使用与账号

系统没有内置管理员/教练密码，已有会员不会自动获得管理权限。

1. 按根目录 [BACKEND.md](../BACKEND.md) 的“首个管理员”章节，在根目录已忽略的 `.env.backend.properties` 填写自己选定的 `LIFT_ADMIN_USERNAME`、至少12字符的 `LIFT_ADMIN_PASSWORD`，重启后端。
2. 初始化成功后删除这两个配置；使用该账号登录后台，会进入“账号与绑定”。
3. 需要的教练/会员先通过会员端登录页创建账号。管理员在后台将教练账号角色改为 COACH（不要把自己的管理员角色降级），并绑定教练与会员。
4. 教练使用自己的账号登录后台，查看“我的会员”、会员详情和训练记录，进入“定制计划”添加动作、调整组次、填写备注并发送。
5. 会员登录 UniApp，从“我的 → 教练消息”进入收件箱；预览后采纳/拒绝。采纳自动更新当前计划；教练在“推送反馈”查看结果。

阶段④：会员先在“我的 → 训练档案”填写目标、等级、器械和训练限制。教练在定制页点击“获取算法建议”，查看逐动作理由并修改组次，再发送。已有编辑内容会先确认替换，空结果/失败不会丢弃内容；特殊训练限制会提示人工评估。开始并完成训练后，会员看板和教练容量趋势/活跃排行才会增加，旧动作记录不会补造为场次。公式与论文说明见 [RECOMMENDATION.md](../RECOMMENDATION.md)。

Web 登录只允许已有 ADMIN/COACH；陌生账号不会因输入错误而自动注册。不要在前端或 Git 中填写管理密码、JWT密钥。

## 页面定位

| 页面文件 | 路由 | 任务 |
| --- | --- | --- |
| Login.vue | /login | 管理账号登录 |
| Dashboard.vue | / | 教练看板与待跟进会员 |
| Members.vue | /members | 名下会员查询 |
| MemberDetail.vue | /member/:memberId | 画像与最近40条动作记录 |
| PushPlan.vue | /push?memberId=... | 为指定会员定制并发送 |
| PushHistory.vue | /history | 采纳/拒绝反馈，每页20条 |
| BindMember.vue | /bind | 管理员授权、启停、绑定/转绑/解绑 |

接口放在 `src/api`，身份在 `src/store/user.ts`，权限路由表在 `src/router.ts`。Controller/Service 对应关系见根目录架构文档。

## 构建与联调

```powershell
pnpm --dir coach-web build
pnpm --dir coach-web preview
```

产物 `coach-web/dist` 不入 Git。生产部署推荐同域反向代理 `/api` 到后端；直接跨域部署可设置构建变量 `VITE_API_BASE_URL`，同时在后端 `CORS_ORIGINS` 白名单填写准确来源。不要把数据库凭证放入 VITE 变量。

开发代理可通过 `LIFT_API_PROXY` 临时指定隔离后端，结束后删除变量并重启 Vite。真实双端验证脚本 `scripts/smoke-push.mjs` 仅连接 `fitness_stage2_test`，要求隔离后端8081、会员H5 5183、后台5182代理8081，以及本机 `MYSQL_PWD`；自动创建并清理临时账号。日常服务必须恢复默认8080，不能误用隔离测试库。

看板活跃度按近7日动作记录中的会员去重；不以动作条数冒充训练场次或时长。收件箱与反馈使用前台30秒轮询，不包含锁屏通知。
