# 字镇山河

一款面向手机的单人拼字塔防游戏。把相邻的字牌拼成名将，在三座战场上守住城门。游戏使用原生 ES 模块，静态部署，无需打包。

[在线游玩](https://zhaoyun.hongshuytao.icu/) · [更新记录](CHANGELOG.md) · [开发约定](AGENTS.md)

## 本地试玩

推荐使用 Node.js 24 和 npm。首次安装依赖时在仓库根目录执行 `npm ci`，平时直接启动预览。

```sh
npm run preview
```

打开[游戏](http://127.0.0.1:8787/)或[美术演示](http://127.0.0.1:8787/demo.html)。两页使用原生 ES 模块，通过本机 HTTP 加载，不再直接双击 HTML。端口占用时可用 `PORT=8788 npm run preview`。需要按 Cloudflare 发布配置预览游戏时，运行 `npm run preview:cloudflare`。

浏览器按来源隔离存档。迁移前如果一直双击 HTML 游玩，请用原版本打开原网址，在「设置与存档」导出全档，再到新地址导入。线上同域存档沿用原协议。

美术演示使用固定路线和三级阿斗。顶部选武将可定格招式，点「试招」从头播放，切换「觉醒」对照普通和觉醒效果。也可以直接打开[陆游觉醒试招](http://127.0.0.1:8787/demo.html?hero=陆游&awake)。演示页不读写正式存档，也不随游戏发布。

切回「全景演示」后，绿色「守」印标出缓兵路段的起点，城楼上的金盾表示虎符。在「敌将点兵」中点选名牌切换敌将，点击右侧的招式名查看出招。用「选幕」查看伏兵、箭阵或虎贲出城等画面，按「播放」从当前画面继续。可以切换战场、单步、调整倾角或开启低动效。

## 移动端玩法

游戏面向触屏手机。默认竖排显示，横握且宽高比达到 6:5 时，棋盘和操作区并排。电脑浏览器沿用竖版，可用开发者工具的触屏模式检查横屏。

选中存在同字同星目标的牌时，兵营上方才显示「合星」快捷键，场上主力优先吸收兵营牌。没有升级目标时不显示快捷栏，成将、上阵和开地都由玩家手动点选。普通波结束后休整 4 秒，敌将波结束后休整 6 秒。选牌或拖牌会暂停倒计时，操作结束后留出 1.5 秒。红圈牌没有空格可闪避时，点选后可按青色角标换位、撤回，或点虚线格合星。

成将不在棋盘上提前揭示姓名，玩家按字阵自行探索。枢纽差一星觉醒时星标微亮。三将以上连营、首次觉醒、击破敌将会出现半秒题字，可在设置中精简特效。

### 双字升星

名将按横排从左到右、竖排从上到下读名。普攻威力按前后两字的星级倍率取七成、三成，绝技威力反过来。攻速和速攻成长看前字。后字每升一星，绝技基础冷却缩短 8%，绝技、控制与辅助成长也看后字。共用字按每个姓名单独计算，例如「李白起」的「白」同时主导李白的绝技和白起的普攻。

双字齐星触发「珠联璧合」，将印旁亮起合纹。双一至双六额外缩短 3%～8% 绝技冷却，双七缩短 12%。合璧与觉醒可同时生效，冷却减免分别计算。齐星后只升一字会暂时失去合璧，长按可合的字牌能预览具体得失。升降星保留原将的充能进度。震慑期间按暂降后的星级计算，解除后恢复。

### 国君双策

军府中的五位国君各有一阶招牌和四层双策。每次升阶会同时解锁该层的左右两枚策牌，出战前可以免费切换已解锁的路线，混搭结果只在下一局生效。在途战局会继续使用开局锁定的路线，不会因为军府改策而改变。

阿斗偏向守城与背水，李煜偏向连营与羁绊，刘恒偏向桃子经济与高星牌，朱由校偏向营造与机关，武曌偏向战法与名将回响。每枚策牌都改变抽牌、地形、战法或联动规则，详情页会显示当前选中的策牌和下一阶的两种选择。

### 战场地利

绊马索、骑兵、张辽、张良、韩信的普攻，以及寒霜、胆寒和伏兵分别计时。同一招重复命中只刷新时长。最强减速全额生效，其余每 10% 减速增加 4% 的行军耗时，最后结算敌军韧性。地形单独乘算。例如无韧性步卒同时中一星绊马索和骑兵减速，移速为平地原速的 `0.45 / (1 + 0.4 × 0.45) ≈ 38.1%`，再涉水则为 26.7%。骑兵首次冲击保留完整击退，控制叠加期间的连续击退按相同比例缩短。

新局的路线有两至三处特殊路段，轻点标记能看效果。涉水减速 30%，经过关津多受 25% 伤害，下急坡加速 25%。官渡的火油段只让灼烧、流血和火攻多造成 20% 伤害。基础地形共六至七格，国君和天命可再加格。

| 战场 | 路线 | 布阵思路 |
| --- | --- | --- |
| 官渡 | 40～43 格，粮道中段两处火油 | 双藏宝供给桃子，残营一铲还能向相邻阵位多开两格。 |
| 八卦阵 | 腹地留出 3×3 阵地，迷雾浅滩减速 | 双聚灵提攻速。墨池上的共享字觉醒少需一星，达标后整营伤害再乘 1.08，五级李煜可在墨池一星觉醒。 |
| 虎牢关 | 35～38 格，直道较多，中后段有虎牢雄关 | 两至三块山石限制阵位。用关口旁两至三座高台集中火力。 |

首战依次练习布兵、合星、拼出李白、开地和留牌。第一波破敌后，用所得补给换牌，竖排拼出白起。完成或跳过引导后恢复自动迎敌。未布牌时切换战场会按种子重建路线，起手牌不变。旧存档保留原地图与战斗进度，新地貌从下一局开始。

顶部最佳纪录按已破波数计算，旧档的坚守时长继续保留在军府和战报。每破一波得 3 军功，击破主将另得 4 军功。破 2 波或坚守满 60 秒后，整备和迎敌时都能收兵结算。

## 项目结构

| 位置 | 职责 |
| --- | --- |
| [index.html](index.html) · [src/play.js](src/play.js) | 游戏入口、战局调度、存档和主循环 |
| [src/rules.js](src/rules.js) | 规则层入口，供游戏、测试和模拟共用 |
| [src/input.js](src/input.js) · [src/board.js](src/board.js) | 选牌、拖拽、棋盘和阵形提示 |
| [src/render.js](src/render.js) · [src/skill-art.js](src/skill-art.js) · [src/landscape.js](src/landscape.js) | 战斗绘制、专属战技与地形 |
| [src/art.js](src/art.js) · [assets/art/](assets/art/) | 可选静态贴图与程序化绘制回退，底图、地标和水墨特效均可独立替换 |
| [src/sound.js](src/sound.js) · [assets/audio/](assets/audio/) | 短音效采样与整备、迎敌 BGM。资源不可用时回退到 Web Audio 合成 |
| [src/hud.js](src/hud.js) · [src/wave-hud.js](src/wave-hud.js) | 状态栏、敌情与波间倒计时 |
| [src/dialogs.js](src/dialogs.js) · [src/reports.js](src/reports.js) | 详情、兵书与战报 |
| [tests/](tests/) · [tests/web/](tests/web/) | 规则、存档、离线绘图及浏览器交互回归 |
| [scripts/shared/](scripts/shared/) · [scripts/sim/](scripts/sim/) | 共用档案、离线画布和批量对局工具 |

## 日常开发

试玩期先改功能，再实际操作。默认不新增测试。收口期按已确认的玩法同步受影响的用例。具体约定见 [AGENTS.md](AGENTS.md)。

维护 `src/play.js` 时，可结合弹窗调度、设置与存档、军府或演练的实际改动，逐步拆出独立职责。用 `git blame -w --ignore-revs-file .git-blame-ignore-revs src/rules.js` 可跳过排版变化，追溯具体逻辑的来源。

| 场景 | 命令 |
| --- | --- |
| 试玩、样式、动效、排版、文案 | `npm run preview` |
| 局部规则改动 | 只跑相关文件，如 `node --test tests/generals.test.js` |
| 具体交互缺陷 | 按用例名筛选，如 `node --test --test-name-pattern='跨波松手' tests/web/game.test.js` |
| 准备合并到 main 或发布 | `npm test`、`npm run test:web`、`npm run format:check` |
| 修改模拟工具 | 按需运行 `npm run test:sim` |

### 触控测试

改动交互或布局后，建议用小屏和常规尺寸各跑一次首战。点选「弓」合星，手动拖牌上阵，长按查看详情（需先退出引导）。检查旋转屏幕时拖动能取消、牌仍在原位，开战后可以切换倍速、打开设置和军府。

安装依赖和本机 Chrome 后，运行 `npm run test:web` 可用独立的浏览器档案回归手机触控、布局、波间结算和教学存档。测试自动启动临时 HTTP 服务，使用独立存档，也会检查演示页的播放控制。部署时的 `npm test` 不依赖浏览器。

可选的 WebKit 回归使用同一批用例。首次执行 `npx playwright-core install webkit`，再运行 `WEBKIT=1 npm run test:web`。

## 大幅调整平衡后按需跑批量对局

[模拟工具](scripts/sim/)按需运行。用 `balance` 对照打法和档案，`soak` 在实战中额外检查存档、续局和抽样绘制。下列两条命令用相同的 48 个种子和 13 种档案生成、核对 624 局战报。对比新旧规则时，先在旧版本生成基准，或为第一条命令设置 `GAME_ROOT` 指向旧工作树。省略第二条的最后一个参数可以独立跑长测。

```sh
npm run --silent balance -- 48 820 camp 3000 pure,fresh,mid,max:all,max4:all > /tmp/baseline.json
npm run --silent soak -- 48 820 /tmp/baseline.json > /tmp/shanhe.jsonl
```

`soak` 参数依次为种子数、种子偏移、可选的旧版战报 JSON 数组路径。提供旧战报时逐局比对全部统计。每局按真实规则推进，整分钟检查存档并抽样绘制战斗事件，在第 2、6、10 分钟等时间点检查续档到下一次操作前的状态。离线 Canvas 检查会捕获非有限数值和未配对的 `save`、`restore`。画面和帧率请在浏览器或真机上确认。

### 同种子跨战场对照

按种子数、偏移、档案、打法和可选战场列表指定实验。默认运行官渡、八卦阵和虎牢关，每局输出一行 JSON。一级档仅为固定地图补齐首次购买成本，战场效果与随机一级相同。同种子跨战场保留起手牌和随机序列，各战场独立生成地貌。同一战场内按种子核对路线长度和转弯数，保留国君赠牌、筑台和天命加山石等规则。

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

`save` 只积累字谱，`ruler` 先满国君，`field` 先满战场，`picks` 先开第二钦点位。各路线后续的具体购买顺序见 [growth.js](scripts/sim/growth.js)。汇总可一次读取多个不重叠的 JSONL 分片，追加 `--json` 获取秒数。遇到重复、配对缺失、空文件或达到 90 分钟模拟上限会报错。战斗时间按 60 帧每秒计算，含休整时间按每局已破的普通波加 4 秒、敌将波加 6 秒后再取中位数。均不计真人操作、暂停或倍速。

## Web 发布与回退

### 版本与缓存

首页、样式和脚本使用稳定路径。[`_headers`](_headers) 要求浏览器复用前验证更新。修改域名缓存策略时，检查 Cloudflare 的 Browser Cache TTL、Cache Rules 和旧 Page Rules，保留源站响应头。上线时抽查首页、`/style.css` 和 `/src/play.js` 的实际响应，确认 `Cache-Control` 没有被改成长缓存。详见 [静态资源响应头](https://developers.cloudflare.com/workers/static-assets/headers/) 和 [浏览器缓存时间](https://developers.cloudflare.com/cache/how-to/edge-browser-cache-ttl/)。

1. 准备新版本时在开发分支运行 `npm version patch --no-git-tag-version`，也可把 `patch` 换成目标版本。npm 更新包和锁文件，版本脚本同步首页展示版本。同步更新 [CHANGELOG.md](CHANGELOG.md)，将这四个文件一起提交。已完成升版的分支无需再次执行。`src/field.js` 的 `VERSION` 仅用于存档兼容。按上表完成发布前回归。
2. 合并到 `main` 后，给发布提交打版本标签，推送 `main` 和该标签。在 Cloudflare 核对部署提交，并在生产站「设置与存档」核对版本。
3. 回退或迁移前先导出整份档案。旧版可能只能读取升级前的进度。跨域名或换设备时，在兼容版本中选择「恢复整份档案」。
4. 紧急回退时，在 Cloudflare 部署记录中恢复最近验证通过的版本。再核对对应的 Git 提交，在修复分支撤销有问题的改动，测试通过后合并，避免下次部署重新引入问题。

### 自动部署

在 Cloudflare 的 Workers Builds 中连接此仓库，生产分支选择 `main`，根目录保持为仓库根目录。依赖由锁文件安装，无需打包。

| 设置 | 值 |
| --- | --- |
| 构建命令 | `npm test` |
| 部署命令 | `npx wrangler deploy` |
| 预览命令 | `npx wrangler preview` |
| 自定义域名 | `zhaoyun.hongshuytao.icu` |

早期的 Workers Builds 配置仍会执行 `node tests/rules.test.cjs`。这个兼容入口只转调 `npm test`，任一用例失败都会阻止部署。新配置直接使用上表的构建命令。确认生产和预览都改为 `npm test` 后可删除兼容入口。

推送到 `main` 会触发生产部署。要部署测试分支，在 Cloudflare 的 Workers & Pages、`changban-zizhen`、Settings、Builds 中打开 Preview builds。之后推送 `dev/v1.8.0` 或其他非生产分支，就会执行预览命令并更新该分支自己的 Preview URL。预览地址在 Worker 的 Previews 页面查看，不会替换生产域名。发布后仍需在 Cloudflare 部署记录核对提交号。

### 手动发布

仅在自动部署不可用且确认需要手动发布时，使用目标 Cloudflare 账号执行以下命令。

```sh
npx wrangler login
npm run deploy
```

`wrangler.jsonc` 中的项目名须与 Cloudflare 一致。静态资源目录为仓库根目录，`.assetsignore` 排除开发文件。不要把本地凭据、存档或临时文件放入发布目录。
