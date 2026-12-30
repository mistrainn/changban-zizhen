// 战绩和战功榜共用同一份战局快照，含演练与回放。
import * as rules from './rules.js';
import { soldiers } from './units.js';
import { $, icon, strTime, button } from './ui.js';
import { recap } from './hall.js';

function stats(game) {
  const s = game.s;
  return `<div class="stats ${s.phase === 'ended' ? 'ended' : ''}"><div><b>${rules.clearedWaves(s)}</b>已破波数</div><div><b>${strTime(s.time)}</b>坚守时间</div><div><b>${s.kills}</b>击破</div><div><b>${s.defeated}</b>击退敌将</div></div>`;
}
const battleNumber = (n) =>
  n < 10000 ? Math.round(n).toLocaleString('zh-CN') : (n / 10000).toFixed(1) + '万';
function warTabs(label) {
  return `<div class="war-tabs" role="group" aria-label="切换战报">
    <button data-do="war-tab" data-view="overview" aria-pressed="true" aria-controls="formation-info">${label}</button>
    <button data-do="war-tab" data-view="rank" aria-pressed="false" aria-controls="battle-rank">${icon('flag')}战功榜</button>
  </div>`;
}
function switchWarTab(b) {
  const view = b.dataset.view;
  for (const other of b.parentNode.querySelectorAll('button'))
    other.setAttribute('aria-pressed', String(other === b));
  for (const panel of $('sheet').querySelectorAll('[data-report]'))
    panel.hidden = panel.dataset.report !== view;
}
function warPanel(game) {
  const s = game.s;
  const rows = rules.ranking(s).filter((r) => !soldiers[r.name]?.support);
  const total = rows.reduce((sum, r) => sum + r.damage, 0);
  const crits = rows.reduce((sum, r) => sum + r.crits, 0);
  const top = rows[0],
    title = (n) => soldiers[n]?.title || (n === '战法' ? game.terms.tactic.name : n);
  const note = s.trackedFrom ? '从旧档 ' + strTime(s.trackedFrom) + ' 起统计。' : '';
  const rowHTML = (r, i) => {
    const share = (100 * r.damage) / total;
    const bars = (100 * r.damage) / top.damage;
    const display = rules.featLabels[r.name];
    const feat = display
      ? `<span class="war-feat">${display} ${r.name === '岳云' ? battleNumber(r.feat) : r.feat}${r.name === '白起' ? ' 层' : ''}</span>`
      : '';
    const cast = display ? '招式 ' + r.casts + ' 次' : '';
    return `<li class="war-row">
      <div class="war-entry"><i>${i + 1}</i><b>${title(r.name)}</b>${feat}
        <strong title="实际伤害 ${Math.round(r.damage)}">${battleNumber(r.damage)}</strong></div>
      <div class="war-bar"><i style="width:${bars}%"></i></div>
      <div class="war-figures"><span>${share.toFixed(1)}%</span><span>击破 ${r.kills}</span><span>会心 ${r.crits} 次</span><span>${cast}</span></div>
    </li>`;
  };
  return `<div id="battle-rank" class="report-details war-panel" data-report="rank" tabindex="0" role="region" aria-label="单局战功榜" hidden>${
    total
      ? `
    <div class="war-leader"><div><small>本局输出第一名</small><strong>${title(top.name)}</strong></div>
      <div><small>伤害占比 ${((100 * top.damage) / total).toFixed(1)}%</small><strong>${battleNumber(top.damage)}</strong></div></div>
    <p class="war-total">全军伤害 ${battleNumber(total)}　会心 ${crits} 次</p>
    <ol>${rows.map(rowHTML).join('')}</ol>
    <p class="small">${note}只计实际扣除的生命和护盾。同名合计，离阵保留。驱退不计击破。</p>`
      : `<p class="war-empty">${icon('flag')}${note}造成伤害后，这里会列出兵将和战法的战功。</p>`
  }</div>`;
}
function report(game, profile, { lessonReport, receipt, practice, record, best }) {
  const s = game.s;
  const top = rules.ranking(s).find((r) => rules.names.includes(r.name) && r.damage > 0);
  const merit = top
    ? `<button class="first-merit" data-do="first-merit" aria-controls="battle-rank">
    ${icon('flag')}<span>本局首功</span><b>${top.name}</b><strong>${battleNumber(top.damage)}</strong><span>会心 ${top.crits}</span>${icon('next')}</button>`
    : '';
  const next = lessonReport ? '学用军府' : '前往军府';
  const unlocking = rules.pendingUnlocks(profile, s).length > 0;
  const subtitle = practice
    ? '演练已推演到失守，军功只供本次练习。'
    : lessonReport
      ? '首战军功已到账。去军府看看能解锁什么。'
      : record
        ? '本局刷新了破波纪录！'
        : game.ruler.name + '体力耗尽，城门失守。';
  const seal = record ? '<i class="result-seal record">新捷</i>' : '<i class="result-seal">苦战</i>';
  const title = (practice ? '演练战报' : '山河战报') + seal;
  const body = `${warTabs('战绩与军功')}
    <div id="formation-info" class="report-details" data-report="overview" tabindex="0" role="region" aria-label="战绩与军功">${merit}<p class="subtitle">${subtitle}</p>
    ${stats(game)}${recap(receipt, profile, s)}
    <p class="recap">${s.peakCamp ? '最长连营 <b>' + s.peakCamp + ' 将</b>' : '本局未连营'}　${s.peakAwake ? '同时觉醒 <b>' + s.peakAwake + ' 将</b>' : '尚未觉醒'}</p>
    <p class="small">最佳破 ${best} 波　最久坚守 ${strTime(profile.records[rules.recordKey(s)])}</p>
    <p class="small">开地 ${s.dug} 格　换牌 ${s.draws} 次　升星 ${s.merges} 次</p>
    <p class="small">守城获桃 ${s.court.aid} 枚　虎贲驱退 ${s.court.routed} 人</p>
    </div>
    ${warPanel(game)}
    <div class="dialog-actions settle-next">
      <button class="btn green ${unlocking ? 'has-unlock' : ''}" data-do="hall" ${lessonReport ? 'data-focus' : ''}>${next}${lessonReport ? icon('next') : ''}</button>
      ${practice ? button('leave', '退出演练') : `<button ${lessonReport ? '' : 'data-focus'} class="btn ${lessonReport ? '' : 'red'}" data-do="fresh">${icon('shuffle')}再战</button>`}
    </div>
    ${practice ? '' : '<div class="footlinks"><button data-do="lessons">新手教程</button><button data-do="guide">玩法兵书</button><button data-do="export">导出全档</button></div>'}`;
  return { title, body };
}

export { battleNumber, warTabs, warPanel, switchWarTab, stats, report };
