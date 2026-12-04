# three.js 光影写实 × 中国风视频：作品调研与制作路线

调研时间：2026-12-04。three.js 当前最新版本为 r187（2026-10-30 发布，已核对官方 release）。下文区分「已核验」（我直接拉取仓库或官方接口确认）与「二手来源」（搜索索引、博客、论坛帖，未逐一复核）。

## 一、结论先行

你要的「光影 + 3D 写实 + 中国风 + 视频」，目前最成熟、最可复制的做法是 **Golden Temple 路线**：场景全部用 three.js 代码生成（程序化几何 + 注入 PBR 材质的程序化 GLSL），一盏太阳配高分辨率阴影，每帧累积多个子帧换取抗锯齿、软阴影、运动模糊和无噪点 AO，再用无头 Chrome 逐帧渲染、回读像素直接管道给 ffmpeg 出片。这条路线的成片是 70 秒 1080p60，已公开源码与成片，渲染成本可预期（集成显卡约 3.3 秒/帧）。

需要说明的边界：这条路线里的「写实」是**光栅化 + 累积采样**的写实，不是路径追踪。真正物理正确的全局光照有两条替代路线（导出到 Blender Cycles，或用 WebGPU 路径追踪），代价分别是管线变长和渲染风险变高，后文分别评估。

## 二、值得看的作品

