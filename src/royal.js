/* 国君策论的临时效果只存在本局。战斗时间随暂停停止，不把改动写回军府。 */
import { FIELD, STASH, SHADOW, point, dist2, stepRandom } from './field.js';

export function bossTribute(g, healed) {
  const { s, terms } = g,
    c = s.court;
  if (terms.goldShield && !healed && !c.shield) {
    c.shield = 1;
    g.emit('perk', { key: 'goldShield' });
  }
  if (terms.shadowGift) {
    if (s.slots[STASH]) c.gifts = (c.gifts || 0) + 1;
    else s.slots[STASH] = { id: ++s.id, k: SHADOW, lv: 1 };
    g.emit('perk', { key: 'shadowGift', queued: c.gifts || 0 });
  }
  if (terms.goldShovel) {
    c.gold = (c.gold || 0) + 1;
    g.emit('perk', { key: 'goldShovel' });
  }
}

export function canConstruct(game, kind, cell) {
  const { s, terms } = game;
  if (!Number.isInteger(cell) || cell < 0 || cell >= FIELD || s.phase !== 'prep') return false;
  if (kind === 'jade')
    return !!(terms.goldShovel && s.court.gold && s.open[cell] && s.ground[cell] !== 'jade');
  return !!(
    terms.terrainPower &&
    s.court.works &&
    (kind === 'oil' || kind === 'fence') &&
    game.road.has(cell) &&
    cell !== s.path[0] &&
    cell !== s.path.at(-1) &&
    !s.landform[cell]
  );
}
export function construct(game, kind, cell) {
  if (!canConstruct(game, kind, cell)) return false;
  const { s } = game;
  if (kind === 'jade') {
    s.court.gold--;
    s.ground[cell] = kind;
    game.refreshField();
  } else {
    s.court.works--;
    s.landform[cell] = kind;
  }
  return true;
}

export function chooseDeputy(game, field) {
  const { s, terms } = game;
  if (
    !terms.edictTwin ||
    s.phase !== 'prep' ||
    field === s.field ||
    !['官渡', '八卦阵', '虎牢关'].includes(field)
  )
    return false;
  s.court.deputy = field;
  return true;
}

export function onDecree(game) {
  const { s, terms } = game,
    c = s.court;
  if (terms.decreeReady) {
    for (const t of game.towers) if (t.hero && !t.disabled) t.clock.skill *= 0.5;
  }
  if (terms.decreeEcho) c.echo = 9;
  if (terms.edictZone) c.afterglow = 6;
  if (terms.decreeAwake) {
    const choices = game.towers.filter((t) => t.hero && !t.disabled && !t.awake);
    if (choices.length) {
      c.rng ??= (s.seed ^ 0x24e469aa) >>> 0;
      const t = choices[Math.floor(stepRandom(c, 'rng') * choices.length)];
      c.blessing = { key: t.key, left: 8 };
      game.pendingRefresh = true;
      game.emit('perk', { key: 'bless', t });
    }
  }
}

export function afterSkill(game, t) {
  const { s, terms } = game,
    c = s.court;
  if (terms.chord && t.awake && t.camp >= 3) {
    for (const ally of game.towers) {
      if (ally === t || !ally.awake || ally.campId !== t.campId || ally.disabled) continue;
      ally.clock.skill = Math.max(0, ally.clock.skill - 0.8);
      const targets = game.targets(ally);
      if (targets.length) game.attack(ally, targets, true);
    }
  }
  if (t.poetSeal) s.tactic = Math.max(0, s.tactic - 1.5);
  if (terms.decreeCharge && s.tactic > 0) {
    const amount = Math.min(s.tactic, 1.5, 18 - (c.charge || 0));
    s.tactic -= amount;
    c.charge = (c.charge || 0) + amount;
  }
}

