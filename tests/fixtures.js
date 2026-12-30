import assert from 'node:assert/strict';
import { Game, firstBattle, fresh, newProfile, prepareWave, validate } from '../src/rules.js';

// 跳波跳过了 Game.checkClear，需要补上破波标记才能复现真实的自动迎敌。
export function atWave(wave, profile = newProfile(), seed = firstBattle.seed) {
  const state = fresh(seed, profile);
  for (let i = 2; i <= wave; i++) prepareWave(state, i);
  if (wave > 1) state.breathWave = wave;
  state.time = (wave - 1) * 27;
  assert.ok(validate(state));
  return new Game(seed, () => {}, state, profile);
}

// 默认道路沿上、右、下三边走。每场都清空阵牌和地形，方便单独布置命中或加成条件。
const perimeter = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 19, 29, 39, 49, 59, 69, 79, 89, 88, 87, 86, 85, 84, 83, 82, 81, 80,
];
export function clearBoard(state, path = perimeter) {
  state.path = [...path];
  state.open = state.open.map((_, i) => !path.includes(i));
  state.slots.fill(null);
  state.ground.fill('');
  state.landform.fill('');
}
