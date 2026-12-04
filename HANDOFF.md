# 园林水榭 · 30 秒样片 — 交接文档

需求原文：要一支「光影 + 3D 写实 + 中国风」的 three.js 视频。方向由主人在问卷里选定：园林水榭 / 纯 three.js 累积渲染 / 30 秒 1080p30 样片 / 配乐 + 中英双语字幕、无旁白。随后依次是：「别急着做，先学 Nest 仓库」→「学完后开始制作」→「画面光影，风景不够秀美，再优化」→「继续优化，优先找其他优秀项目学习，复用可用的」。

## 1. 交付物

| 文件 | 说明 |
|---|---|
| `out/garden_sample.mp4` | 成片（第九版）：1920×1080 / 30 fps / 900 帧 / 30.000 s，H.264 + AAC 48 kHz 双声道，75.2 MB；中英双语字幕已烧录，配乐 + 分季环境声；池塘镜头 64 子帧，其余 32 |
| 版本编号 | 本文档的「第三版…第九版」是从压缩前最后一版成片（带光柱）算起的；压缩前另有两次全片渲染（首版、墙外噪声团块树线版），所以成片合计 11 版。第九版只重渲了冬季镜头的 220 帧（680–899），其余帧沿用第八版 |
| `out/contact_sheet.jpg` | 从成片抽 16 帧的联系表（验收证据；第九版已重抽，第 15 帧起每隔 58 帧一张） |
| `out/willow_winter_before_after.jpg` | 冬季 28.5 秒改前（左）/ 改后（右）对照：柳树由绿转枯黄褐 |
| `out/detail_sheet.jpg` | 六处细节的 1:1 裁图：墙基与草地、石头裂纹与透光、远山与云、景深与池底、亭与柳、锦鲤 |
| `out/water_compare.mp4` | 池水改动前后的对比：镜头 3–4，左旧右新，15 秒 |
| `out/water_compare_sheet.jpg` | 同一对比的 6 个时间点拼图 |
| `out/ambience.wav` | 程序合成的环境声（水声、鸟鸣、风声），`tools/mux.py` 的输入 |
| `out/garden_silent.mp4` | 无声画面（CRF 12），`tools/mux.py` 的输入 |
| `out/frames/` | 900 帧 PNG（2.5 GB）；只改字幕或配乐时不必重渲 |
| `https://github.com/litany-lty/garden-film` | 公开仓库（MIT）：本项目的源码与文档；`out/`（3.2 GB 渲染产物）与 `node_modules/` 不入库 |
| `https://github.com/litany-lty/garden-film/releases/tag/v0.1.0` | Release：成片 `garden_sample.mp4`（75.2 MB）、联系表 `contact_sheet.jpg`、冬季柳树对照图 |
| `README.md` | 做法、运行方式、调试参数、本轮改动、已知不足、许可 |
| `docs/research-report.md` | 调研报告（十二节）；第十二节是本轮清单落地情况与踩过的坑。工作目录里的原件是 `../threejs-guofeng-realistic-video-research.md`，改动以原件为准 |
| `HANDOFF.md` | 本交接文档 |

## 2. MCode 产出登记

本项目没有台账文件，登记即下表。

