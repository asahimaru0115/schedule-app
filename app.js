'use strict';

/* ===== 設定 ===== */
const STORAGE_KEY = 'schedule-app-events';
const COLORS = [
  { key: 'red',    name: '赤',     hex: '#f0706d' },
  { key: 'orange', name: '橙',     hex: '#eea25e' },
  { key: 'green',  name: '緑',     hex: '#5cc08a' },
  { key: 'blue',   name: '青',     hex: '#6d9dff' },
  { key: 'purple', name: '紫',     hex: '#a98bf5' },
  { key: 'gray',   name: 'グレー', hex: '#8e8e96' },
];
const COLOR_HEX = Object.fromEntries(COLORS.map(c => [c.key, c.hex]));
const DEFAULT_COLOR = 'blue';
const WEEK = ['日', '月', '火', '水', '木', '金', '土'];
const REPEAT_LABEL = { weekly: '毎週', monthly: '毎月' };
const SWIPE_MIN = 50;      // 左右スワイプ（月）の最小距離 px
const DOUBLE_TAP_MS = 280; // この時間内に同じ日付を2回押すとダブルタップ
const WEEK_FULL = ['日曜日', '月曜日', '火曜日', '水曜日', '木曜日', '金曜日', '土曜日'];

/* ===== 要素 ===== */
const $ = id => document.getElementById(id);
const el = {
  app: $('app'),
  yearLabel: $('yearLabel'),
  monthLabel: $('monthLabel'),
  prevBtn: $('prevBtn'),
  nextBtn: $('nextBtn'),
  todayBtn: $('todayBtn'),
  days: $('days'),
  calendar: $('calendar'),
  dayLabel: $('dayLabel'),
  dowLabel: $('dowLabel'),
  dayPanel: $('dayPanel'),
  hint: $('hint'),
  holLabel: $('holLabel'),
  eventList: $('eventList'),
  emptyMsg: $('emptyMsg'),
  addBtn: $('addBtn'),
  sheetOverlay: $('sheetOverlay'),
  form: $('eventForm'),
  sheetTitle: $('sheetTitle'),
  fTitle: $('fTitle'),
  titleError: $('titleError'),
  fDate: $('fDate'),
  fDateText: $('fDateText'),
  fTime: $('fTime'),
  fTimeText: $('fTimeText'),
  clearTime: $('clearTime'),
  fColors: $('fColors'),
  fRepeat: $('fRepeat'),
  untilField: $('untilField'),
  fUntil: $('fUntil'),
  fUntilText: $('fUntilText'),
  clearUntil: $('clearUntil'),
  untilError: $('untilError'),
  fMemo: $('fMemo'),
  deleteBtn: $('deleteBtn'),
  cancelBtn: $('cancelBtn'),
  dialogOverlay: $('dialogOverlay'),
  dialogMsg: $('dialogMsg'),
  dialogActions: $('dialogActions'),
};

/* ===== 日付ユーティリティ（日付は "YYYY-MM-DD" 文字列で扱う） ===== */
const pad = n => String(n).padStart(2, '0');
const toStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const todayStr = () => toStr(new Date());
const dayNumber = s => {
  const [y, m, d] = s.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 864e5);
};

