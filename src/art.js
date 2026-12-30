/* 静态美术资源。资源加载失败时由绘制模块继续使用程序化后备方案。 */
const FIELD_ART = Object.freeze({
  guandu: 'assets/art/field-guandu.webp',
  bagua: 'assets/art/field-bagua.webp',
  hulao: 'assets/art/field-hulao.webp',
});
const TEXTURE_ART = Object.freeze({
  jade: 'assets/art/tex-jade.webp',
  paper: 'assets/art/tex-paper.webp',
  road: 'assets/art/tex-road.webp',
});
const LANDMARK_ART = Object.freeze({
  'road-gate': 'assets/art/road-gate.webp',
  'road-oil': 'assets/art/road-oil.webp',
  'road-shoal': 'assets/art/road-shoal.webp',
  'road-slope': 'assets/art/road-slope.webp',
});
const ENEMY_ART = Object.freeze({
  foot: 'assets/art/enemy-foot.webp',
  rider: 'assets/art/enemy-rider.webp',
  shield: 'assets/art/enemy-shield.webp',
  medic: 'assets/art/enemy-medic.webp',
});
const BOSS_ART = Object.freeze({
  plaque: 'assets/art/boss-plaque.webp',
  flag: 'assets/art/boss-flag.webp',
});
// 战局只预取当前波的敌将。用姓名做键，避免调整出场顺序后图文错配。
const EMBLEM_ART = Object.freeze({
  陆逊: 'assets/art/boss-luxun.webp',
  吕布: 'assets/art/boss-lubu.webp',
  董卓: 'assets/art/boss-dongzhuo.webp',
  曹操: 'assets/art/boss-caocao.webp',
  司马懿: 'assets/art/boss-sima.webp',
  黄巢: 'assets/art/boss-huangchao.webp',
  蚩尤: 'assets/art/boss-chiyou.webp',
  嬴政: 'assets/art/boss-qin.webp',
});
const VFX_ART = Object.freeze({
  ring: 'assets/art/vfx-ring.webp',
  slash: 'assets/art/vfx-slash.webp',
  crescent: 'assets/art/vfx-crescent.webp',
  arrow: 'assets/art/vfx-arrow.webp',
  beam: 'assets/art/vfx-beam.webp',
  formation: 'assets/art/vfx-bagua.webp',
  guard: 'assets/art/vfx-guard.webp',
  rope: 'assets/art/vfx-rope.webp',
  particle: 'assets/art/vfx-particle.webp',
  splash: 'assets/art/vfx-splash.webp',
  pierce: 'assets/art/vfx-pierce.webp',
  lightning: 'assets/art/vfx-lightning.webp',
  flame: 'assets/art/vfx-flame.webp',
  warning: 'assets/art/vfx-warning.webp',
  stone: 'assets/art/vfx-stone.webp',
  hammer: 'assets/art/vfx-hammer.webp',
  mine: 'assets/art/vfx-mine.webp',
  frost: 'assets/art/vfx-frost.webp',
  crack: 'assets/art/vfx-crack.webp',
  pillar: 'assets/art/vfx-pillar.webp',
  cloud: 'assets/art/vfx-cloud.webp',
});
const STATIC_ART = Object.freeze(['paper', 'road', 'seal', ...Object.keys(LANDMARK_ART)]);
const sources = {
  ...FIELD_ART,
  ...TEXTURE_ART,
  ...LANDMARK_ART,
  ...ENEMY_ART,
  ...BOSS_ART,
  ...EMBLEM_ART,
  ...VFX_ART,
  peach: 'assets/art/ui-peach.webp',
  seal: 'assets/art/ui-seal.webp',
  banner: 'assets/art/ui-banner.webp',
};

const cache = new Map();
const readyListeners = new Set();

function notifyReady(name) {
  for (const listener of readyListeners) listener(name);
}

function getArt(name) {
  const src = sources[name];
  if (typeof Image === 'undefined' || !src) return null;
  let entry = cache.get(src);
  if (!entry) {
    const image = new Image();
    entry = { image, ready: false };
    image.decoding = 'async';
    entry.loaded = new Promise((resolve) => {
      image.onload = () => {
        entry.ready = true;
        resolve();
        notifyReady(name);
      };
      image.onerror = () => resolve();
    });
    image.src = src;
    cache.set(src, entry);
  }
  return entry.ready ? entry.image : null;
}

function onArtReady(listener) {
  if (typeof Image === 'undefined') return () => {};
  readyListeners.add(listener);
  return () => readyListeners.delete(listener);
}

function preloadArt(
  names = [
    ...STATIC_ART,
    'peach',
    'banner',
    ...Object.keys(ENEMY_ART),
    ...Object.keys(BOSS_ART),
    // 全屏定军阵仅随八卦阵底图预载。
    ...Object.keys(VFX_ART).filter((name) => name !== 'formation'),
  ]
) {
  return Promise.all(
    names.map((name) => {
      getArt(name);
      return cache.get(sources[name])?.loaded;
    })
  );
}

preloadArt();

export {
  FIELD_ART,
  TEXTURE_ART,
  LANDMARK_ART,
  ENEMY_ART,
  BOSS_ART,
  VFX_ART,
  STATIC_ART,
  getArt,
  onArtReady,
  preloadArt,
};
