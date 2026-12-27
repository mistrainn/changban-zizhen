# 长坂字阵 · 部署说明

纯静态网页项目，无后端与打包步骤。线上地址：`https://zhaoyun.hongshuytao.icu`。

## Cloudflare 自动部署

仓库通过 `wrangler.jsonc` 配置 Cloudflare Workers 静态资源托管，并绑定 GitHub 仓库的 `main` 分支：

- **Worker 名称**：`changban-zizhen`（须与 `wrangler.jsonc` 中的 `name` 一致）
- **生产分支**：`main`（每次推送至 `main` 会自动触发重新部署）
- **构建命令**：`node tests/rules.test.cjs`（可选）
- **部署命令**：`npx wrangler deploy`
- **自定义域名**：`zhaoyun.hongshuytao.icu`

`assets.directory` 指向仓库根目录；`.assetsignore` 仅放行运行所需的静态文件，排除 `.git`、`node_modules`、`tests/`、`README.md`、`package*.json` 和 `wrangler.jsonc`。

## 本地预览与手动部署

```bash
# 运行规则测试（无需安装依赖）
npm test

# 安装 Wrangler 并本地模拟线上环境
npm install
npm run preview

# 本机直接部署（不走 Git 自动构建）
npx wrangler login
npm run deploy
```

也可直接用现代浏览器打开 `index.html` 离线运行。

字体子集来源：[Ma Shan Zheng](https://github.com/google/fonts/tree/main/ofl/mashanzheng)，授权见 `assets/OFL.txt`。
