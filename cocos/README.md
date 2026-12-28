# 字镇山河 · Cocos Creator 2D

这是浏览器版 `字镇山河` 的 Cocos Creator 2D 重写分支。入口场景在 `assets/main.scene`，不依赖外部图集即可运行。首版把原项目最重要的循环迁移为可移植 TypeScript 规则层。

- 10 × 6 沙盘，兵营牌可拖入空位
- 兵牌攻击、敌军推进、击破奖励、城门体力和落石战法
- 相同字牌可升星，`赵 + 云`、`张 + 飞`、`李 + 白`、`岳 + 飞` 自动形成将
- `sys.localStorage` 自动存档，微信小游戏的分享和震动通过 `PlatformAdapter` 适配
- 不在规则层引用 DOM 或 `wx`，后续接入原浏览器版完整规则时只替换 `GameModel`

## 打开和预览

使用 Cocos Creator 3.8.x 打开本目录，点击 `assets/main.scene` 后运行。编辑器会自动编译 `assets/scripts` 下的 TypeScript。

## 微信小游戏

在 Cocos Creator 的构建发布面板选择微信小游戏，设置 750 × 1334 设计分辨率后构建。构建脚本不直接调用微信 API，分享和震动已集中在 `assets/scripts/platform/PlatformAdapter.ts`，便于按目标平台开关能力。

## 后续迁移顺序

1. 将浏览器版 `src/field.js`、`src/units.js` 的完整数据迁入 `GameModel`。
2. 将 `src/battle.js` 的事件结算拆成纯 TypeScript 系统，保持固定步长和可重放随机种子。
3. 用 SpriteAtlas 和 BitmapFont 替换动态绘制的牌面文字。
4. 增加平台登录、云存档和排行榜时，只扩展 `PlatformAdapter`，不把平台对象传进规则层。