/* ===== 日本の祝日（国民の祝日に関する法律に沿って計算） ===== */
const holidayCache = {};
function holidaysOf(y) {
  if (holidayCache[y]) return holidayCache[y];
  const map = new Map();
  const add = (m, d, name) => map.set(`${y}-${pad(m)}-${pad(d)}`, name);
  const nthMonday = (m, n) => {
    const first = new Date(y, m - 1, 1).getDay();
    return 1 + ((8 - first) % 7) + (n - 1) * 7;
  };
  const base = y - 1980;
  const shunbun = Math.floor(20.8431 + 0.242194 * base - Math.floor(base / 4));
  const shubun = Math.floor(23.2488 + 0.242194 * base - Math.floor(base / 4));

  add(1, 1, '元日');
  add(1, nthMonday(1, 2), '成人の日');
  add(2, 11, '建国記念の日');
  if (y >= 2020) add(2, 23, '天皇誕生日');
  add(3, shunbun, '春分の日');
  add(4, 29, '昭和の日');
  add(5, 3, '憲法記念日');
  add(5, 4, 'みどりの日');
  add(5, 5, 'こどもの日');
  // 東京オリンピックの年は特例で日付が移動
  if (y === 2020) { add(7, 23, '海の日'); add(7, 24, 'スポーツの日'); add(8, 10, '山の日'); }
  else if (y === 2021) { add(7, 22, '海の日'); add(7, 23, 'スポーツの日'); add(8, 8, '山の日'); }
  else { add(7, nthMonday(7, 3), '海の日'); add(8, 11, '山の日'); add(10, nthMonday(10, 2), 'スポーツの日'); }
  add(9, nthMonday(9, 3), '敬老の日');
  add(9, shubun, '秋分の日');
  add(11, 3, '文化の日');
  add(11, 23, '勤労感謝の日');

  // 国民の休日：祝日に挟まれた平日
  for (const ds of [...map.keys()]) {
    const mid = parse(ds); mid.setDate(mid.getDate() + 1);
    const next = parse(ds); next.setDate(next.getDate() + 2);
    const midStr = toStr(mid);
    if (!map.has(midStr) && map.has(toStr(next)) && mid.getDay() !== 0) map.set(midStr, '国民の休日');
  }
  // 振替休日：祝日が日曜なら、その後の祝日でない最初の日
  for (const ds of [...map.keys()].sort()) {
    const d = parse(ds);
    if (d.getDay() !== 0) continue;
    do { d.setDate(d.getDate() + 1); } while (map.has(toStr(d)));
    map.set(toStr(d), '振替休日');
  }
  holidayCache[y] = map;
  return map;
}
function holidayName(ds) {
  return holidaysOf(Number(ds.slice(0, 4))).get(ds) || '';
}

/* ===== 状態 ===== */
let events = load();
let viewYear = 0;
let viewMonth = 0; // 0 = 1月
let selected = todayStr();
let mode = 'month'; // 'month' = 1か月全体 / 'day' = 選んだ日の詳細
let editing = null; // { ev, occ } 編集中の予定と、押した日付
let formColor = DEFAULT_COLOR;
let formRepeat = 'none';

/* ===== 保存・読み込み ===== */
function load() {
  try {
    const arr = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}
function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(events));
  } catch (e) {
    showDialog('保存できませんでした。\nスマホの空き容量を確認してください。', [{ label: 'OK', cls: 'primary' }]);
  }
}
function newId() {
  return Date.now().toString() + Math.floor(Math.random() * 1000).toString().padStart(3, '0');
}

/* ===== 予定の判定 ===== */
function occursOn(ev, ds) {
  if (!ev.repeat || ev.repeat === 'none') return ev.date === ds;
  if (ds < ev.date) return false;
  if (ev.repeatUntil && ds > ev.repeatUntil) return false;
  if (ev.skipDates && ev.skipDates.includes(ds)) return false;
  if (ev.repeat === 'weekly') return (dayNumber(ds) - dayNumber(ev.date)) % 7 === 0;
  // 毎月：同じ「日」だけ一致。31日などその月に無い日は表示しない
  if (ev.repeat === 'monthly') return ds.slice(8) === ev.date.slice(8);
  return false;
}
function eventsOn(ds) {
  return events
    .filter(ev => occursOn(ev, ds))
    .sort((a, b) => {
      const ta = a.time || '';
      const tb = b.time || '';
      if (ta !== tb) return ta < tb ? -1 : 1; // 終日（空）が先、次に時刻順
      return a.title.localeCompare(b.title, 'ja');
    });
}