// 所有阵地共用两秒齐射节拍，存读档、重排阵位都不能刷新弩箭。
export function policyTick(game, dt) {
  const { s, terms } = game,
    c = s.court;
  if (c.blessing && (c.blessing.left -= dt) <= 1e-8) {
    delete c.blessing;
    game.pendingRefresh = true;
  }
  if (c.echo) c.echo = Math.max(0, c.echo - dt);
  if (c.afterglow) {
    if (s.field === '官渡') {
      const step = Math.min(dt, c.afterglow);
      for (const m of s.mobs)
        if (m.hp > 0) game.damageByLife(m, m.max * step * (m.k === '将' ? 0.006 : 0.032) * game.firePower(m));
    }
    c.afterglow = Math.max(0, c.afterglow - dt);
  }
  if (!terms.rollingLogs && !terms.crossbow && !terms.ropeNet) return;
  if (Math.floor((s.time + 1e-8) / 2) === Math.floor((s.time - dt + 1e-8) / 2)) return;
  if (terms.rollingLogs) {
    const targets = s.mobs.filter((m) => m.hp > 0 && m.d >= game.guardStart);
    if (targets.length) {
      for (const m of targets) game.damageByLife(m, m.max * (m.k === '将' ? 0.012 : 0.09));
      game.emit('volley', { from: point(s.path.at(-1)), targets });
    }
  }
  for (const t of game.towers) {
    if (!t.ballista) continue;
    const target = game.targets(t)[0];
    if (!target) continue;
    game.damageMob(target, t.ballista, t, true);
    game.emit('volley', { from: t, targets: [target] });
  }
}

export function tripwire(game, rope, m) {
  const { s, terms } = game;
  if (!terms.machineStart && !terms.ropeNet) return;
  const index = rope.start * FIELD + rope.end;
  // 每条索每次经过只触发一次，击退回到索边不会按帧重伤同一个目标。
  if (m.wires?.includes(index)) return;
  (m.wires ??= []).push(index);
  if (terms.ropeNet) {
    for (const v of s.mobs) if (v.hp > 0 && dist2(v, m) <= 1.2 ** 2) game.displace(v, 1.1);
  }
  if (terms.machineStart) {
    m.armorBreak = Math.max(m.armorBreak, 3);
    const level = s.slots[rope.start].lv;
    game.damageByLife(m, m.max * (m.k === '将' ? 0.028 : 0.14) * (1 + 0.12 * (level - 1)), '索');
  }
}

export function validRoyal(s, terms) {
  const c = s.court;
  const count = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max;
  const timer = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
  if (c.shield !== undefined && (!terms.goldShield || !count(c.shield, 1))) return false;
  if (c.gifts !== undefined && (!terms.shadowGift || !count(c.gifts, s.defeated))) return false;
  if (c.gold !== undefined && (!terms.goldShovel || !count(c.gold, s.defeated))) return false;
  if (c.works !== undefined && (!terms.terrainPower || !count(c.works, Math.floor((s.wave - 1) / 3))))
    return false;
  if (c.guardWave !== undefined && (!terms.orphan || !c.used || !count(c.guardWave, s.wave))) return false;
  if (terms.orphan && c.used && !c.guardWave) return false;
  if (
    c.freeTaken !== undefined &&
    (!(terms.interestCrown || terms.freeDraw4) || !count(c.freeTaken, s.draws))
  )
    return false;
  if (c.troopKills !== undefined && (!terms.warProfit || !count(c.troopKills, s.kills))) return false;
  if (c.grantWave !== undefined && (!terms.freeDraw4 || !count(c.grantWave, s.wave))) return false;
  if (c.free !== undefined && (!terms.freeDraw4 || c.free !== true || !c.grantWave)) return false;
  if (
    c.review !== undefined &&
    (!terms.interestCrown || c.review !== true || !s.draws || (s.draws - (c.freeTaken || 0)) % 6)
  )
    return false;
  if (c.deputy !== undefined || terms.edictTwin) {
    if (!terms.edictTwin || c.deputy === s.field || !['官渡', '八卦阵', '虎牢关'].includes(c.deputy))
      return false;
  }
  if (
    c.blessing !== undefined &&
    (!terms.decreeAwake || !c.blessing || !timer(c.blessing.left, 8) || !/^\d+\.\d+$/.test(c.blessing.key))
  )
    return false;
  if (c.rng !== undefined && (!terms.decreeAwake || !count(c.rng, 0xffffffff))) return false;
  if (c.echo !== undefined && (!terms.decreeEcho || !timer(c.echo, 9))) return false;
  if (c.afterglow !== undefined && (!terms.edictZone || !timer(c.afterglow, 6))) return false;
  if (c.charge !== undefined && (!terms.decreeCharge || !timer(c.charge, 18))) return false;
  if (c.tacticCasts !== undefined && (!terms.edictDouble || !count(c.tacticCasts, Number.MAX_SAFE_INTEGER)))
    return false;
  return true;
}
