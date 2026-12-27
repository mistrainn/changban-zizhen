# 长坂字阵 · 赵云与阿斗

双击 index.html 即可离线开局，使用现代浏览器，无需安装依赖。可以直接把 index.html、style.css、src 和 assets 作为静态网站部署。

## 部署到 Cloudflare（免费套餐）

本仓库已配置好 Cloudflare Workers 静态资源托管（`wrangler.jsonc`）并连接 GitHub 自动部署，无需打包、零运行成本。

1. 打开 [Cloudflare 控制台](https://dash.cloudflare.com/)，进入 **Workers 和 Pages（Workers & Pages）**。
2. 点击 **创建（Create）**，在 **Workers** 下选择 **导入存储库（Import a repository）**（部分界面显示为 **连接到 Git**）。
3. 授权 Cloudflare 的 GitHub 应用访问仓库 `changban-zizhen`（权限范围可选「仅所选仓库」）。
4. 在构建设置（Build settings）中确认：
   - **Worker 名称**：`changban-zizhen`（必须与 `wrangler.jsonc` 里的 `name` 一致，同名仓库默认一致）
   - **生产分支**：`main`
   - **根目录**：留空（使用仓库根目录）
   - **构建命令**：`node tests/rules.test.cjs`（可选，填上后每次部署前会先跑规则测试；留空也能直接部署）
   - **部署命令**：保持默认 `npx wrangler deploy`
5. 点击 **保存并部署（Save and Deploy）**，完成后即可通过 `https://changban-zizhen.<你的子域名>.workers.dev` 访问。

之后每次推送到 `main`（`git push`），Cloudflare 都会自动重新部署。免费套餐下纯静态资源的请求和存储免费且不限量，Workers Builds 每月赠送 3000 分钟构建时长（本项目每次构建不到 1 分钟）。

`assets.directory` 指向仓库根目录，因此仍可直接双击 `index.html` 离线游玩；`.assetsignore` 已排除 `.git`、`node_modules`、`tests`、`README.md`、`package.json`、`wrangler.jsonc` 等文件，公网只能访问游戏所需的 7 个静态文件。

本地命令：

- `npm test` 或直接 `node tests/rules.test.cjs`：运行规则测试（不装依赖也能跑）。
- `npm install && npm run preview`：用 Wrangler 在本地模拟线上环境预览。
- `npx wrangler login` 后执行 `npm run deploy`：不走 Git 集成，直接从本机命令行部署。

## 怎么玩

- 从兵营拖牌到「＋」空位，也可以先点牌再点目标。异牌交换，同字同星的两张叠放升星。
- 刀、枪、弓、骑各占一格，单独上阵就能攻击。普通将字需要横向配对，姓左名右、同一行紧邻才出战。竖排、反序、隔格和兵营里的字都没有战斗力。
- 张飞和岳飞都用「飞」。一张「飞」一次只能供一人使用。两将一起上阵需要两张「飞」和四个阵位。挪走一个字会立即拆将。两个字可以分别升级。
- 点选兵将查看实际射程。武将以两格中点为圆心，优先考虑弯道，狭窄地块可留给单格兵牌。
- 每局随机生成路线和初始开放的 5 至 7 格。征兵随机抽到兵牌、将字或铲子。铲子只能用在未开地块，一把开一格。点击遣返会收回部分馒头。
- 开战后持续来敌，阿斗有 5 点体力，漏掉普通兵扣 1 点，漏掉敌将扣 3 点，击败敌将回 1 点。体力耗尽时结算。
- 暂停也能调整阵形。开战前和暂停期间能撤销移牌、开地和遣返。继续战斗或征兵会清空撤销记录。
- 空格开战或暂停，数字 1、2、3、5 调速，F 循环调速，R 征兵，Z 撤销，H 查兵书，M 开关音效。

## 存档和源码

浏览器在本地保存当前战局。若更换设备、浏览器或网址，从右上角设置导出 JSON 存档，在新环境导入。没有服务器账号和联网排行榜。

src/rules.js 是地图、配对、抽牌和战斗规则，src/render.js 绘制路线与战斗效果，src/play.js 处理操作、界面和存档。使用 Node.js 可运行 `node tests/rules.test.cjs`。

字体为 [Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng) 的字符子集，授权说明在 assets/OFL.txt。
