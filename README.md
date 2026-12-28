# 字镇山河部署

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

`wrangler.jsonc` 中的项目名须与 Cloudflare 一致。静态资源目录为仓库根目录，`.assetsignore` 排除开发文件。不要把本地凭据、存档或临时文件放入发布目录。

## 发布与回退

- `v1.0.0` 标记扩展前的生产提交，`v1.1.0`、`v1.2.0` 与 `v1.3.0` 标记各自的生产合并提交。发布前同步更新 `package.json`、`package-lock.json`、首页版本和静态资源的 `?v=`，运行 `npm test` 后将 `main` 和版本标签一起推送。
- 上线后打开生产域名，在「设置与存档」核对版本号。`v1.3.0` 改名为「字镇山河」，沿用 `v1.1.0` 和 `v1.2.0` 的本地存档及原 Cloudflare 项目名。首次从 `v1.0.0` 升级会读取旧档副本，回退至 `v1.0.0` 只能继续旧版的进度。回退前建议导出存档。
- `v1.4.0` 首次运行会读取旧战局，军府和新战局改为同一份浏览器存档。上线时沿用原域名。跨域名或换设备前在「设置与存档」中导出全档，迁移后选择「恢复整份档案」。回退到 `v1.3.0` 只会读取保留的旧进度。
- 需要紧急回退时，可在 Cloudflare Workers 部署记录中恢复上一版。若要从仓库撤回 `v1.3.0` 的合并，在干净且已同步的 `main` 上执行 `git revert -m 1 v1.3.0`，测试后推送 `main`。保留原有标签和提交历史。