| 来源会话 | 产出 | 改动文件 | 验证结论 | 影响面 | 未覆盖 |
|---|---|---|---|---|---|
| `mvs_8696f7f550574fc0a907835d61958d6d`（2026-12-03 ~ 12-04） | 调研报告；three.js 累积渲染引擎与园林场景；样片第一版；第二版（真树树线、花树按受光布置、镜头叠化、共用风场、太湖石重做、荷叶贴图、水面减扰、光柱不画到实体表面） | `garden-film/` 全部（新建）；`threejs-guofeng-realistic-video-research.md`（新建） | 见 §4 | 仅本目录；未提交 git | 没有实时播放观看，只能抽帧 + 量音频指标；见 §5 |
| `mvs_8696f7f550574fc0a907835d61958d6d`（2026-12-04 晚） | 池水接收阴影与深度吸收（折射池底、Beer-Lambert 吸收、Voronoi 焦散）；镜头 3–4 重渲与前后对比 | `src/world/water.js`（重写）、`src/core/engine.js`（新增 `fragmentOut` 钩子）、`README.md`、`HANDOFF.md` | 17 / 20 / 25 / 27.5 秒静帧无着色器报错；对比视频与拼图已看过 | 只影响镜头 3、4；成片 `out/garden_sample.mp4` 仍是第二版，未整体重渲 | 池底无真实几何；驳岸水下段不可见；见 §5 |
| `mvs_8696f7f550574fc0a907835d61958d6d`（2026-12-04 晚） | 春天树线里有黄叶树：ez-tree 的 Aspen 预设贴图本身是黄橙色，改为叶色由季节决定、贴图只给明暗；冬天落叶树落尽（哈希阈值 `>` 改 `>=`：约 0.8% 的格子在 float32 下被舍入成 0，整格叶子留了下来）；雪加偏置，枝条、柳丝、竹子上也有积雪；冬季不再向春天漂移；全片重渲为第八版 | `src/world/{season,trees,bamboo}.js`、`src/core/{engine,glsl}.js`、`src/shots.js`、`README.md`、`HANDOFF.md` | 见 §4 | 全片；成片 `out/garden_sample.mp4` 为第八版 | 声音只量了响度，没有听过；太阳方向四季不变；见 §5 |
| `mvs_8696f7f550574fc0a907835d61958d6d`（2026-12-04 深夜） | 单独修冬季柳树：柳条与嫩枝是黄绿色木质，叶片落尽后整棵树仍是绿的，冬季改成枯黄褐（树皮不动）；只重渲冬季镜头 220 帧，成片为第九版 | `src/world/trees.js`、`README.md`、`HANDOFF.md`、`../threejs-guofeng-realistic-video-research.md` | 见 §4 | 只影响冬季镜头（第 680–899 帧）；非冬季帧与第八版逐像素相同 | 声音只量了响度；柳条枯色偏金黄，没有再压暗 |
| `mvs_8696f7f550574fc0a907835d61958d6d`（2026-12-04 深夜） | 按主人要求把项目开源到 GitHub：新建公开仓库 `litany-lty/garden-film`（MIT），加 `.gitignore`（忽略 `node_modules/`、`out/`）与 `LICENSE`，调研报告收进 `docs/`，提交推送；成片与对照图作为 v0.1.0 Release 附件 | `.gitignore`、`LICENSE`、`README.md`、`HANDOFF.md`、`docs/research-report.md`（并在 `garden-film/` 内初始化 git 仓库） | 见 §4 | 仅本目录；未改动其它项目；提交作者用 GitHub 隐私邮箱 `57203670+litany-lty@users.noreply.github.com` | 成片 75 MB 不入库，走 Release 附件；仓库只推了当前这一版代码 |

## 3. 片子结构

| 时间 | 镜头 | 季节 | 画面 | 字幕（中文 / English） |
|---|---|---|---|---|
| 0–8 s | 粉墙竹影 | 春 | 推向月洞门，花树满开、花瓣飘落，竹影落在粉墙上 | 春 · 粉墙竹影，月洞初见 / Spring — bamboo shadows on a white wall, a first look through the moon gate |
| 8–15 s | 太湖石 | 夏 | 仰拍，太阳从石孔里透出光柱，浓绿竹柳 | 夏 · 石有洞天，日光穿漏 / Summer — the stone holds a sky of its own; sunlight slips through its hollows |
| 15–23 s | 曲桥 | 夏→秋 | 贴着水面滑向曲桥：叠化进来时是夏天的池塘，荷花盛开；滑行途中变成秋天，树线橙红、柳丝金黄、荷叶枯黄、落叶 | 夏 · 曲桥临水，荷风入波 / Summer — the zigzag bridge meets the water; lotus leaves stir the ripples；秋 · 亭影入波，落叶知时 / Autumn — the pavilion falls into the ripples; falling leaves tell the season |
| 23–30 s | 亭台 | 冬 | 从亭边升起后拉，俯瞰全园：积雪、枯柳、红梅、雪 | 冬 · 一园山水，半日清闲 / Winter — a garden of hills and water, half a day of quiet |