| 作品 | 做法 | 对你的价值 | 核验 |
|---|---|---|---|
| **Golden Temple**（70 秒，1080p60）[仓库](https://github.com/Leonxlnx/golden-temple) · [成片 mp4](https://github.com/Leonxlnx/golden-temple/releases/download/v1.0.0/golden-temple-1080p60.mp4) | 纯代码、无模型/贴图/HDRI；three.js r186；约 3.1 万行 JS、2440 万三角面；10 个镜头 × 7 秒；每帧 8 子帧累积 | **最直接的对标样本**。东亚木构建筑群（朱漆、金箔、瓦垄、斗拱、莲池），镜头语法是「微距开场 → 拉远揭示」 | 已核验：仓库 157 star / 25 fork，MIT；release v1.0.0（2026-10-15）成片 288 MB、424 次下载 |
| **《我们见过吗》**（4 分钟中文短片）[索引页](https://claudevideo.org/videos/glowing-particle-wave-and-empty-hospital-corridor-in-a-short) | three.js/WebGL 逐帧渲染，7 个场景由并行子任务分别编写，配乐与音效由代码合成 | 证明「多镜头中文短片」可以用 three.js 逐帧完成，且能按场景并行开发 | 二手来源，作者未公开仓库 |
| **《风起，城行》**（60 秒，1080p/24fps）[仓库](https://github.com/vvvvvvvvvashhh/howls-moving-castle) | three.js r170 搭实时场景与动画，导出到 Blender 用 Cycles 做材质、灯光与最终画面 | 「three.js 负责调度、Cycles 负责出片」的混合路线代表，写实上限最高 | 已核验仓库存在（2026-11-24 创建）；**未设许可证**，且取材于吉卜力作品，直接复用有版权风险 |
| **《一个月饼的相思》**（121.8 秒，国风纸雕灯箱）[DEMO 文档](https://github.com/xiaonan0527/lemo-opuscar/raw/refs/heads/main/styles/paper-lantern/DEMO.md) | three.js 0.170，SSAA 2×、VSM 软阴影、自写景深 + 泛光；Canvas2D 画纸层；无头 Chrome 抓帧；中文旁白 + 中文字幕 | 国风叙事 + 光影的完整范式（灯亮起、层叠景深、剪影人物、纸本竖排题字、祥云转场）；含中文 TTS、混音、响度归一流程 | 二手来源（上游名为 `lemomo-ai/lemo-opuscar`，未直接核验）；**旁白用了 edge-tts，语音再分发条款不明，作者自己标注不纳入 CC BY 4.0** |
| **Chasing the Moment**（浏览器 webfilm）[Codrops 制作文](https://tympanus.net/codrops?p=123784) | 滚动驱动、实时渲染，五幕；16 ms 帧预算；着色器预编译；靠把灯强度置零而非增删灯来避免材质重编译 | 实时路线的工程经验（尤其「灯数量固定」这条，累积渲染同样适用） | 二手来源 |
| **archlang 一镜到底宣传片**（32 秒，1080p30）[制作文](https://chanmeng.org/blog/archlang-one-take-promo-film) | 单个 three.js 场景、无剪辑；相机、景深、动画全部是时间 t 的纯函数；「浏览器当摄影机、带真实快门」做运动模糊；CC0 乐器采样配乐 | 确定性时间轴与音画对齐的方法论 | 二手来源 |
| **kinograph**（开源库）[仓库](https://github.com/yaseerairfan/kinograph) | 浏览器页面 → 确定性逐帧视频；含角色绑定、配乐合成、旁白、合成 | 可直接当出片底座；作者复盘了「每帧必须独立于前一帧」这个最容易踩的坑 | 已核验：MIT，2026-08-08 创建，star 很少（1） |

写实光影的标杆（不是视频，但技法可借）：

- **3D WebGPU ArchiViz**（2026-01-11 Awwwards 荣誉提名）[作者文](https://andersonmancini.dev/blog/awwwards-webgpu-archiviz-honorable-mention)：three.js + R3F，6 MB 以内做到建筑可视化级光照，用八面体 impostor 撑起大量树木。
- **Belle Oaks**（Awwwards 荣誉提名）[论坛帖](https://discourse.threejs.org/t/belle-oaks-an-8-gb-district-rebuilt-as-a-13-mb-3d-map-with-baked-light/97586)：Blender Cycles 烘焙光照进 glTF，浏览器里零灯光；代价是光不能变、没有动态阴影。
- **Home Assistant 数字孪生** [论坛帖](https://discourse.threejs.org/t/a-live-3d-digital-twin-of-my-house-in-three-js-driven-by-home-assistant-procedural-materials-raymarched-smoke-in-browser-4k-video-export/95836)：虚拟时钟接管时间，每帧用 WebCodecs 编码，浏览器内直接导出 4K60 MP4；GTAO、泛光、SMAA，AgX 色调映射对齐 Blender。
- **GIZA** [介绍](https://daily.dev/posts/giza-instancing-140-000-pyramid-blocks-at-60-fps-using-svelte-5-three-js-and-tsl-vz15d0dz6)：14 万实例、TSL 计算着色器，GTAO、体积光、泛光、AgX、TRAA。

中国风相关案例（多为非写实或交互型，用于参考形制与布局）：

- **故宫程序化漫游** [论坛帖](https://discourse.threejs.org/t/procedurally-generated-forbidden-city-full-first-person-walkthrough-zero-external-3d-models/95838)：three.js r162，332 栋建筑全部代码生成，1:1 米制布局，BatchedMesh 合批，SSAO + 泛光 + FXAA，阴影相机跟随玩家；作者自述是「教学复原，非测绘精度」。
- **天坛祈年殿** [仓库](https://github.com/Bill-666code/temple-of-heaven-deepseek-flash)：TypeScript + three.js 全程序化，三重檐攒尖顶、琉璃瓦、彩画、格扇门窗、汉白玉台基全部 Canvas2D + 数学曲线生成，烘焙环境光照，支持爆炸视图。
- **threejs-architecture-effects** [介绍](https://blog.gitcode.com/8e2f25b09e7480bd4bce48ae78a8015f.html)：面向 AI Agent 的古建生成技能，约 1.3 万构件合并成约 12 个绘制批次，GPU 顶点动画、阴影缓存 + 30 Hz 限流、按需渲染；MIT。示例钟楼是参考而非复原。
- **故宫体素** [仓库](https://github.com/129kkkl/gugong-voxel)：约 28.6 万体素，庑殿/歇山/攒尖屋顶含瓦垄、垂脊、鸱吻、翘角；体素风不写实，但中轴线布局可直接参考。
- **山水墨龙** [仓库](https://github.com/threerocks/ink-dragon)、**清明上河图 3D 长卷** [仓库](https://github.com/Dolio1000/Along-the-River-During-the-Qingming-Festival)、**国风 Three.js 渲染技能** [SKILL.md](https://github.com/sanhuang520-ship-it/awesome-chinese-ai-tools/blob/main/skills/guofeng-threejs/SKILL.md)：水墨/青绿/敦煌/剪纸等非真实感渲染，与「写实」是两条路，可作风格对照。

## 三、写实光影的技术清单

按对成片观感的贡献排序，前四项是「像不像真的」的来源，后几项是「像不像电影」的来源。

1. **物理天空与空气透视**。Golden Temple 用单次散射的 Rayleigh / Mie / 臭氧模型加云层和 HDR 日轮；雾写成「空气透视 + 高度雾」并注入每个材质着色器，连水面倒影也带同样的霾。这是把「远景发灰发蓝」做对的关键。
2. **单盏太阳 + 高分辨率阴影 + 抖动软阴影**。8192² 阴影贴图，阴影视锥按每个镜头的主体收紧；子帧之间抖动太阳位置，累积后得到随距离变软的半影。
3. **环境光从场景捕获**。先采天空、再采建成后的场景做 IBL，殿内和深檐下再叠加「AO 体积盒」压暗天光——这是光栅化下模拟间接光最省事也最有效的办法。
4. **子帧累积**。每帧平均 8 个子帧（HDR + 4×MSAA + SSAO），同时抖动相机、太阳与快门时间，一次换来抗锯齿、运动模糊、软阴影和无噪点 AO；成帧后再做景深、泛光、ACES 与 AgX 混合色调映射、调色、暗角、颗粒。
5. **体积光**。对太阳阴影贴图做光线步进；殿内光柱用室内模块的阴影切片。
6. **材质**。Golden Temple 用 `patch()` 把颜色、粗糙度、法线、自发光、风动等 GLSL 钩子注入 three.js 的标准/物理材质，程序化库包含朱漆、金箔、青铜、瓦、灰泥、带苔花岗岩、木。这是「无贴图也写实」的核心手法。
7. **确定性**。所有随机数来自带种子的生成器，任何一帧可独立重渲。

three.js r187 已内置的能力（WebGPU / TSL 侧）：SSGINode、GTAONode、TRAANode、LightProbeGrid（光照探针网格）、VXGI、LightMapper（漫反射烘焙器）、ClusteredLighting；PMREMGenerator 改用立方体渲染目标。若走 WebGPU 渲染器，全局光照不必完全自研。第三方 `realism-effects`（SSGI / TRAA / 运动模糊）仓库更新较早，与 r187 的兼容性**未核验**；N8AO 本轮未核验。

**路径追踪选项**：`three-gpu-pathtracer` 的 WebGPU 版本已合并，npm 0.0.28，要求 three ≥ 0.185、three-mesh-bvh ≥ 0.9.15，只支持 MeshStandardMaterial / MeshPhysicalMaterial，聚光/平行/点光源仅在开启 MIS 时可用。第三方实测（RTX 5070 Ti，640×480，256 采样）约 3.4 秒一帧；按像素数粗略外推，1080p 256 采样约 20 多秒一帧——**这是我的外推，不是实测**，且未在 macOS 无头 Chrome 上验证过 WebGPU 可用性。

## 四、出片管线（确定性逐帧）

成熟做法一致：**页面暴露 `render(t)`，时间只由 t 决定 → 无头 Chrome 逐帧渲染 → 回读像素 → 原始 RGBA 管道进 ffmpeg（libx264，CRF 14，preset slow，BT.709）**，GPU 与编码器之间不落盘。

- Golden Temple 的实测成本：建场景 + 编译着色器约 2 分钟（热缓存）/ 8 分钟（首次）；1080p、8 子帧约 3.3 秒/帧；全片 4200 帧约 4 小时。它每帧后空转 60 ms、每 250 帧休息 15 秒，避免集成显卡长时间满载。
- 纸雕灯箱的实测成本：M 系列 Mac、6 个 worker，3653 帧约 90 秒；并强调无头 Chrome 必须带 GPU 参数（`--use-angle=gl --enable-gpu --ignore-gpu-blocklist`），软件渲染慢约 6 倍。
- 质检工具值得照搬：`camcheck`（相机速度/转向/加速度突变）、`lumaflicker`（逐区域亮度闪烁）、`mcflicker`（运动补偿后的闪烁）、`splice`（把重渲的帧段无损接回成片）。
- 「每帧独立」是硬约束：kinograph 作者的复盘是，粒子速度若从共享生成器惰性抽取，倒序或乱序渲染时就会露馅；three.js 也只在 `render` 时更新世界矩阵，跨帧读上一帧位置会出错。

**本机现状**（已检查）：Node v24.20.0、ffmpeg 8.0.1、Google Chrome 已装；未全局安装 three / Remotion / HyperFrames，需在项目内安装。Remotion（`@remotion/three`）适合「时间线 + 字幕 + 音频」一体的编排；纯 three.js 自写 `render(t)` + 抓帧则最轻、最可控。

## 五、中国风怎么落到写实

**光影母题**（挑一到两个做透，比堆元素有效）：暮色金光（低角度太阳 + 体积光 + 长影）、晨雾（高度雾 + 空气透视）、雪夜灯笼（冷暖对比 + 点光源 + 泛光）、月色（水面倒影 + 冷色补光）。

**镜头语法**：沿用 Golden Temple 的「微距开场 → 拉远揭示」，物件换成瓦当、斗拱、门钉、宫灯、匾额、脊兽；中轴对称构图天然出气势。

**写实度来自细节清单**：瓦垄/瓦当/滴水、飞檐翘角与脊兽、斗拱层、彩画、格扇门窗棂条、汉白玉须弥座与栏杆、丹陛石、铜缸与宫灯、匾额楹联。文字类（匾额、楹联、题款）建议用 Canvas 贴图或后期叠加本地绘制，不要交给生成式模型渲染。

**素材与授权**：

- Poly Haven（HDRI、PBR 贴图、模型）与 ambientCG 全部 CC0，可商用、无需署名；Poly Haven 有免密钥公开 API。纸雕灯箱 demo 的木框与茶具就取自 Poly Haven。
- 配乐：Kevin MacLeod 的曲目为 CC BY 4.0，**必须署名**；纸雕灯箱 demo 用的是古筝曲《Ripples》接笛子曲《Nu Flute》。
- 语音：edge-tts 的再分发条款不明，纸雕灯箱作者已把语音轨排除在许可之外；如需旁白，选自有权利的语音方案。
- 故宫「数字文物库」、敦煌「数字敦煌」等官方平台可在线浏览，但二次使用授权需逐项查其条款，**本轮未核验**，不要默认可用。
- 参照物：腾讯「云游长城」「数字藏经洞」是游戏引擎做的影视级超写实中国风，可作为目标观感参照（不是 three.js）。

## 六、风险与未验证项

- 本机 GPU 在无头 Chrome 下的实际渲染耗时未实测；上面的秒数来自他人机器。
- r187 的 SSGI / LightProbeGrid / VXGI 等节点在离线逐帧渲染下的稳定性未验证。
- 路径追踪在 macOS 无头 Chrome 的 WebGPU 可用性、耗时、动画时间稳定性（噪点闪烁）均未验证；其 README 建议在 WebGPU 路径稳定前锁定 BVH 版本。
- `realism-effects`、N8AO 与新版 three 的兼容性未核验。
- 《风起，城行》无许可证且取材于吉卜力作品；Golden Temple、故宫、天坛等程序化项目均为「参考/教学复原」而非测绘复原，公开传播时不要宣称文物级精度。

## 七、推荐方案

**首选：Golden Temple 式纯 three.js 路线。** 理由：与你的四个要求同时对标，成片与源码都已公开，渲染成本可估算，资产授权最干净（可做到零外部素材）。

建议分三步走：先做 20–30 秒、3–4 个镜头的样片验证光影与出片管线；再扩到 60–70 秒、8–10 个镜头；最后做配乐、字幕与响度。

按 Golden Temple 的 3.3 秒/帧粗算：30 秒 1080p30（900 帧）约 50 分钟，70 秒 1080p60（4200 帧）约 4 小时；本机实际会更快或更慢取决于 GPU，需先跑单帧基准。

**备选**：若追求极致写实，可先用 three.js 搭景与编排，再导出到 Blender Cycles 出片；若要纯 three.js 内的物理正确光照，可评估 WebGPU 路径追踪，但建议先做单帧基准再决定是否用于动画。

## 八、已定方向（2026-12-04）

- 题材：园林水榭（亭台、曲桥、太湖石、竹影、月洞门）。
- 路线：纯 three.js 累积渲染（Golden Temple 式）。
- 规格：先做 30 秒、1080p30、3–4 个镜头的样片。
- 声音与字幕：配乐 + 中英双语字幕，无旁白。

## 九、附：akella codevember-2026 第 24 天「Nest」学习笔记

**出处与许可**：`akella/codevember-2026`（Yuri Artiukh）仓库的 `24-nest` 目录；线上页面 [24/](https://akella.github.io/codevember-2026/24/)，说明页 [notes.html](https://akella.github.io/codevember-2026/24/notes.html)。仓库 52 star、TypeScript、2026-11-03 创建，**未设许可证**——只可学思路，不可复制代码。

**它是什么**：three.js r187 + WebGPU + TSL 的实时场景「Under the beeches」：程序化生长的山毛榉林、晨雾里的光柱、一只逐帧摆姿态的猛禽；竖屏 1080×1920，18 秒精确循环，M1 Max 上约 6.6 毫秒一帧。同目录另有五个变体页面（巢、冻结轨迹、空间口袋、月亮、萤火虫），其中萤火虫用 ReSTIR 做上千个真实光源。

**出片管线（最直接可照搬的部分）**：`tools/film.mjs` 用 playwright-core 启动无头 Chromium（参数 `--enable-unsafe-webgpu --use-angle=metal`），打开页面后等 `window.__nest.frame > 2`，然后把页面自己的循环关掉（`state.play = false`、`requestAnimationFrame` 置空），逐帧执行：设 `state.time = t` → 调 `render()` 三次 → `await device.queue.onSubmittedWorkDone()` → `canvas.screenshot()` 存 PNG。画布按 2 倍像素比绘制，最后由 ffmpeg 用 lanczos 缩回目标尺寸（用超采样代替抗锯齿），编码参数为 libx264 high / yuv420p / CRF 16 / preset slow / faststart。脚本还保留首帧、末帧和第二帧，专门用来检查循环接缝。命令形如 `node tools/film.mjs output/canopy_x.mp4 1024x1024 30 1`。

**ssam 是什么**：npm 上的 `ssam`（作者 cdaein，MIT，定位「Creative coding sketch helper」，灵感来自 canvas-sketch）。用 `npm create ssam@latest` 脚手架；写法是 `ssam(sketch, settings)`，逻辑写在 `wrap.render` / `wrap.resize` / `wrap.unload` 里，`SketchSettings` 里设 `mode`（2d / webgpu）、`dimensions`、`duration`、`playFps`、`exportFps`、`framesFormat`（gif、PNG 序列、mp4、webm）；运行时有 `playhead`（0..1 循环）、`time`、`frame` 等属性。配套 Vite 插件：`vite-plugin-ssam-export`（图片导出）、`vite-plugin-ssam-ffmpeg`（客户端逐帧发图、服务端 ffmpeg 用 image2pipe 编码，带反压）、`vite-plugin-ssam-timelapse`（每次保存代码自动导出画布）、`vite-plugin-ssam-git`（通过 dev server 提交）。两点提醒：ssam 0.22.0 在 npm 上最后更新于 2025-11-04，README 自述「早期开发阶段，可能有意料之外的 bug」；而且 akella 并没有用 ssam 的导出功能出成片，而是自己写 Playwright 抓帧——说明成片级质量他更信任自控管线。

**光影技法**：

- 深不透明度贴图：从太阳视角记录每条光线先遇到哪片叶、之后又穿过多少片叶（8 层），树皮单独一张；每个表面查图得到「阳光还剩多少」，叶下光变绿变暗。
- 体积光：半分辨率、32 步步进；空气里的太阳分布先烘焙成太阳坐标系下 512×512×48 的小体积（每格取 16 次查图的均值），每步只读一次，比每步散读 4096² 贴图省 4.7 毫秒，与 256 步参考图相差不到一个灰阶。
- 近处空气保持清澈：离眼 5–8 米内不参与散射，让近处主体清晰深暗，衬在最亮的空气前。
- 环境光取自 Cycles 全景的球谐（9 项），再加 GTAO；最终半分辨率镜头（景深）、泛光、AgX 加对比度，再套 Blender 的调色脚本。
- 与 Cycles 的光照通道逐区对比来校准（`?only=lit|amb|sun|...`）。

**程序化资产、循环与质检**：

- 树按植物学规则生长（管道模型定粗细、枝内段裸、树冠互相避让留出光缝）；叶簇和树皮贴图也在页面里画，并匹配被替换素材的颜色与亮度均值。
- 鸟约 190 根羽毛逐帧摆姿态；轮廓编辑器在真实照片上画三条曲线，羽毛长度由轮廓反推。
- 18 米林带重复、眼睛每秒走 1 米，所有运动在 18 秒内转整数圈，所以首尾帧无缝。
- 218 份拷贝共享顶点；每棵树切 8 块按球剔除；15–25 米渐变为 40% 叶片的轻量副本；由近及远绘制。
- 质检四项：循环接缝、无 popping、剔除等价性、主体净空。

**对照我们的园林水榭样片**：

- 可直接迁移：确定性时间 + 页面暴露渲染接口 + Playwright 抓帧 + 2 倍超采样 + ffmpeg；深不透明度贴图 + 体积光步进（正好对应竹影与晨雾光柱）；空气透视注入所有材质（连水面倒影也带同样的霾）；程序化几何与程序化贴图；接缝与剔除的自动检查。
- 路线差异：Nest 走 WebGPU + TSL，靠 2 倍超采样抗锯齿，不做子帧累积；Golden Temple 走 WebGL + GLSL 注入，靠 8 子帧累积换软阴影、运动模糊和无噪点 AO。Nest 每帧约 7 毫秒，Golden Temple 约 3.3 秒，相差近三个数量级。
- 取舍：Nest 的实时速度让预览与迭代快得多，也不需要 8192² 阴影贴图；Golden Temple 的累积能拿到真实的软半影与运动模糊，但每帧贵。
- 园林对应物：竹林与树冠 → 深不透明度贴图；晨雾光柱 → 体积光步进；水面 → 带空气透视的反射；太湖石、月洞门、漏窗 → 程序化几何加投影；亭台曲桥 → 程序化建筑构件。
- 未验证：ssam 与 three r187 在本机的配合、WebGPU 在本机无头 Chrome 的可用性（akella 用 `--enable-unsafe-webgpu --use-angle=metal` 跑通，说明 macOS 可行）、本机 GPU 的实际耗时。

**许可提醒**：该仓库无许可证；ssam 及其插件为 MIT；文中提到的 Botaniq 素材仅在作者本地使用，未随仓库分发。

## 十、第二轮学习：光影模块源码、园林相关天、覆盖范围

### 覆盖范围（如实）

| 状态 | 内容 |
|---|---|
| 全文读完 | `24-nest/notes.html`、`24-nest/README.md`、`tools/film.mjs`、`vite.config.ts`、两个 `package.json`、仓库根 README、`src/shafts.ts`、`src/airlight.ts`、`12-feather/src/water.ts`、`19-erosion/README.md`、`05-moss/README.md` |
| 读到关键段 | `src/sun.ts`（前 130 行：太阳视图与实体深度图）、`src/index.ts`（渲染循环与 ssam 挂载）、`10-caustic/README.md`（前 45 行）、`17-kelp/README.md`（前 40 行） |
| 只列目录、未读源码 | `24-nest/src` 其余模块（forest / beechgen / raptor / foliage / stage / look / droop / breeze / motes 等）、`tools` 其余脚本、`research.md`、`blender/` |
| 未学 | 其余 17 天（01–04、06–09、11、13–14、16、18、20–23） |

结论：管线、光影、程序化资产、质检这套方法已经学到可用；森林生成、鸟的羽毛、其余天只到文档级。制作中若需要具体写法（如叶片贴图的绘制、实例剔除），再定点读对应源文件。

### 体积光的实现细节（`src/shafts.ts`）

- 每像素从眼睛向场景深度步进 32 步，步长 = (终点 − 起点)/32，起点终点都收紧：起点是「近处清澈区」基本结束处，终点是场景深度与「雾顶」二者取小，步数只花在有雾的区间。
- 每步：密度 = 地面密度 × 随高度变薄 × 雾顶截止 × 团雾噪声 × 近处淡入；透过率 `Tr *= exp(-s·dt)`；累加 `(太阳光 × 该处太阳可见度 + 天光) × Tr × (1 − exp(-s·dt))`。
- 太阳光用两个 Henyey-Greenstein 相函数混合（强前向 g=0.72 与宽瓣 g=0.15，权重 0.75），再乘一个「观感色」（作者明说青色光柱是观感不是物理）。
- 抖动用交错梯度噪声，每帧按黄金比例步进旋转，半分辨率计算；回到全分辨率时按深度相似度加权（`exp(-|Δdepth| / (depth·0.04 + 0.05))`），树干边缘不会沾到旁边的光。
- 合成：`hdr × exp(-密度 × max(距离 − 清澈区一半, 0)) + 空气光`。

### 空气里的太阳（`src/airlight.ts`）

把「太阳在某处还剩多少」烘焙成太阳坐标系下的 3D 纹理（512×512×48，线性过滤），每格取 4×4 次查图的均值；步进时每步只做一次过滤采样。原文说明：直接查 4096² 的贴图是散读、且细节细到空气显示不出来（半分辨率的一个像素约 15 厘米宽）。

### 太阳图（`src/sun.ts`）

- 实体（树皮、巢）用普通深度图；查询时用 4×4 帐篷滤波得到约 3 纹素的软阴影，或单纹素查询（给空气步进用）。
- 叶片用深不透明度图：先记每条太阳光线遇到的第一片叶，再把每片叶按「距第一片多深」累加进 8 层（越深越厚）；某处得到的光是 `exp(-takes × 前方叶片数)` 并带色，所以穿过两片叶的光比穿过一片更绿更暗。一片叶对红绿蓝的「截留」系数是 (1.8, 1.1, 3.0)。

### 园林要素相关的天

- **19-erosion（岩石与侵蚀）**：岩石沿平直节理裂开（Plato's cube）；体素网格每帧用 marching cubes 重新网格化；画面同样是「表面 → 半分辨率空气 → 按距离叠加」三遍。**注意**：地形侵蚀滤波器是 MPL-2.0，若公开必须保留该许可。
- **05-moss（石上苔）**：石头是距离函数；由距离场算出「潮湿度」（缝隙、台阶、背阴处湿，向阳面干），苔藓在贴表薄层里做反应扩散；芽和叶是真几何。**没有阴影贴图**：规划时沿太阳方向在距离网格里步进一次。
- **10-caustic（焦散）**：把焦散当作「上方一张起伏水面的光点网格」，亮度按 `1/det(1 + 深度 × 曲率)` 精确计算，折叠处按一个网格内的变化量加宽；焦散网在洼处收紧、在隆起处松开。可用于池底与石上的水光。
- **17-kelp（植物）**：植物是（年龄、序号、循环位置）三个量的函数，不模拟、不存状态，循环精确闭合；叶片转向把亮面朝向太阳。深不透明度太阳图最初就来自这一天。
- **12-feather（水面）**：平面反射就是把场景从「相机在水里的镜像位置」再画一遍；反射按条带错位，远处是镜面、近处破碎；再叠上按距离分级的明暗短划和太阳下方的光带。

### 这个仓库的共同做法（可直接沿用）

1. 一切都是时间的函数，不做有状态的模拟，所以循环精确闭合、任意帧可独立重渲。
2. 画面三遍：表面 → 半分辨率空气 → 按深度叠加。
3. 太阳图从太阳视角画一次，表面和空气共用。
4. 工具齐全：`shot`（静帧）、`film`（逐帧成片，可设 SPP）、`prof/cost`（分遍计时）、`seam`（接缝检查）、`flicker`（噪声检查）。
5. 无头 Chromium 用真实 WebGPU（`--enable-unsafe-webgpu --use-angle=metal`），2 倍像素比超采样。
6. 用 ssam 脚手架和 Vite 插件起步，但成片由自己的 Playwright 脚本抓帧。
7. 先测量真实素材再程序化生成，并用 Cycles 的光照通道反过来校准。

## 十一、GitHub 上其他优秀 three.js 作品：方案与细节（2026-12-04）

### 覆盖范围（如实）

| 仓库 | 星数 | 读了什么 | 许可 |
|---|---|---|---|
| [directed-games/directed-lighting](https://github.com/directed-games/directed-lighting) | 12 | README 全文；`src/volumetrics.js` 第 142–352 行（光柱、屏幕空间光柱、体积雾、半分辨率体积通道） | MIT |
| [Leonxlnx/sakura-realm](https://github.com/Leonxlnx/sakura-realm) | 29 | README 全文；`tree/blossoms.js` 头部与第 176–235、340–419 行；`tree/branches.js` 头部；`weather/atmosfx.js` 第 2075–2224 行；`post/pipeline.js` 头部 | MIT |
| [shifatmasud/desert-oasis-threejs](https://github.com/shifatmasud/desert-oasis-threejs) | 1 | README 全文；`src/app.js` 的光柱段 | 未核验 |
| [FarazzShaikh/three-volumetric-clouds](https://github.com/FarazzShaikh/three-volumetric-clouds) | 124 | 仅 README（作者自述非生产级） | 未核验 |
| [dgreenheck/ez-tree](https://github.com/dgreenheck/ez-tree) | 1811 | README 全文；`src/lib/tree.js` 的风动段 | 未核验 |
| [koerye/foliage-mass-prototype](https://github.com/koerye/foliage-mass-prototype) | 102 | README 前 70 行 | 未核验 |
| [jbouny/ocean](https://github.com/jbouny/ocean) | 807 | `water-material.js` 第 53–140 行（片元着色器全文） | 未核验 |
| [souranyp-stack/koi-pond-garden](https://github.com/souranyp-stack/koi-pond-garden) | 55 | README 全文；对 `koi-pond.html` 检索焦散、Beer-Lambert、折射、涟漪模拟 | MIT |
| [maxliebscher/threejs-procedural-rocks-cliffs](https://github.com/maxliebscher/threejs-procedural-rocks-cliffs) | 18 | README 第 1–110 行（管线、形态语法、水密提取、拓扑审计） | 未核验 |
| [wrong-nebula/loverocks](https://github.com/wrong-nebula/loverocks) | 42 | README 第 1–95 行（节理裂隙网、风化、苔藓生境、LOD 与视觉测试） | 未核验 |
| [MengTo/seijaku](https://github.com/MengTo/seijaku) | 51 | README 全文 | 无再利用许可 |
| [hafewa/chinese-ancient-architecture-sandbox](https://github.com/hafewa/chinese-ancient-architecture-sandbox) | 3 | README 全文 | MIT |

### 1. 光柱：两条现成路线

**屏幕空间放射光柱（最适合我们，WebGL 即可）**。`directed-lighting` 的 `createScreenSpaceGodrays`：把太阳方向投影到屏幕得到 `sunUV`；每个像素沿「像素 → 太阳」方向走 N 步（默认 20），步长 `(screenUV - sunUV) / N × 0.85`；每步采样深度，`open = step(0.9995, depth)`（只有天空算没被挡）；累加 `open × illum × weight / N`，`illum` 每步乘 0.94 衰减；最后乘径向渐隐 `1 - smoothstep(0, 1.15, 到太阳的距离)`，再乘「相机朝向太阳」的渐显 `smoothstep(facing, 0.05, 0.55)`。

`desert-oasis` 的版本在同一个后期通道里：每步同时取场景颜色和深度，`skyPass = isSky × smoothstep(0.28, 0.65, luma) × smoothstep(0.32, 0.62, uv.y)`，只让画面上部明亮的天空贡献；累加后乘 `smoothstep(1.25, 0, sunDist)`，再乘一个角向调制 `0.75 + 0.25 × sin(14θ + 1.2) × cos(7θ - 0.5)` 造出「一束一束」的条纹，最后染暖色 `(1.0, 0.78, 0.46)`。

**真阴影贴图步进（r187 官方节点，仅 WebGPU/TSL）**。`createGodraysEffect` 直接包 three r187 的 `GodraysNode`（`three/addons/tsl/display/GodraysNode.js`），参数 `raymarchSteps 48、density 0.55、maxDensity 0.45、distanceAttenuation 2.0、resolutionScale 0.5`，再接 `depthAwareBlur`（横竖各一遍 5 抽头双边滤波）和 `depthAwareBlend`（`edgeRadius 2、edgeStrength 2`）。它要求非级联的投影光源。强度作用在混合权重上而不是颜色上，强度为 0 时画面保持不变而不是变黑。

我们的管线是 WebGL2 + GLSL，用第一条：公式和参数都够了，深度纹理我们已经有了。

### 2. 太阳出画与异常值：值得照抄的细节

`sakura-realm` 的 `atmosfx.js`：

- 太阳出画时**渐隐而不是硬切**：`onScreen = 1 - smoothstep(0.55, 1.45, max(|ndcX|, |ndcY|))`；「硬开关是屏幕空间光柱最典型的破绽」。
- 太阳在相机背后时，投影会被镜像回画面，要先撤销镜像再扔到画外，否则光柱会从错误的位置放射。
- 太阳屏幕坐标发布给后期时夹到 `[-1, 2]` 的带内，让光柱能从画外扫进来。
- **NaN 防火墙**：`clamp01` 不吸收 NaN（两个比较对 NaN 都为假），一个 NaN 帧会锁进发布值，导致太阳圆盘永久不画；发布前用 `finite()` 清洗。
- 树冠遮挡用「射线对树冠包围球」求交，便宜，而且太阳滑到枝后时光柱会闪动——「这是效果魅力的大部分」。
- 「没有空气里的东西就没有光柱」：光柱强度跟随雾量。

### 3. 花树：按受光量布置花朵

`sakura-realm` 的 `blossoms.js` 讲清了为什么「在树冠表面放花」是错的：光进入树冠后随穿过的叶层深度**指数衰减**，所以开花量是位置的平滑函数，外层两米最强，进 1.6 米减半，进 4 米剩八分之一——是几米厚的花云包着光秃的内膛，不是空心球壳。公式：

```
lit = max(0.42, 0.64 × exp(-dUp / 5.40) + 0.36 × exp(-dSide / 4.10))
```

`dUp` 是该点到树冠上表面的垂直距离，`dSide` 是水平穿出侧面的距离；两条路都要，天上那条权重大。另有几层细节：

- 花只长在真实的细枝上（遍历枝条点位，不在体积里撒点），每朵花继承所在细枝的摆动权重，花和枝用同一套着色器位移，风再大也不会分开。
- 每点开花率再乘：外缘渐隐 `1 - smoothstep(1.02, 1.30, rad)`、局部遮蔽 `smoothstep(0.46, 0.92, ao)`、细枝 `smoothstep(0.026, 0.005, r)`、梢部 `smoothstep(0.06, 0.80, tipness)`。
- **烘焙冠层遮蔽**：同一套深度量，但消光长度更长（4.6 / 3.4 米），因为到达内部花朵的是前面花瓣前向散射的漫射天光；边缘保持满亮度，只让内部变暗，否则就成了一次全局曝光变化。
- **透射光 = 太阳光束 + 天光**，且太阳越低天光占比越大；只用光束的话，傍晚花只能变橙（光束已衰减到 `(1.0, 0.17, 0.065)`）。
- 规模感：14.5 万个点位只放 12.2 万朵花，不到四分之一的点位有花，小数部分靠每点掷硬币。

### 4. 树骨架与风

`sakura-realm` 的 `branches.js` 用**生物力学生长**而不是 L 系统：

- 半径按管道模型的面积法则；枝长由半径经一条异速生长律 `L = k·r^p` 得到，所以 25 厘米的枝长 6 米、4 毫米的细枝长 22 厘米，没有任何「每层一个常数」。
- 重力下垂按真实梁曲率 `κ = M/(E·I)` 积分，`I ∝ r⁴`，远端载荷由剩余木质和花的质量估算：粗枝根部几乎不弯，梢部猛甩。
- 向光性只在枝条变细后才起作用，于是出现樱桃的招牌轮廓：长重的主枝先下扫，最后 30 厘米上挑。
- 树冠是一个显式的**光包络**（宽扁穹顶，最宽处在偏低位置）；每根枝条由一条从它导出的向性驱动：包络内朝表面长，包络外往回弯，一个符号变化同时完成两件事。

`ez-tree` 的可借之处在细节层：

- **同一骨架生成多级 LOD**：环向抽稀 `sectionStride`、径向分段 `segmentFactor`、叶片抽稀 `leafStride` 并放大 `leafScale` 保住冠层覆盖、远处叶片退成单片 `billboard: 'single'`；切换时轮廓不变。
- **风**：叶片的摆幅正比于 `uv.y`（沿叶片的距离），方向是风强向量，相位取位置的 3D simplex 噪声（相邻叶片协同），波形是三个谐波 `0.5·sin(t·f + φ) + 0.3·sin(2t·f + 1.3φ) + 0.2·sin(5t·f + 1.5φ)`。

`foliage-mass-prototype`（植被与岩石工作台）里和我们直接对应的预设：束腰双唇竹节与 V 折掌状叶扇的竹丛、挺水与浮叶荷花、垂柳轻丝、樱花盆景；树冠有「底冠露枝负空间」和「云片压平」两个参数；石头走的是「三层地质切面多面体裁切 + 面加权法线」。

### 5. 水面

`jbouny/ocean` 的片元着色器：

- 法线贴图采四层，尺度 103、107、8907、1091，各自以不同方向和速度滚动。
- 反射采样坐标的扰动量 `distordCoord.xy × distortionScale × sqrt(distance) × 0.07`，随距离的平方根增长。
- 反射率 `0.3 + 0.7 × pow(1 - θ, 3)`（θ 是视线与法线夹角），基础反射率 0.3、指数 3。
- 高光 `pow(max(dot(eye, reflect(-sun, n)), 0), 100) × sunColor × 2`，并且**乘在反射采样上**，所以高光会被反射内容调制。
- 视线在水面以下时法线取反。

`koi-pond-garden`（单文件 560 KB）把池水做成了完整的物理水体：256×256 半浮点的**二维波动方程**涟漪模拟（高度在 R、速度在 G，乒乓更新；模拟域是正方形以保持涟漪为圆，池岸用 SDF 掩码让波反射）；Gerstner 波叠加；真实的反射与折射两遍；**Beer-Lambert 吸收**（红光先被吸收，浅处清青、深处蓝绿）；焦散是**Voronoi 单元边缘网络**柔化后两层相乘，并沿折射后的太阳光线投影到池底；岸线泡沫；GGX 太阳闪光；水体清晰度是 0.3（浑）到 2（清）的旋钮，反比缩放吸收与散射。

### 6. 山石

`threejs-procedural-rocks-cliffs`：

- **为什么用隐式场**：独立岩石网格会内部相交，显式轮廓放样在多块石体融合时会出现接缝、自交和「切块」轮廓；所以把主体表示成一个连续标量场，从并集里提取一张曲面。
- **形态语法而不是通用位移**：花岗岩用宽叶瓣、克制的节理、圆化风化；砂岩用持续层理、台阶和受控掏蚀；石灰岩用块状结构、溶蚀孔穴和**连续的裂隙距离**（不用不连续的 Voronoi 单元 ID）。宏观轮廓、顶部、墙面、侵蚀、粗糙度和法线响应都从相关的原因在不同尺度导出，所以材质不会和几何脱节。
- **水密提取**：一致的立方体到四面体剖分；交点按格边缓存；外层格壳强制在场的外部以保证曲面闭合；面朝向由局部场梯度决定；简化前先做细长三角形塌陷和保体积平滑。
- **拓扑审计**：边界边 = 0、退化三角形 = 0、绕序冲突 = 0、有符号体积非平凡且朝向一致。

`loverocks` 的细节处理：

- **节理裂隙网**：两到三族大致平行的裂隙加一组带种子的斜交裂隙；每条裂隙是有限的椭圆片，中间开口最大、到尖端闭合，壁面粗糙微弯，年轻裂隙止于老裂隙；张开裂隙直接切进网格并被风化扩口；闭合裂隙和微裂隙把一个**符号迹线距离**传给着色器，在任何网格精度下都画出清晰的发丝线。
- 沿每条裂缝都有风化：浅圆槽、缺口唇、淡铁色 rind、陡面下方的深色渗流条、潮湿裂缝带长苔。
- 网格每顶点带一个平滑的地质坐标（砂岩的层理坐标、板岩的劈理坐标），`geology-detail.glsl` 按它逐像素解析细结构，所以纹层、晶体、云母片在任何网格精度下都锐利。
- **苔藓是长出来的**：每顶点算生境分（蓄水的顶面、台阶、潮湿的底部、背阳面、遮蔽的缝隙、湿润的岩面；新鲜断口和悬挑面保持裸露），孢子落在与分辨率无关的格点上，菌落按生境加权距离扩散，垫状苔有真实体积。

### 7. 镜头与工程

- `seijaku`（京都宅邸）：滚动即走完全程，**全程无切**；启动时分批构建并让出主线程，纹理分阶段上传，开场视图前预热着色器与几何管线；离屏章节保留上一帧；`?perf` 把有界的性能诊断写进 `data-performance-audit` 属性；用零依赖脚本检查打包资产路径。
- `sakura-realm` 的工程约束：每个子系统一个类，统一生命周期；`state.js` 是唯一可变状态源，每个字段只有一个属主（`@owner`）；`CONTRACTS.md` 写清模块所有权、跨模块接口、着色器约定和每系统的帧预算；`check-integration.mjs` 静态检查导出不匹配、所有权违规、热路径分配和语法错误。
- `sakura-realm` 的后期：色调映射只在渲染到默认帧缓冲时由 three 生效，合成器下场景是线性辐亮度，所以色调映射由最后一个通道拥有，在泛光和光柱都加完之后做一次。
- `chinese-ancient-architecture-sandbox`（宋韵林泉，MIT）的「姑苏名园」画卷就是我们的题材：荷塘、水榭轩馆、白墙黛瓦、月亮门、曲桥；路径遇墙自动凿出拱券门和月亮门；小品清单里有汉白玉雕花望柱栏杆、太湖石假山、垂柳、古松、桃花、芭蕉、修竹；五种时相里「晨晓薄雾」和「华灯夜市」（红灯笼点亮）最值得参考。

### 8. 对我们样片的改进清单（按性价比排序）

1. **屏幕空间放射光柱**：在最终通道里加一遍（深度我们已有），太阳出画渐隐，加角向调制。直接补「光柱偏弱」。
2. **花树按受光量布置** + 烘焙冠层遮蔽 + 透射光加天光。
3. **墙外树线换成真树骨架**（管道模型半径 + 异速枝长 + 梁曲率下垂 + 光包络），或至少用 ez-tree 式多级 LOD 的真实树替换噪声团块。
4. **池水**：加折射与深度吸收（Beer-Lambert）、池底 Voronoi 焦散；涟漪可从「噪声法线」升级为波动方程模拟（要 256² 乒乓）。
5. **太湖石**：按石灰岩形态语法重做（块状结构 + 溶蚀孔穴 + 连续裂隙距离），加裂纹发丝线和裂隙下方的渗流条，苔藓改用生境分。
6. **镜头**：把四个硬切改成叠化或一条连续路径（seijaku 的做法）。
7. **风**：叶片摆动改成「位置噪声相位 + 三谐波」，所有植物共用一个风场。
8. **工程**：给 `garden-film` 加状态所有权约定和一个集成静态检查；给 `renderAt` 的发布值加 NaN 清洗。

### 9. 不适用或需注意

- `directed-lighting` 是 WebGPU/TSL 套件，`GodraysNode` 等节点不能直接用在我们的 WebGL2 管线里，只能照公式自己实现。
- `seijaku` 明确没有授予再利用许可，只能看思路。
- `loverocks` 的生成引擎是 Rust/WASM；`three-volumetric-clouds` 作者自述不是生产级实现。
- 表中标「未核验」的许可在使用其代码前必须先查。

## 十二、第十一节清单的落地情况（2026-12-04）

| # | 清单项 | 状态 | 做了什么 |
| --- | --- | --- | --- |
| 1 | 屏幕空间放射光柱 | 已做 | 20 步、深度天空掩码 + 亮度阈值、角向调制、逐子帧抖动、太阳出画渐隐；本轮又让落在实体表面上的部分压到 22%，光柱不再画到石头和树上 |
| 2 | 花树按受光量布置 | 已做 | sakura-realm 的双路径 Beer-Lambert 公式 + 烘焙冠层遮蔽 |
| 3 | 墙外树线换真树 | 已做 | 直接接入 `@dgreenheck/ez-tree`（MIT），Ash / Oak / Aspen 各约 37 棵 |
| 4 | 池水折射 / 深度吸收 / 焦散 | 已做 | 池水改成注入阴影的标准材质，接收桥、亭、柳的影子；按岸线算水深图，折射找池底，Beer-Lambert 吸收（红光先吸收）；两层 Voronoi 边缘相乘的焦散，只在阳光照到池底处出现。koi-pond-garden 的波动方程涟漪未做 |
| 5 | 太湖石按石灰岩形态语法重做 | 已做 | 孔洞改竖长椭圆并加到 46 个；SDF 开运算去薄壳；沿视线开透光孔；节理裂纹（3D 纹理里的 Voronoi 边缘）、裂纹下方的渗流条、地衣、按生境分布的苔藓（朝上、靠下、背阳） |
| 6 | 硬切改叠化 | 已做 | 0.7 秒叠化，前后镜头在叠化期间继续运动 |
| 7 | 共用风场 | 已做 | 行进阵风，全部植物共用 |
| 8 | 工程状态约定与 NaN 清洗 | 已做 | README 写明状态约定；累积与成片通道丢弃 NaN / 无穷大，`renderAt` 检查相机；`tools/check.mjs` 静态检查（解析、导入导出、hook 名、GLSL 保留字）加启动冒烟；`tools/verify.py` 验收帧与成片 |

清单之外本轮另做的：

- **四季**：春（粉墙竹影）、夏（太湖石）、夏→秋（曲桥，镜头内换季）、冬（俯瞰）。`world/season.js` 把「一年里的位置」换算成四季权重，驱动太阳颜色与强度、天空、雾、云影、积雪、树叶色调与落叶、花与荷叶荷花的开落；`world/weather.js` 的 5000 个粒子按季节显示花瓣、落叶或雪；字幕和环境声也分季。太阳方向四季不变，因为空气体积按太阳方向烘焙。
- **景深**：每个子帧在光圈盘上取一点，相机平移、投影反向剪切让焦平面不动；焦点取镜头注视点，光圈大小按镜头给。光圈采样图样必须每帧固定：逐帧旋转会让虚化边缘发抖。子帧数要够：离镜头近的前景（池塘镜头的荷花）用 64 子帧，其余 32。
- **锦鲤**：22 尾鱼从正上方画进一张 1024² 图层，池水着色器沿折射光线在鱼所在的深度读取，带鱼影。池水是不透明的假透明，所以鱼不能直接放进场景。
- **粉墙与地面**：石墙基、两层雨痕、苔痕、反照率下调；草地成片加密到约 3.6 万丛；地面加苔藓垫与碎石。
- **远山与天空**：山脊更锐、每层加一道近山梁、山脚有雾；积云移到雾层之上并加卷云；云影缓慢掠过园子；贴地晨雾。
- **环境声**：`tools/ambience.py` 用 numpy 合成水声、鸟鸣、风声，压在配乐下约 20 dB。

本轮另借的：`koi-pond-garden` 的荷叶贴图画法（径向渐变 + 放射叶脉 + 褐边，MIT）；`threejs-procedural-rocks-cliffs` 的「细节与形体同源、按世界尺度投影」原则（MIT）；`loverocks` 的裂纹、渗流条与生境分苔藓思路（MIT）。

踩过的坑（留给下一轮）：

- ez-tree 的叶片着色器整段替换了 `<project_vertex>`，里面没有实例矩阵那一步；实例化后要自己补 `instanceMatrix`，`alphaHash` 必须在 `generate()` 之后设。
- 屏幕空间光柱会把光画到太阳前面的实体表面上（石头、树），要用目标像素的深度压掉。
- 隐式场里孔洞与外表面近乎相切时会留下薄壳，网格化后变成互相打架的两层面；先做一次开运算（腐蚀再膨胀）即可去掉。
- 逐顶点的凹陷暗化在网格分辨率下会显出三角形，邻域平均几遍即可。
- 落叶植物要分清「叶片」和「木质」：柳树的柳条是黄绿色的细管，叶片落尽后整棵树仍是绿的，冬天要把这部分绿色木质换成枯色（按冬季权重染色，树皮本来就是褐色、不动）。季节权重是线性插值的，池塘镜头末尾的冬季权重会爬到 0.22，所以门槛要卡在它之上（`smoothstep(0.3, 1.0, uSeason.w)`），这样只有冬季镜头变化，其余帧可以证明逐像素不变。
