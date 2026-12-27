# 长坂字阵部署

生产地址为 [zhaoyun.hongshuytao.icu](https://zhaoyun.hongshuytao.icu)。Cloudflare Workers 静态资源项目为 `changban-zizhen`，生产分支为 `main`。

## 自动部署

在 Cloudflare 的 Workers Builds 中连接此仓库，选择 `main`，根目录保持为仓库根目录。依赖由锁文件安装，无需打包。

| 设置 | 值 |
| --- | --- |
| 构建命令 | `node tests/rules.test.cjs` |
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

`wrangler.jsonc` 中的项目名须与 Cloudflare 一致。静态资源目录为仓库根目录，`.assetsignore` 排除开发文件。不要把本地凭据、存档或临时文件放入发布目录。若需回滚，在 Workers 部署记录中选择先前正常的版本，再同步修正生产分支。
