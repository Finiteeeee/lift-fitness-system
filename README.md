# Lift 健身个性化服务管理系统

公开版使用示例微信 AppID。请使用自己的数据库和本地密钥，配置步骤见 [后端说明](BACKEND.md)。

基于 UniApp、Vue 3、Pinia 与 Wot Design Uni。前端页面通过 `src/api` 调用独立运行的后端服务。

阶段②已完成数据库增量迁移、JWT 登录与对象权限，后端启动、首次管理员初始化、接口和备份恢复说明见 [BACKEND.md](BACKEND.md)。后端源码与前端同仓库保存，部署仍相互独立。

阶段③已完成教练 Web 后台、会员画像/训练记录查看、定制计划推送和会员采纳/拒绝闭环。后台运行与账号初始化见 [coach-web/README.md](coach-web/README.md)。

阶段④增加可解释规则推荐、画像编辑、训练场次与双端真实看板。算法公式、统计口径和答辩代码定位见 [RECOMMENDATION.md](RECOMMENDATION.md)。

面试临时公网演示：双击 `START_INTERVIEW.cmd` 启动独立样例数据库、真实后端与HTTPS入口，并生成微信新预览码；双击 `STOP_INTERVIEW.cmd` 停止。账号与地址仅存本机忽略目录，具体操作、手机调试开关及地址有效期见 [INTERVIEW_DEMO.md](INTERVIEW_DEMO.md)。

## 本地运行

在项目根目录打开终端：

```powershell
pnpm install
pnpm dev:h5
```

访问终端输出的 Local 地址；默认端口被占用时以实际输出为准。后端默认地址为 `http://localhost:8080`，由 `src/utils/request.ts` 配置。需要真实登录、计划和记录数据时，请先启动后端。

## 检查与构建

```powershell
pnpm test
pnpm exec playwright install chromium
pnpm test:e2e
pnpm format:check
pnpm build:h5
```

浏览器测试会启动或复用 5180 端口的 H5 服务，在手机、平板和桌面宽度检查完整流程。测试拦截 API 并返回受控响应，不需要实际后端，也不向数据库写入测试账号或训练记录；它验证前端契约与交互，不替代部署后的真实接口联调。

## 前端目录

- `src/pages`：10 个 UniApp 业务页面（包含计划收件箱和训练画像）。
- `src/api`、`src/utils/request.ts`：业务接口与请求封装。
- `src/store`：当前用户与当前训练计划。
- `src/components/ui`、`src/styles`：公共组件与语义主题。
- `src/components/RestTimer.vue`：组间计时器。
- `tests`：基础检查与 Playwright 浏览器回归用例。
- `coach-web/src/pages`：登录、教练看板、会员列表/详情、定制计划、推送反馈、管理员绑定。

组件职责与设计约定见 [DESIGN.md](DESIGN.md)。

## 多端基线

架构指导纲领见 [ARCHITECTURE.md](ARCHITECTURE.md)。

```powershell
pnpm dev:mp-weixin
pnpm build:mp-weixin
pnpm dev:app
pnpm build:app
pnpm test:platform
```

微信开发者工具导入 `dist/dev/mp-weixin`（开发）或 `dist/build/mp-weixin`（构建）。请使用自己的微信 AppID 重新构建。

App 资源在 `dist/dev/app` 或 `dist/build/app`，可以在 HBuilderX 导入后运行到 Android 基座。本机已在红米 K60 Ultra 验收启动与首页/登录页，并修复系统手势栏白边。`build:app` 生成资源，不生成 APK；DCloud AppID 仍为历史占位，正式签名打包前需获取真实应用标识。新鉴权的真机业务回归仍待后续阶段。

微信小程序请在 src/manifest.json 中填入自己的 AppID。

手机上的 `localhost` 指向手机本身。需要接口联调时复制 `.env.example` 为 `.env.local`，配置 `VITE_API_BASE_URL` 为手机可达的后端地址；Android Studio 默认模拟器通常通过 `10.0.2.2` 访问电脑。正式微信小程序须配置合法 HTTPS 域名。

图标为打包内 PNG；修改图标源后可运行 `pnpm icons:generate` 重生成。H5 保留毛玻璃，小程序/App 使用可读的深灰底板降级，并独立处理状态栏与安全区。