镜头之间是 0.7 秒叠化，中心在 8.0 / 15.0 / 23.0 秒。配乐从第 3 秒起。

## 4. 验证

- `python3 tools/verify.py`：900/900 帧齐全，没有黑帧或纯色帧（每 10 帧抽 1 帧，平均亮度 104.9–136.9）；h264 1920×1080、30/1 fps、900 帧、30.000 s；aac 48 kHz 双声道；-15.0 LUFS，峰值 -1.4 dBFS。全部 PASS。
- `node tools/check.mjs --boot`：18 个模块通过静态检查；页面启动后渲 2 / 11.5 / 20 / 28 秒四帧，没有着色器或控制台报错。
- 抽帧看过（`out/contact_sheet.jpg`、`out/spring_winter.jpg`、`out/willow_final.jpg`、`out/flower_seq.jpg`）：春天树线全绿；冬天树线落尽、枝上积雪；17 秒处柳树冠顶没有裸露的枝梢；16 秒处连续四帧里荷花的虚化一致；三处叠化是真的 0.7 秒叠化；15–18 秒是纯夏天的池塘，19 秒起转黄，20.6 秒入秋；字幕五句带季节字。
- 冬季柳树（第九版）：改前/改后静帧 `out/willow_winter_before_after.jpg` 看过，冬季柳树由绿转枯黄褐，近景里柳条与嫩枝都是枯色；非冬季对照帧（20 秒）改前改后逐像素差 0；第 790 帧新旧对比，缩小后结构差异只在右侧柳树区域和底部字幕区（原始帧没有字幕）；重抽的 `out/contact_sheet.jpg` 里冬季四帧的柳树都是枯色。
- 开源（第九版之后）：仓库 `litany-lty/garden-film` 为 PUBLIC，远端 37 个文件（`out/`、`node_modules/` 未入库），已设话题标签；v0.1.0 Release 挂了成片（75,222,241 字节）、联系表与冬季柳树对照图。推送前扫过一遍硬编码凭据（token / 私钥 / 密码样式），没有发现。
- 风：固定机位渲染 11.0 s 与 11.5 s 两帧，柳条区域差异 43.8、竹叶区域 22.6、天空 4.4，植物在动（上一版测得，本轮没有重测）。

## 5. 未覆盖与已知不足

- 没有实时播放观看成片；画面判断来自抽帧，声音只有响度数字，环境声没有听过。
- 池底是着色器里现算的，没有真实几何；驳岸在水下的那一段看不到。
- 太湖石在顺光镜头里仍偏光滑；末镜顶部有一条灰色带。
- 四季里太阳方向不变（只改颜色、强度和天空），所以秋冬的影子不比春夏长。
- 飘落的花瓣、落叶、雪是朝向镜头的平面片，离镜头 0.9 米以内会淡出；翻转只做了平面内的近似。
- 配乐《Ripples》（Kevin MacLeod，CC BY 4.0）：成片元数据里已署名，对外发布时要在简介里同样署名。

## 6. 怎么继续

```sh
cd garden-film
npm install --no-audit --no-fund
(PORT=5173 nohup node tools/serve.mjs > /tmp/garden-serve.log 2>&1 &)   # 起预览服务
node tools/snap.mjs out/a.png 1920x1080 11.5 "spp=8"                     # 某一时刻的静帧
rm -rf out/frames && node tools/render.mjs out/garden_silent.mp4 1920x1080 30 8   # 全片 900 帧
python3 tools/mux.py                                                      # 字幕 + 配乐 + 淡入淡出
pkill -f "tools/serve.mjs"                                                # 停预览服务
```

`render.mjs` 支持 `from` `to` 两个帧号参数，可分段渲染；分段后用 `ffmpeg -framerate 30 -i out/frames/f%04d.png -frames:v 900 -c:v libx264 -crf 12 -pix_fmt yuv420p out/garden_silent.mp4` 整片编码。