/* ===== 描画 ===== */
const CHIP_H = 16;  // 予定1行の高さ（style.css の .chip と合わせる）
const CHIP_GAP = 2;

function renderCalendar() {
  el.yearLabel.textContent = viewYear;
  el.monthLabel.textContent = `${viewMonth + 1}月`;

  const first = new Date(viewYear, viewMonth, 1);
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const rows = Math.ceil((first.getDay() + daysInMonth) / 7);
  el.days.style.setProperty('--rows', rows);
  const today = todayStr();
  const cells = [];
  const frag = document.createDocumentFragment();

  for (let w = 0; w < rows; w++) {
    const week = document.createElement('div');
    week.className = 'week';
    for (let i = 0; i < 7; i++) {
      const d = new Date(viewYear, viewMonth, 1 - first.getDay() + w * 7 + i);
      const ds = toStr(d);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'day';
      btn.dataset.date = ds;
      if (d.getMonth() !== viewMonth) btn.classList.add('other');
      if (d.getDay() === 0) btn.classList.add('sun');
      if (d.getDay() === 6) btn.classList.add('sat');
      if (ds === today) btn.classList.add('today');
      if (mode === 'day' && ds === selected) btn.classList.add('selected');
      const hol = holidayName(ds);
      if (hol) btn.classList.add('holiday');

      const list = eventsOn(ds);
      btn.setAttribute('aria-label',
        `${d.getMonth() + 1}月${d.getDate()}日` + (hol ? `、${hol}` : '') + (list.length ? `、予定${list.length}件` : ''));

      const num = document.createElement('span');
      num.className = 'num';
      num.textContent = d.getDate();

      // 詳細表示中の小さいカレンダー用：色付きの点
      const dots = document.createElement('span');
      dots.className = 'dots';
      list.slice(0, 3).forEach(ev => {
        const dot = document.createElement('span');
        dot.className = 'dot';
        dot.style.background = COLOR_HEX[ev.color] || COLOR_HEX[DEFAULT_COLOR];
        dots.appendChild(dot);
      });

      // 1か月表示用：祝日と予定のタイトル（入る数はあとで計算）
      const chips = document.createElement('span');
      chips.className = 'chips';

      btn.append(num, dots, chips);
      week.appendChild(btn);
      cells.push({ chips, hol, list });
    }
    frag.appendChild(week);
  }
  el.days.replaceChildren(frag);
  if (mode === 'month') fillChips(cells);
}

// マスの高さに入るだけ予定を並べ、入りきらない分は「+2」のようにまとめる
function fillChips(cells) {
  if (!cells.length) return;
  const height = cells[0].chips.clientHeight;
  const capacity = Math.max(1, Math.floor((height + CHIP_GAP) / (CHIP_H + CHIP_GAP)));

  cells.forEach(({ chips, hol, list }) => {
    const items = [];
    if (hol) items.push({ hol });
    list.forEach(ev => items.push({ ev }));
    const shown = items.length > capacity ? capacity - 1 : items.length;

    items.slice(0, shown).forEach(item => {
      const span = document.createElement('span');
      if (item.hol) {
        span.className = 'hol';
        span.textContent = item.hol;
      } else {
        span.className = 'chip';
        span.style.setProperty('--c', COLOR_HEX[item.ev.color] || COLOR_HEX[DEFAULT_COLOR]);
        span.textContent = item.ev.title;
      }
      chips.appendChild(span);
    });
    if (shown < items.length) {
      const more = document.createElement('span');
      more.className = 'more';
      more.textContent = `+${items.length - shown}`;
      chips.appendChild(more);
    }
  });
}

