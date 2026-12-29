// 在 Web Mobile 构建的首屏打开 DevTools，执行本文件。只读取实际场景，保留玩家存档。
(() => {
  const expect = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const root = globalThis.cc?.director.getScene()?.getChildByName('Canvas');
  const main = root?.getComponent('ChangbanMain');
  const camera = root?.getComponent('cc.Canvas')?.cameraComponent;
  expect(main?.enabled && camera?.enabled, '入口组件或 Canvas 相机未启动');
  const ui = root.getChildByName('BattleUI');
  const board = ui?.getChildByName('BattleBoard');
  expect(board?.activeInHierarchy && board.getComponent('cc.Graphics'), '请关闭军府并检查沙盘是否加载');
  let nodes = 0;
  ui.walk((node) => {
    expect(node.layer & camera.visibility, node.name + ' 不在相机可见图层');
    nodes++;
  });
  const buttons = ui.children.filter((node) => node.name.startsWith('Button:') && node.activeInHierarchy);
  expect(buttons.length === 5, '战斗按钮缺失');
  const glyphs = board.children.filter((node) => node.activeInHierarchy && node.getComponent('cc.Label')?.string);
  const cards = main.model.cards.filter(Boolean);
  expect(glyphs.length >= cards.length, '兵牌缺失文字');
  const picks = main.model.militaryCatalog().picks.map((pick) => pick.id);
  expect(picks.length === 24 && picks.every((key) => typeof key === 'string' && key.length === 1),
    '点将字池异常，检查 Creator 对可迭代对象的编译结果');
  return { nodes, buttons: buttons.length, cards: cards.length, picks: picks.length, phase: main.model.phase };
})();
