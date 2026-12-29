# 字镇山河部署

## 纯 Canvas 微信小游戏

`feat/wechat-canvas` 分支增加了独立的 Canvas 2D 入口 [`canvas.html`](canvas.html) 和微信小游戏构建脚本。规则、战斗演出和水墨沙盘继续复用 `src/`，棋盘 HUD、军府页面、触摸输入、存档、生命周期和广告适配位于 `src/platform.js`、`src/canvas/` 与 `src/ads.js`。

本地浏览器预览可以运行

```sh
npm run preview:canvas
```

微信小游戏工程生成到 `dist/wechat/`

```sh
npm run build:wechat
```

默认读取 [`config/wechat.test.json`](config/wechat.test.json)，生成测试号预览配置。测试号文件不包含广告位，正式广告配置只从未纳入版本库的 `config/wechat.release.json` 或环境变量读取。

正式构建时使用独立配置文件，并启用发布校验

```sh
cp config/wechat.release.example.json config/wechat.release.json
# 编辑 config/wechat.release.json，填写正式 AppID 和广告位
WX_RELEASE=1 WX_CONFIG_FILE=config/wechat.release.json \
npm run build:wechat
```

也可以不落盘，直接传入正式参数

```sh
WX_RELEASE=1 WX_APPID=wx1234567890abcdef \
WX_REWARDED_ID=adunit-xxxxxxxxxxxxxxxx \
WX_INTERSTITIAL_ID=adunit-yyyyyyyyyyyyyyyy \
npm run build:wechat
```

`dist/wechat/` 可直接导入微信开发者工具的小游戏项目。正式发布前还需要在微信后台完成类目、隐私、广告和版本审核配置。没有广告位时，广告入口自动关闭，纯净无尽始终不请求广告。

激励视频入口分为三组。虎符用尽失守后，每局可续命一次，恢复 2 点体力并重新获得一次虎贲。战斗中每局可分别使用一次免费换五张或空位领铲子，以及一次刷新战法冷却。军府的未解锁国君显示免费试驾入口，完整观看后以一级国君出征一局，不会改变永久解锁状态。

构建会把 `assets/brush.woff2` 子集化为 `assets/mini/brush.ttf`，并使用离线导出的本地 MP3 音效。重新生成字体和音效需要运行 `scripts/mini-font.py` 与 `scripts/mini-audio.cjs`，普通构建不依赖这两个生成步骤。

## Cocos Creator 2D 重写

`feat/cocos-creator-2d` 分支新增了独立的 Cocos Creator 2D 工程，目录为 [`cocos/`](cocos/)。它使用 TypeScript 规则层、动态 2D 沙盘和平台适配器，首版已包含拖放布阵、升星、自动战斗、落石、击破奖励与本地存档。使用 Cocos Creator 3.8.x 打开 `cocos/` 即可运行 `assets/main.scene`，微信小游戏构建说明见 [`cocos/README.md`](cocos/README.md)。

生产地址为 [zhaoyun.hongshuytao.icu](https://zhaoyun.hongshuytao.icu)。Cloudflare Workers 静态资源项目为 `changban-zizhen`，生产分支为 `main`。

## 自动部署

在 Cloudflare 的 Workers Builds 中连接此仓库，选择 `main`，根目录保持为仓库根目录。依赖由锁文件安装，无需打包。

| 设置 | 值 |
| --- | --- |
| 构建命令 | `npm test` |
| 部署命令 | `npx wrangler deploy` |
| 自定义域名 | `zhaoyun.hongshuytao.icu` |

推送到生产分支会触发部署。需要预览时先在本地运行，避免重复发布。发布后在 Cloudflare 部署记录核对提交号，并在生产域名刷新确认首页和静态文件已更新。

## 本地预览与手动发布

使用 Node.js 和 npm，在仓库根目录执行以下命令。

```sh
npm ci
npm test
npm run preview
```

仅在自动部署不可用且确认需要手动发布时，使用目标 Cloudflare 账号执行以下命令。

```sh
npx wrangler login
npm run deploy
```

`wrangler.jsonc` 中的项目名须与 Cloudflare 一致。静态资源目录为仓库根目录，`.assetsignore` 排除开发文件。不要把本地凭据、存档或临时文件放入发布目录。

## 批量对局回归

`npm test` 运行规则、Canvas 绘制参数和演示时间线测试。另用以下命令复跑 48 个种子 × 13 种档案的连营策略，输出每局一行 JSON。结果文件放在发布目录外。

```sh
node tests/soak.cjs 48 820 > /tmp/shanhe.jsonl
```

参数依次为种子数、种子偏移、可选的旧版战报 JSON 数组路径。提供旧战报时逐局比对全部统计。每局按真实规则推进，整分钟检查存档并抽样绘制战斗事件，在第 2、6、10 分钟等时间点检查续档到下一次操作前的状态。Canvas 测试使用指令记录器，不衡量设备帧率。

## 离线美术演示

打开仓库根目录中的 [`demo.html`](demo.html) 即可观看完整美术时间线。演示页使用固定种子，不读取或写入正式存档，控制栏可以切换官渡、八卦阵和虎牢关，共 21 幕。棋盘常驻混星连匾、高台与聚灵坛。第 14 至 17 幕依次演示高台弓箭、岳云金锤、李广贯日箭和项羽击飞，可用「下一幕」查看投影。

若浏览器限制 `file://` 下的本地脚本，可在仓库根目录执行 `python3 -m http.server`，再打开 `http://127.0.0.1:8000/demo.html`。演示页仍然只加载本地文件，不需要网络。

## Web 发布与回退

1. 发布前在待发布分支同步更新 `package.json`、`package-lock.json`、首页版本和静态资源的 `?v=`，运行 `npm test`。
2. 合并到 `main` 后，给发布提交打版本标签，推送 `main` 和该标签。在 Cloudflare 核对部署提交，并在生产站「设置与存档」核对版本。
3. 回退或迁移前先导出整份档案。旧版可能只能读取升级前的进度。跨域名或换设备时，在兼容版本中选择「恢复整份档案」。
4. 紧急回退时，在 Cloudflare 部署记录中恢复最近验证通过的版本。再核对对应的 Git 提交，在修复分支撤销有问题的改动，测试通过后合并，避免下次部署重新引入问题。