function renderDay() {
  const d = parse(selected);
  el.dayLabel.textContent = `${d.getMonth() + 1}月${d.getDate()}日`;
  el.dowLabel.textContent = WEEK_FULL[d.getDay()];
  const hol = holidayName(selected);
  el.holLabel.textContent = hol;
  el.holLabel.hidden = !hol;

  const list = eventsOn(selected);
  const items = list.map(ev => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'event-item';
    btn.style.setProperty('--c', COLOR_HEX[ev.color] || COLOR_HEX[DEFAULT_COLOR]);
    btn.addEventListener('click', () => openForm(ev, selected));

    const bar = document.createElement('span');
    bar.className = 'bar';

    const time = document.createElement('span');
    time.className = 'ev-time';
    time.textContent = ev.time || '終日';

    const body = document.createElement('span');
    body.className = 'ev-body';
    const title = document.createElement('div');
    title.className = 'ev-title';
    title.textContent = ev.title;
    body.appendChild(title);
    if (REPEAT_LABEL[ev.repeat] || ev.memo) {
      const sub = document.createElement('div');
      sub.className = 'ev-sub';
      if (REPEAT_LABEL[ev.repeat]) {
        const rep = document.createElement('span');
        rep.className = 'ev-repeat';
        rep.textContent = '↻ ' + REPEAT_LABEL[ev.repeat];
        sub.appendChild(rep);
      }
      if (ev.memo) {
        const memo = document.createElement('span');
        memo.className = 'ev-memo';
        memo.textContent = ev.memo.split('\n')[0];
        sub.appendChild(memo);
      }
      body.appendChild(sub);
    }

    btn.append(time, bar, body);
    li.appendChild(btn);
    return li;
  });
  el.eventList.replaceChildren(...items);
  el.emptyMsg.hidden = list.length > 0;
}

function render() {
  renderCalendar();
  if (mode === 'day') renderDay();
  el.hint.hidden = !(mode === 'month' && events.length === 0);
}

/* ===== 表示の切り替え（1か月全体 ⇔ 日の詳細） ===== */
function setMode(next) {
  mode = next;
  el.app.classList.toggle('day-mode', mode === 'day');
  render();
}
function openDetail(ds) {
  selected = ds;
  const d = parse(ds);
  if (d.getFullYear() !== viewYear || d.getMonth() !== viewMonth) showMonthOf(ds);
  setMode('day');
  el.dayPanel.scrollTop = 0;
  // Androidの「戻る」で1か月表示に戻れるようにする
  try { history.pushState({ detail: true }, ''); } catch (e) { /* 何もしない */ }
}
function closeDetail() {
  if (history.state && history.state.detail) history.back(); // popstate で1か月表示に戻る
  else setMode('month');
}

/* ===== 月の移動 ===== */
function showMonthOf(ds) {
  const d = parse(ds);
  viewYear = d.getFullYear();
  viewMonth = d.getMonth();
}
function changeMonth(delta) {
  const d = new Date(viewYear, viewMonth + delta, 1);
  viewYear = d.getFullYear();
  viewMonth = d.getMonth();
  if (mode === 'day') closeDetail();
  render();
}

el.prevBtn.addEventListener('click', () => changeMonth(-1));
el.nextBtn.addEventListener('click', () => changeMonth(1));
el.todayBtn.addEventListener('click', () => {
  showMonthOf(todayStr());
  if (mode === 'day') selected = todayStr();
  render();
});

/* 日付のタップ
   1回：1か月表示 → その日の詳細／詳細表示中 → 1か月表示に戻る
   2回（ダブルタップ）：その日の予定追加画面 */
let tapTimer = null;
let tapDate = null;
el.days.addEventListener('click', e => {
  const btn = e.target.closest('.day');
  if (!btn) return;
  const ds = btn.dataset.date;
  if (tapTimer && tapDate === ds) {
    clearTimeout(tapTimer);
    tapTimer = null;
    openForm(null, ds);
    return;
  }
  if (tapTimer) clearTimeout(tapTimer);
  tapDate = ds;
  tapTimer = setTimeout(() => {
    tapTimer = null;
    if (mode === 'day') closeDetail();
    else openDetail(ds);
  }, DOUBLE_TAP_MS);
});

