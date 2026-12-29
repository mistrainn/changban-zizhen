# 字镇山河 · Cocos Creator 2D

这是浏览器版 `字镇山河` 的 Cocos Creator 2D 重写分支。入口场景在 `assets/main.scene`，不依赖外部图集即可运行。Cocos 表现层通过 `LegacyGameModel.ts` 接入浏览器版完整纯规则模块。

- 10 × 9 随机路线沙盘，包含古碑、地形、道路、兵营和留牌位
- 浏览器版完整地图生成、抽牌、合星、连营、羁绊、觉醒、敌将技能、战法、固定步长战斗和存档校验
- `progress.js`、`court.js`、`expedition.js` 的军府、国君、战场、点将、天命、军功结算已通过 Cocos 的军府面板接入
- `sys.localStorage` 自动保存完整战局和军府档案，微信小游戏的分享和震动通过 `PlatformAdapter` 适配
- `LegacyRules.ts` 是生成文件，浏览器规则修改后执行 `npm run sync:cocos-rules`。它是无 CommonJS 的 Cocos TypeScript 模块，不能替换成 `require/module` bundle。
- `LegacyGameModel.ts` 是当前唯一的游戏模型入口。早期的简化模型文件已移除，避免 Creator 同时编译两套规则。
- Cocos 模块导入使用 `./LegacyRules`，不要手动补成 `./LegacyRules.js`。Creator 3.8.8 会因此报 `ModuleNotFoundError`。
- 用 Creator CLI 构建后，微信包会出现在 `cocos/build-cli*/wechatgame/`。3.8.8 的 CLI 可能在任务已完成后记录一次子进程 `SIGTERM`，应以日志中的 `build Task (wechatgame) Finished` 和输出目录中的 `game.js`、`assets/main/index.js` 为准。

## 打开和预览

使用 Cocos Creator 3.8.8 打开本目录，点击 `assets/main.scene` 后运行。编辑器会自动编译 `assets/scripts` 下的 TypeScript。入口 Canvas 已绑定 Main Camera，运行时会把初始化异常显示在画面上，避免只看到黑屏。

## 微信小游戏

在 Cocos Creator 的构建发布面板选择微信小游戏，设置 750 × 1334 设计分辨率，填写真实 AppID 后构建。项目包含 `build-templates/wechatgame/game.json` 与 `project.config.json`，会合并进生成包。构建模板不写死 AppID，避免误发布到测试账号。

构建完成后，把生成的 `build/wechatgame` 目录导入微信开发者工具。首次接入时需要在工具中配置合法的业务域名或开启本地调试的域名校验豁免。资源较大时可以在 Cocos 构建面板开启 MD5 Cache 和远程资源地址，再上传 `remote` 目录。

## 迁移同步和测试

浏览器规则是唯一规则源。修改 `src/field.js`、`src/battle.js`、`src/progress.js` 等文件后执行

```sh
npm run sync:cocos-rules
npm run test:cocos
```

`tests/cocos.cjs` 使用内存存储和微信 API mock 检查存档、分享、震动和旧档隔离。`tests/cocos-game.cjs` 检查完整地图、战斗推进、抽牌、读档、国君和战场购买装备。

`npm run verify:wechat` 会验证微信构建模板合并结果、竖屏配置、入口场景相机、压缩脚本 UUID 和完整规则 bundle。它是构建前检查，不能替代 Cocos Creator 编辑器和微信开发者工具的真实构建。真实验证需要在安装两者的机器上执行 Cocos 的构建发布，再把生成的 `build/wechatgame` 导入微信开发者工具预览。

## 后续工作

1. 用 SpriteAtlas 和 BitmapFont 替换动态绘制的牌面文字。
2. 继续把军府各页做成独立 Cocos 面板，并补齐全部书页和战报展示。
3. 增加平台登录、云存档和排行榜时，只扩展 `PlatformAdapter`，不把平台对象传进规则层。
