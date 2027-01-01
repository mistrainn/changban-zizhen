import { FIELD, STASH, SIZE, COLS, ROWS, row, col, cell, point } from './field.js';
import { terrain } from './camps.js';
import { unproject } from './plaque.js';
import { $, set, face, placeName, roadLabel, harmonyShift } from './ui.js';

// 用同一份布局判断手势路径和落点。沙盘透视倾斜时按逆投影反算格坐标。
function boardView() {
  const board = $('board'),
    frame = $('frame'),
    cs = frame ? getComputedStyle(frame) : null;
  const tilt = cs ? parseFloat(cs.getPropertyValue('--tilt')) || 0 : 0;
  const depth = cs ? parseFloat(cs.getPropertyValue('--depth')) || 0 : 0;
  return { rect: board.getBoundingClientRect(), w: board.offsetWidth, h: board.offsetHeight, tilt, depth };
}

export function bindBoardInput(
  slots,
  { session, canPlay, currentTask, onSelect, onDragStart, move, details, notice, nudge, pickSound }
) {
  let selected = -1,
    selectedId,
    previewIndex = -1;
  let drag = null,
    holdTimer,
    quickPress;

  function clearTarget() {
    slots[previewIndex]?.classList.remove('target', 'invalid');
    previewIndex = -1;
    $('reticle').hidden = true;
  }
  // 移牌和撤销后会立即重绘全盘，只清除选择，避免重复刷新。
  function setSelection(index) {
    selected = index;
    selectedId = index >= 0 ? session().game.s.slots[index]?.id : undefined;
    clearTarget();
  }
  function select(i) {
    setSelection(i);
    if (i >= 0) $('notice').hidden = true;
    onSelect();
  }
  function preview(i) {
    const { game, scene, profile } = session();
    if (i === previewIndex) return;
    clearTarget();
    previewIndex = i;
    let valid = false,
      verb = '松开取消',
      destination = i;
    const u = game.s.slots[selected],
      to = game.s.slots[i];
    if (i >= 0 && i !== selected && u) {
      const step = currentTask();
      const offTarget = step && step.to !== i;
      const { from, to: dest } = game.cardAction(selected, i);
      const result = offTarget ? { error: true } : game.probe(from, dest);
      valid = !result.error;
      slots[i].classList.add('target');
      slots[i].classList.toggle('invalid', !valid);
      if (result.type === 'merge') destination = dest;
      if (destination < FIELD) {
        const r = $('reticle');
        r.hidden = false;
        r.classList.toggle('bad', !valid);
        r.style.transform = `translate(${col(destination) * 100}%,${row(destination) * 100}%)`;
      }
      verb = valid
        ? {
            swap: '换出「' + to?.k + '」',
            move: i === STASH ? '保留此牌' : '放置',
            merge: '升至 ' + (u.lv + 1) + ' 星',
            dig: result.extra
              ? '开营 ' + (1 + result.extra.length) + ' 格'
              : result.built
                ? '筑高台'
                : '开' + (terrain[game.s.ground[i]]?.title || '地'),
            copy: '复制「' + to?.k + '」',
          }[result.type]
        : offTarget
          ? '移到亮格'
          : to?.stele
            ? '古碑固定'
            : game.road.has(i)
              ? '道路禁放'
              : game.s.ground[i] === 'rock'
                ? '山石禁放'
                : i < FIELD && !game.s.open[i]
                  ? '需要铲子'
                  : '不可放置';
      if (result.type === 'merge') {
        if (dest === selected) verb = '吸入升至 ' + (u.lv + 1) + ' 星';
        else if (dest >= FIELD && selected < FIELD) verb = '撤回合星';
        verb = harmonyShift(game, result, true) || verb;
      }
      scene.preview(game.previewTowers(result, profile.book.heroes), result.after);
    } else scene.preview(game.byCell[selected]);
    if (drag?.moved) {
      $('ghost').classList.toggle('bad', !valid);
      const place = i < 0 || i === selected ? '移到目标格' : placeName(destination);
      set('dropVerb', verb);
      set('dropPlace', place);
    }
  }
  function targetAllowed(i) {
    const step = currentTask();
    if (!step || i === step.from || (i === step.to && selected === step.from)) return true;
    nudge();
    return false;
  }
  function clickSlot(i) {
    const { game } = session();
    if (!targetAllowed(i)) return;
    if (game.road.has(i)) {
      if (selected < 0 && roadLabel(game, i)) details(i);
      else select(-1);
      return;
    }
    const u = game.s.slots[i];
    if (selected === i) {
      select(-1);
      return;
    }
    if (selected >= 0) {
      const action = game.cardAction(selected, i);
      move(action.from, action.to);
      return;
    }
    if (u?.stele) {
      if (game.mergeActions(i).length) {
        pickSound();
        select(i);
        return;
      }
      details(i);
      return;
    }
    if (game.threatened(i)) {
      const target = game.dodgeTarget(i);
      if (target >= 0) {
        move(i, target);
        notice('闪避到安全格', 800);
        return;
      }
      select(i);
      pickSound();
      return;
    }
    if (u) {
      pickSound();
      select(i);
    } else if (i === STASH) notice('可留一张牌，换牌不会替换它');
    else if (i >= FIELD) notice('点击「换五张」补充兵营');
    else if (game.s.ground[i]) details(i);
    else if (game.s.open[i]) notice('先点牌，再点空位');
    else notice('抽到「铲」后可开格');
  }
  function bounds() {
    return { board: boardView(), hand: slots.slice(FIELD).map((n) => n.getBoundingClientRect()) };
  }
  function hit(x, y, rects, moving = false) {
    const view = rects.board;
    const { cx, cy } = unproject(x, y, view);
    const dx = (view.w || view.rect.width) / COLS;
    if (
      moving &&
      previewIndex >= 0 &&
      previewIndex < FIELD &&
      !slots[previewIndex].classList.contains('invalid')
    ) {
      const c = point(previewIndex);
      if (Math.abs(cx - c.x) <= 0.61 && Math.abs(cy - c.y) <= 0.61) return previewIndex;
    }
    if (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS) return cell(Math.floor(cx), Math.floor(cy));
    const pad = moving ? Math.min(5, dx * 0.1) : 0;
    for (let i = FIELD; i < SIZE; i++) {
      const b = rects.hand[i - FIELD];
      if (x >= b.left - pad && x < b.right + pad && y >= b.top - pad && y < b.bottom + pad) return i;
    }
    return -1;
  }
  const holdDelay = 550;
  function down(e) {
    const { game } = session();
    if (e.target.closest('#capital')) return;
    if (!canPlay() || drag || !e.isPrimary || e.button !== 0) return;
    const rects = bounds(),
      i = hit(e.clientX, e.clientY, rects);
    if (i < 0 || !targetAllowed(i)) return;
    e.preventDefault();
    drag = {
      id: e.pointerId,
      i,
      x: e.clientX,
      y: e.clientY,
      moved: false,
      source: game.s.slots[i]?.id,
      threshold: e.pointerType === 'mouse' ? 6 : 10,
      node: e.currentTarget,
      rects,
    };
    drag.node.setPointerCapture(e.pointerId);
    slots[i].classList.add('pressing');
    if (currentTask()) return;
    holdTimer = setTimeout(() => {
      if (!drag || drag.moved) return;
      cancelPointer();
      select(-1);
      details(i);
    }, holdDelay);
  }
  function pointing(e) {
    const { game, scene } = session();
    if (!drag || drag.id !== e.pointerId) return;
    const x = e.clientX,
      y = e.clientY;
    const u = game.s.slots[drag.i];
    if (!drag.moved) {
      if (Math.hypot(x - drag.x, y - drag.y) < drag.threshold) return;
      clearTimeout(holdTimer);
      slots[drag.i].classList.remove('pressing');
      if (u?.stele) {
        cancelPointer();
        notice('古碑不能移动，拖入同字同星牌可升星');
        return;
      }
      drag.moved = true;
      onDragStart?.();
      if (!u) return;
      select(drag.i);
      const ghost = $('ghost');
      ghost.innerHTML = `<span class="lifted">${face(u)}</span><span class="drop-info"><b id="dropVerb">松开取消</b><small id="dropPlace">移到目标格</small></span>`;
      ghost.classList.add('bad');
      ghost.hidden = false;
    }
    if (!u) return;
    const offset = Math.max(79, Math.min(110, scene.p * 1.56));
    const px = Math.max(77, Math.min(innerWidth - 77, x));
    const py = y < offset + 44 ? y + offset : y - offset;
    $('ghost').style.transform = `translate3d(${px}px,${py}px,0) translate(-50%,-50%)`;
    preview(hit(x, y, drag.rects, true));
  }
  function cancelPointer() {
    clearTimeout(holdTimer);
    if (!drag) return;
    const d = drag;
    drag = null;
    slots[d.i].classList.remove('pressing');
    if (d.node.hasPointerCapture(d.id)) d.node.releasePointerCapture(d.id);
    $('ghost').hidden = true;
    if (d.moved) {
      select(-1);
    } else clearTarget();
  }
  function up(e) {
    const { game } = session();
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag,
      i = hit(e.clientX, e.clientY, d.rects, d.moved);
    cancelPointer();
    if (d.moved) {
      if (i < 0 || i === d.i || !d.source || game.s.slots[d.i]?.id !== d.source) return;
      const action = game.cardAction(d.i, i);
      move(action.from, action.to);
    } else if (i === d.i || Math.hypot(e.clientX - d.x, e.clientY - d.y) < d.threshold) {
      clickSlot(d.i);
    }
  }
  function bindSlots() {
    for (let i = 0; i < SIZE; i++) {
      const n = document.createElement('button');
      n.type = 'button';
      n.className = 'slot';
      n.dataset.index = i;
      if (i < FIELD) {
        n.style.gridRow = row(i) + 1;
        n.style.gridColumn = col(i) + 1;
      }
      n.addEventListener('click', (e) => {
        if (!e.detail && !e.pointerType && canPlay()) clickSlot(i);
      });
      const finishAnimation = (e) => {
        const cls = {
          combine: 'flash',
          bounce: 'bounce',
          shoot: 'shoot',
          paperPress: 'pressed',
          weld: 'welding',
          glint: 'glint',
        }[e.animationName];
        if (cls) n.classList.remove(cls);
      };
      n.addEventListener('animationend', finishAnimation);
      n.addEventListener('animationcancel', finishAnimation);
      $(i < FIELD ? 'land' : 'bench').append(n);
      slots.push(n);
    }
    for (const id of ['board', 'bench']) {
      const n = $(id);
      n.addEventListener('pointerdown', down);
      n.addEventListener('pointermove', pointing);
      n.addEventListener('pointerup', up);
      n.addEventListener('pointercancel', (e) => {
        if (drag?.id === e.pointerId) cancelPointer();
      });
      n.addEventListener('lostpointercapture', (e) => {
        if (drag?.id === e.pointerId) cancelPointer();
      });
      n.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }
  // 从按下到抬手，敌将可能刚好锁格或解锁。只有目标和牌都没变，才执行当时看到的动作。
  function quickIntent(button) {
    const { game } = session();
    if (
      !button ||
      !canPlay() ||
      drag ||
      $('quick').hidden ||
      button.hidden ||
      button.disabled ||
      !game.active ||
      currentTask() ||
      !selectedId ||
      game.s.slots[selected]?.id !== selectedId
    )
      return null;
    const { slots } = game.s;
    const choice = game.mergeActions(selected)[0];
    if (!choice || choice.to !== Number(button.dataset.to) || choice.from !== Number(button.dataset.from))
      return null;
    const { from, to } = choice;
    return {
      from,
      to,
      key: [button.id, selected, selectedId, from, slots[from].id, to, slots[to].id].join('/'),
    };
  }
  $('quick').addEventListener('pointerdown', (e) => {
    quickPress = e.isPrimary && e.button === 0 ? quickIntent(e.target.closest('button')) : null;
  });
  $('quick').addEventListener('pointercancel', () => {
    quickPress = null;
  });
  $('quick').addEventListener('click', (e) => {
    const intent = quickIntent(e.target.closest('button')),
      pressed = quickPress;
    quickPress = null;
    if (!intent) return;
    if (e.detail && pressed?.key !== intent.key) {
      notice('目标已变，请重新确认');
      return;
    }
    move(intent.from, intent.to);
  });

  bindSlots();
  function refreshPreview() {
    if (!drag?.moved) return;
    const target = previewIndex;
    clearTarget();
    preview(target);
  }
  function checkSource() {
    const { game } = session();
    if (drag && game.s.slots[drag.i]?.id !== drag.source) cancelPointer();
    if (game.s.slots[selected]?.id !== selectedId) select(-1);
  }
  return {
    get selected() {
      return selected;
    },
    get pressed() {
      return !!drag;
    },
    get dragging() {
      return !!drag?.moved;
    },
    get aiming() {
      return !!(drag?.moved && session().game.s.slots[drag.i]);
    },
    select,
    clearSelection: () => setSelection(-1),
    cancel: cancelPointer,
    checkSource,
    refreshPreview,
  };
}