// 左右スワイプで月を切り替え
let touchX = null;
let touchY = null;
el.app.addEventListener('touchstart', e => {
  touchX = e.touches[0].clientX;
  touchY = e.touches[0].clientY;
}, { passive: true });
el.app.addEventListener('touchend', e => {
  if (touchX === null) return;
  const dx = e.changedTouches[0].clientX - touchX;
  const dy = e.changedTouches[0].clientY - touchY;
  touchX = touchY = null;
  if (Math.abs(dx) >= SWIPE_MIN && Math.abs(dx) > Math.abs(dy) * 1.2) {
    changeMonth(dx < 0 ? 1 : -1);
  }
}, { passive: true });

// 詳細パネルを下へスワイプすると1か月表示に戻る
const PANEL_CLOSE_DY = 70; // これ以上下へ引いたら閉じる px
let panelStartY = null;
let panelStartX = 0;
let panelDy = 0;
el.dayPanel.addEventListener('touchstart', e => {
  // 予定一覧をスクロールしている途中（一番上でない）なら、閉じる操作にはしない
  if (el.dayPanel.scrollTop > 0) { panelStartY = null; return; }
  panelStartY = e.touches[0].clientY;
  panelStartX = e.touches[0].clientX;
  panelDy = 0;
  el.dayPanel.style.transition = 'none';
}, { passive: true });
el.dayPanel.addEventListener('touchmove', e => {
  if (panelStartY === null) return;
  const dy = e.touches[0].clientY - panelStartY;
  const dx = e.touches[0].clientX - panelStartX;
  if (dy <= 0 || Math.abs(dx) > dy) { panelDy = 0; el.dayPanel.style.transform = ''; return; }
  panelDy = dy;
  el.dayPanel.style.transform = `translateY(${dy}px)`; // 指に合わせてパネルが下がる
}, { passive: true });
el.dayPanel.addEventListener('touchend', () => {
  if (panelStartY === null) return;
  panelStartY = null;
  el.dayPanel.style.transition = 'transform .2s cubic-bezier(.2, .7, .2, 1)';
  if (panelDy >= PANEL_CLOSE_DY) {
    el.dayPanel.style.transform = 'translateY(100%)';
    setTimeout(() => {
      el.dayPanel.style.transition = '';
      el.dayPanel.style.transform = '';
      closeDetail();
    }, 200);
  } else {
    el.dayPanel.style.transform = '';
  }
  panelDy = 0;
});

// 画面の大きさが変わったら、マスに入る予定の数を計算し直す
let resizeRaf = 0;
window.addEventListener('resize', () => {
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(renderCalendar);
});

/* ===== フォーム（下からせり上がるシート） ===== */
COLORS.forEach(c => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'swatch';
  b.dataset.value = c.key;
  b.style.setProperty('--c', c.hex);
  b.setAttribute('aria-label', c.name);
  b.addEventListener('click', () => setColor(c.key));
  el.fColors.appendChild(b);
});
function setColor(key) {
  formColor = key;
  el.fColors.querySelectorAll('.swatch').forEach(b =>
    b.setAttribute('aria-pressed', String(b.dataset.value === key)));
}
function setRepeat(value) {
  formRepeat = value;
  el.fRepeat.querySelectorAll('button').forEach(b =>
    b.setAttribute('aria-pressed', String(b.dataset.value === value)));
  el.untilField.hidden = value === 'none';
  el.untilError.hidden = true;
}
el.fRepeat.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) setRepeat(b.dataset.value);
});
/* 日付・時刻の表示（曜日つき） */
function formatDateJa(ds) {
  const d = parse(ds);
  const y = d.getFullYear() !== new Date().getFullYear() ? `${d.getFullYear()}年` : '';
  return `${y}${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）`;
}
function updatePickers() {
  el.fDateText.textContent = el.fDate.value ? formatDateJa(el.fDate.value) : '';
  el.fTimeText.textContent = el.fTime.value || '終日';
  el.fTimeText.classList.toggle('placeholder', !el.fTime.value);
  el.clearTime.hidden = !el.fTime.value;
  el.fUntilText.textContent = el.fUntil.value ? formatDateJa(el.fUntil.value) + 'まで' : '設定しない（ずっと）';
  el.fUntilText.classList.toggle('placeholder', !el.fUntil.value);
  el.clearUntil.hidden = !el.fUntil.value;
}
[el.fDate, el.fTime, el.fUntil].forEach(input => {
  input.addEventListener('input', () => { el.untilError.hidden = true; updatePickers(); });
  input.addEventListener('change', updatePickers);
  // PCブラウザでも入力欄のどこを押してもピッカーが開くようにする
  input.addEventListener('click', () => { try { input.showPicker(); } catch (e) { /* 未対応なら何もしない */ } });
});
el.clearTime.addEventListener('click', () => { el.fTime.value = ''; updatePickers(); });
el.clearUntil.addEventListener('click', () => { el.fUntil.value = ''; updatePickers(); });
el.fTitle.addEventListener('input', () => { el.titleError.hidden = true; });

