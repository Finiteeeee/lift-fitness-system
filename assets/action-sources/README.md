# 图像来源与授权

运行时图片位于src/static/action-images，随前端包分发，不从Spring Boot或外部图床加载。肌群图及旧版示意按CC BY-SA 3.0分发，新版动作演示按CC BY-SA 4.0分发；这些授权只针对对应图像，不将第三方代码许可混入Lift业务代码。

## 肌群底图

作者：Termininja。来源：[正面](https://commons.wikimedia.org/wiki/File:Muscular_system.svg)、[背面](https://commons.wikimedia.org/wiki/File:Muscular_system-back.svg)。许可：[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)。

本目录body-front.svg/body-back.svg及muscle-*.svg取自wger项目的[肌群资源](https://github.com/wger-project/wger/tree/master/wger/core/static/images/muscles)，其SOURCES明确指向上述Commons作品。肌群叠层由wger项目贡献者提供。

Lift的修改：将底图灰度化，叠加主要肌群，组合正反视图，栅格化为PNG并压缩调色板。六张图表示肌群位置，不是动作姿势或逐动作精确激活实验。手臂包含肱二头肌/肱三头肌，腿包含大腿前后侧/臀部，背包含背阔肌/斜方肌，核心包含腹直肌/腹斜肌。

## 旧版动作示意（保留兼容后端旧字段）

作者：Everkinetic；来源为wger公开图片API中的逐项授权记录。images的代码许可与图片许可不同，这里仅采用明确标注Everkinetic及CC BY-SA 3.0的条目。

逐张原始URL、作者、许可和变更记录见illustrations.json。修改限于铺白背景、缩放和JPEG压缩；不将器械或动作不同的示意图冒充当前动作。此组资源不再作为列表缩略图使用；新版演示加载失败也绝不降级成肌群解剖图。

再生成肌群图：node scripts/render-action-images.mjs（使用现有Playwright）；PNG调色板压缩使用开发环境Pillow。原始SVG仅用于开发，不进入小程序/App运行页面。

## 新版静态动作演示（48张）

来源：[Workout Guide](https://github.com/bryllim/workout-guide/tree/aac599224bb9780305239607ef98540b7e0ce389)，作者Bryl Lim；部分作品改编自Everkinetic，逐张署名见movements.json。反手高位下拉使用[Everkinetic 0095](https://github.com/everkinetic/data/tree/main/src/exercises/0095)的反握版本，未用正握或V把代替。

许可：[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)，见LICENSE-MOVEMENTS.txt；派生PNG沿用同一许可。代码MIT许可不代替图像许可。Lift缩放到256×256、铺炭灰底、压缩调色板；反手下拉原稿另做反色处理。48张纯静态PNG共355388字节，不使用GIF、视频、外部图片请求或运行时SVG。

列表负责识别姿势与器械；详情同时展示静态演示、具体肌肉名和独立解剖区域图。单张静态参考不代表完整运动轨迹，应结合现有步骤和教练指导。两个用途的失败占位互相独立。

生成：在仓库根目录运行python scripts/build-action-demos.py（开发工具需要Pillow和网络）。源文件缓存在忽略的.backups/demo-research/downloads；生成src/data/action-visuals.json、movements.json及本地PNG，不修改动作ID、数据库目录或迁移。
