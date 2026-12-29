# 字镇山河部署

生产地址为 [zhaoyun.hongshuytao.icu](https://zhaoyun.hongshuytao.icu)。Cloudflare Workers 静态资源项目为 `changban-zizhen`，生产分支为 `main`。

## 移动端 Web

游戏面向触屏手机。默认竖排显示，横握且宽高比达到 6:5 时，棋盘和操作区并排。电脑浏览器沿用竖版，可用开发者工具的触屏模式检查横屏。

选牌后，可点兵营上方的快捷条对金框目标操作，或手动点选其他格。优先合星，铲子优先开藏宝格，普通作战兵可一键上阵。留牌位为空时可点「存留牌」。破波后自动进入 4 秒呼吸，敌将波为 6 秒。选牌或拖牌会温柔停住倒计时，操作结束后从 1.5 秒继续。红圈牌没有空格可闪避时，点选后可按青色角标换位、撤回，或点虚线格合星。

改动交互或布局后，建议用小屏和常规尺寸各跑一次首战。拖动「枪」上阵，点选「弓」合星，长按查看详情（需先退出引导）。检查旋转屏幕时拖动能取消、牌仍在原位，开战后可以切换倍速、打开设置和军府。

安装依赖和本机 Chrome 后，运行 `npm run test:web` 可用独立的浏览器档案回归手机触控、布局、波间结算和教学存档。测试直接打开本地首页，不读取玩家存档。部署时的 `npm test` 不依赖浏览器。

可选的 WebKit 回归使用同一批用例。首次执行 `npx playwright-core install webkit`，再运行 `WEBKIT=1 npm run test:web`。

顶部最佳纪录按已破波数计算，旧档的坚守时长继续保留在军府和战报。每破一波得 3 军功，击破主将另得 4 军功。破 2 波或坚守满 60 秒后，整备和迎敌时都能收兵结算。

## 自动部署

在 Cloudflare 的 Workers Builds 中连接此仓库，生产分支选择 `main`，根目录保持为仓库根目录。依赖由锁文件安装，无需打包。

| 设置 | 值 |
| --- | --- |
| 构建命令 | `npm test` |
| 部署命令 | `npx wrangler deploy` |
| 预览命令 | `npx wrangler preview` |
| 自定义域名 | `zhaoyun.hongshuytao.icu` |

推送到 `main` 会触发生产部署。要部署测试分支，在 Cloudflare 的 Workers & Pages、`changban-zizhen`、Settings、Builds 中打开 Preview builds。之后推送 `dev/v1.7-rework` 或其他非生产分支，就会执行预览命令并更新该分支自己的 Preview URL。预览地址在 Worker 的 Previews 页面查看，不会替换生产域名。发布后仍需在 Cloudflare 部署记录核对提交号。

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
npm run --silent soak -- 48 820 > /tmp/shanhe.jsonl
```

参数依次为种子数、种子偏移、可选的旧版战报 JSON 数组路径。提供旧战报时逐局比对全部统计。每局按真实规则推进，整分钟检查存档并抽样绘制战斗事件，在第 2、6、10 分钟等时间点检查续档到下一次操作前的状态。Canvas 测试使用指令记录器，不衡量设备帧率。

### 同种子跨战场对照

按种子数、偏移、档案、打法和可选战场列表指定实验。默认运行官渡、八卦阵和虎牢关，每局输出一行 JSON。一级档仅为固定地图补齐首次购买成本，战场效果与随机一级相同。相同种子的基础路线、手牌和地形相同，保留国君赠牌、筑台和天命加山石等规则。

```sh
npm run --silent matrix -- 16 6000 fresh,mid,max,max4 camp > /tmp/maps.jsonl
npm run --silent summary -- /tmp/maps.jsonl
npm run --silent matrix -- 1 6059 max:shu camp 官渡,虎牢关 > /tmp/long.jsonl
```

`fresh`、`mid`、`max` 分别为新档、进阶、满养成阿斗。`max4` 是满养成开启全部天命。可用 `max:all,max4:all` 交叉测试五位国君，或用 `fresh:han:2` 到 `fresh:han:5`、`field2`、`field5`、`single`、`picks`、`book` 单独测试国君等级、战场等级、单点李、双点李白及满字谱。打法可选 `troops,normal,camp`。设置 `GAME_ROOT` 可用同一套操作运行另一份规则。

### 连续养成

每组从一级阿斗、指定一级战场、钦点李开始，逐局继承军功与字谱，只在下一局开始前购买。参数依次为组数、组偏移、每组局数和可选路线。每局按 `组编号 × 每组局数 + 局序号` 生成种子，对比时固定每组局数。

```sh
npm run --silent growth -- 4 8200 8 save,ruler,field,picks > /tmp/growth.jsonl
npm run --silent summary -- /tmp/growth.jsonl
```

`save` 只积累字谱，`ruler` 先满国君，`field` 先满战场，`picks` 先开第二钦点位。各路线后续的具体购买顺序见 [growth.cjs](tests/growth.cjs)。汇总可一次读取多个不重叠的 JSONL 分片，追加 `--json` 获取秒数。遇到重复、配对缺失、空文件或达到 90 分钟模拟上限会报错。战斗时间按 60 帧每秒计算，含休整时间按每局已破的普通波加 4 秒、敌将波加 6 秒后再取中位数。均不计真人操作、暂停或倍速。

## 离线美术演示

打开仓库根目录中的 [`demo.html`](demo.html) 即可观看完整美术时间线。演示页使用固定种子，不读取或写入正式存档，控制栏可以切换官渡、八卦阵和虎牢关，共 21 幕。棋盘常驻混星连匾、高台与聚灵坛。第 14 至 17 幕依次演示高台弓箭、岳云金锤、李广贯日箭和项羽击飞，可用「下一幕」查看投影。

若浏览器限制 `file://` 下的本地脚本，可在仓库根目录执行 `python3 -m http.server`，再打开 `http://127.0.0.1:8000/demo.html`。演示页仍然只加载本地文件，不需要网络。

## Web 发布与回退

1. 发布前在待发布分支同步更新 `package.json`、`package-lock.json`、首页版本和静态资源的 `?v=`，运行 `npm test`。
2. 合并到 `main` 后，给发布提交打版本标签，推送 `main` 和该标签。在 Cloudflare 核对部署提交，并在生产站「设置与存档」核对版本。
3. 回退或迁移前先导出整份档案。旧版可能只能读取升级前的进度。跨域名或换设备时，在兼容版本中选择「恢复整份档案」。
4. 紧急回退时，在 Cloudflare 部署记录中恢复最近验证通过的版本。再核对对应的 Git 提交，在修复分支撤销有问题的改动，测试通过后合并，避免下次部署重新引入问题。

历史版本和未发布改动见[更新记录](CHANGELOG.md)。