function openForm(ev = null, occ = selected) {
  editing = ev ? { ev, occ } : null;
  el.sheetTitle.hidden = !!ev; // 編集時は見出しを出さない
  el.fTitle.value = ev ? ev.title : '';
  el.fDate.value = occ;
  el.fTime.value = ev ? (ev.time || '') : '';
  el.fUntil.value = ev ? (ev.repeatUntil || '') : '';
  el.fMemo.value = ev ? (ev.memo || '') : '';
  setColor(ev ? (ev.color || DEFAULT_COLOR) : DEFAULT_COLOR);
  setRepeat(ev ? (ev.repeat || 'none') : 'none');
  updatePickers();
  el.titleError.hidden = true;
  el.deleteBtn.hidden = !ev;

  el.sheetOverlay.hidden = false;
  document.body.classList.add('locked');
  requestAnimationFrame(() => el.sheetOverlay.classList.add('open'));
  if (!ev) setTimeout(() => el.fTitle.focus(), 50);

  // Androidの「戻る」でシートだけ閉じられるようにする
  try { history.pushState({ sheet: true }, ''); } catch (e) { /* 何もしない */ }
}

function hideSheet() {
  el.sheetOverlay.classList.remove('open');
  el.sheetOverlay.classList.add('closing');
  document.body.classList.remove('locked');
  document.activeElement && document.activeElement.blur();
  setTimeout(() => {
    if (!el.sheetOverlay.classList.contains('open')) el.sheetOverlay.hidden = true;
    el.sheetOverlay.classList.remove('closing');
  }, 220);
  editing = null;
}

function closeForm() {
  if (history.state && history.state.sheet) history.back(); // popstate で hideSheet が呼ばれる
  else hideSheet();
}

window.addEventListener('popstate', () => {
  hideDialog();
  if (!el.sheetOverlay.hidden && !el.sheetOverlay.classList.contains('closing')) {
    hideSheet();
    return;
  }
  if (mode === 'day' && !(history.state && history.state.detail)) setMode('month');
});

el.cancelBtn.addEventListener('click', closeForm);
el.sheetOverlay.addEventListener('click', e => {
  if (e.target === el.sheetOverlay) closeForm();
});

function readForm() {
  return {
    title: el.fTitle.value.trim(),
    date: el.fDate.value || selected,
    time: el.fTime.value,
    color: formColor,
    repeat: formRepeat,
    repeatUntil: formRepeat === 'none' ? '' : el.fUntil.value,
    memo: el.fMemo.value.trim(),
  };
}

function validate(data) {
  if (!data.title) {
    el.titleError.hidden = false;
    el.fTitle.focus();
    return false;
  }
  if (data.repeatUntil && data.repeatUntil < data.date) {
    el.untilError.hidden = false;
    return false;
  }
  return true;
}

function finish(showDate) {
  save();
  closeForm();
  if (mode === 'day') selected = showDate;
  showMonthOf(showDate);
  render();
}

el.form.addEventListener('submit', e => {
  e.preventDefault();
  const data = readForm();
  if (!validate(data)) return;
  const now = new Date().toISOString();

  // 新規
  if (!editing) {
    events.push({ id: newId(), ...data, skipDates: [], updatedAt: now });
    finish(data.date);
    return;
  }

  const { ev, occ } = editing;

  // 繰り返しでない予定の編集
  if (!ev.repeat || ev.repeat === 'none') {
    Object.assign(ev, data, { skipDates: [], updatedAt: now });
    finish(data.date);
    return;
  }

  // 繰り返し予定の編集：「この日だけ」か「すべて」を選ぶ
  showDialog('繰り返し予定を変更します。\nどの予定を変更しますか？', [
    {
      label: 'この日だけ',
      cls: 'primary',
      action: () => {
        ev.skipDates = [...(ev.skipDates || []), occ];
        ev.updatedAt = now;
        events.push({ id: newId(), ...data, repeat: 'none', repeatUntil: '', skipDates: [], updatedAt: now });
        finish(data.date);
      },
    },
    {
      label: 'すべて',
      action: () => {
        // 日付を変えていなければ開始日はそのまま。変えた場合はその日を新しい開始日にする
        const start = data.date === occ ? ev.date : data.date;
        Object.assign(ev, data, { date: start, updatedAt: now });
        if (ev.repeatUntil && ev.repeatUntil < ev.date) ev.repeatUntil = '';
        finish(data.date);
      },
    },
    { label: 'キャンセル' },
  ]);
});

el.deleteBtn.addEventListener('click', () => {
  if (!editing) return;
  const { ev, occ } = editing;
  const removeAll = () => {
    events = events.filter(x => x.id !== ev.id);
    finish(occ);
  };

  if (!ev.repeat || ev.repeat === 'none') {
    showDialog(`「${ev.title}」を削除しますか？`, [
      { label: '削除する', cls: 'danger-fill', action: removeAll },
      { label: 'キャンセル' },
    ]);
    return;
  }

  showDialog(`繰り返し予定「${ev.title}」を削除します。\nどの予定を削除しますか？`, [
    {
      label: 'この日だけ',
      cls: 'danger-fill',
      action: () => {
        ev.skipDates = [...(ev.skipDates || []), occ];
        ev.updatedAt = new Date().toISOString();
        finish(occ);
      },
    },
    { label: 'すべて', cls: 'danger', action: removeAll },
    { label: 'キャンセル' },
  ]);
});

/* ===== 確認ダイアログ ===== */
function showDialog(message, buttons) {
  el.dialogMsg.textContent = message;
  el.dialogActions.replaceChildren(...buttons.map(b => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn' + (b.cls ? ' ' + b.cls : '');
    btn.textContent = b.label;
    btn.addEventListener('click', () => {
      hideDialog();
      if (b.action) b.action();
    });
    return btn;
  }));
  el.dialogOverlay.hidden = false;
  requestAnimationFrame(() => el.dialogOverlay.classList.add('open'));
}
function hideDialog() {
  el.dialogOverlay.classList.remove('open');
  el.dialogOverlay.hidden = true;
}
el.dialogOverlay.addEventListener('click', e => {
  if (e.target === el.dialogOverlay) hideDialog();
});

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!el.dialogOverlay.hidden) hideDialog();
  else if (!el.sheetOverlay.hidden) closeForm();
});

/* ===== 起動 ===== */
el.addBtn.addEventListener('click', () => openForm(null, selected));

// 日付が変わった後にアプリへ戻ったとき「今日」の表示を更新する
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderCalendar();
});

showMonthOf(selected);
render();

// オフラインでも開けるようにする（GitHub Pages などで公開したとき有効）
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* 使えない環境では何もしない */ });
  });
}
