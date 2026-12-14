// ui.js — общий каркас: иконки и боковое меню. Подключается первым на обеих страницах.
// ── журнал ошибок: ошибки JavaScript и предупреждения синхронизации ──
// на этом компьютере (localStorage, последние 60) и на сервере (таблица errlog) — их видит владелец в кабинете owner.html
const UI_ERR_K = (window.CAMP && CAMP.demo ? 'demo-' : '') + 'adr-err';   // демо — свой журнал ошибок
function uiErrPush(kind, msg, src) {
  try {
    const L = JSON.parse(localStorage.getItem(UI_ERR_K) || '[]');
    const m = String(msg || '').slice(0, 400), last = L[0];
    if (last && last.m === m && Date.now() - Date.parse(last.at) < 60000) { last.n = (last.n || 1) + 1; last.at = new Date().toISOString(); }
    else {
      L.unshift({ at: new Date().toISOString(), k: kind, m, s: String(src || '').slice(0, 160), p: document.body?.dataset.page === 'enc' ? 'Enclosement' : (location.hash.slice(1) || 'dashboard') });
      if (window.sbErrSend) window.sbErrSend(L[0]);       // повтор той же ошибки в течение минуты — только счётчик здесь
    }
    localStorage.setItem(UI_ERR_K, JSON.stringify(L.slice(0, 60)));
  } catch (e) {}
}
const uiErrs = () => { try { return JSON.parse(localStorage.getItem(UI_ERR_K) || '[]'); } catch (e) { return []; } };
window.addEventListener('error', (e) => { if (e && e.message) uiErrPush('js', e.message, (e.filename || '').split('/').pop() + ':' + (e.lineno || '')); });
window.addEventListener('unhandledrejection', (e) => uiErrPush('promise', (e.reason && (e.reason.message || e.reason)) || 'Promise rejected'));
(() => { const w = console.warn.bind(console); console.warn = (...a) => { try { if (/^sync|список активных|облак/i.test(String(a[0]))) uiErrPush('sync', a.map((x) => (x && x.message) || String(x)).join(' ')); } catch (e) {} w(...a); }; })();
const UI_ICONS = {
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  tag: '<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><path d="M7 7h.01"/>',
  db: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
  bus: '<rect x="3" y="3" width="18" height="15" rx="2"/><path d="M3 11h18M8 3v8M16 3v8"/><circle cx="7.5" cy="20.5" r="1.5"/><circle cx="16.5" cy="20.5" r="1.5"/>',
  down: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  up: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="M15 18l-6-6 6-6"/>',
  right: '<path d="M9 18l6-6-6-6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  extlink: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
};
const ico = (n, cls) => `<svg class="i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" aria-hidden="true">${UI_ICONS[n] || ''}</svg>`;

// ───────── тёмная тема: выбор запоминается в браузере (общий для городков и Enclosement), применяется сразу при загрузке ─────────
function uiTheme(t) {
  if (t === undefined) { try { t = localStorage.getItem('adr-theme') || ''; } catch (e) { t = ''; } }
  if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme;
  document.querySelectorAll('.theme-b').forEach((b) => { b.innerHTML = ico(t === 'dark' ? 'sun' : 'moon'); b.title = t === 'dark' ? 'Светлая тема' : 'Тёмная тема'; });
}
function uiThemeToggle() {
  const t = document.documentElement.dataset.theme === 'dark' ? '' : 'dark';
  try { if (t) localStorage.setItem('adr-theme', t); else localStorage.removeItem('adr-theme'); } catch (e) {}
  uiTheme(t);
}
uiTheme();
document.addEventListener('DOMContentLoaded', () => {
  const top = document.querySelector('header.top');
  if (top && !top.querySelector('.theme-b')) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'b ic ro-ok theme-b'; b.onclick = uiThemeToggle;
    const m = top.querySelector('#msg-btn, a.b');
    if (m) top.insertBefore(b, m); else top.appendChild(b);
  }
  uiTheme();
});
window.addEventListener('storage', (e) => { if (e.key === 'adr-theme') uiTheme(); });

// пункты меню: [страница, подпись, иконка]; null — заголовок группы
const UI_NAV = [
  [null, 'Обзор'],
  ['dashboard', 'Дашборд', 'grid'],
  ['board', 'Блоки', 'building'],
  ['comments', 'Комментарии', 'msg'],
  [null, 'Жильцы'],
  ['employees', 'Сотрудники', 'users'],
  ['rating', 'Рейтинг', 'star'],
  ['assign', 'Закрепления', 'link'],
  ['out', 'Выезды', 'out'],
  ['book', 'Брони', 'cal'],
  [null, 'Инструменты'],
  ['search', 'Поиск мест и овертайм', 'search'],
  ['depts', 'Департаменты', 'tag'],
  ['data', 'Данные', 'db'],
  ['enc', 'Enclosement', 'bus'],
  ['admin', 'Администратор', 'shield'],   // виден только администратору (body.adm)
];

// Enclosement — отдельный инструмент (импорт прибытий/отправлений), открывается в новой вкладке.
// Из Enclosement пункты «Проживания» открываются в исходной вкладке, если она ещё открыта.
function uiNav(p) {
  const onEnc = document.body.dataset.page === 'enc';
  if (p === 'enc') {
    if (onEnc) return;
    const w = window.open('enclosement.html', CAMP.id + '-enclosement');
    if (w) w.focus(); else location.href = 'enclosement.html';
    return;
  }
  if (onEnc || typeof go !== 'function') {
    // Enclosement работает рядом с «Проживанием»: открываем страницу во вкладке «Проживания» (она становится активной),
    // а Enclosement остаётся открытым. Вкладка уже открыта — меняется только #страница, без перезагрузки
    const m = uiMainTab(), url = (m ? m.location.href.split('#')[0] : 'index.html') + '#' + p;
    const w = window.open(url, CAMP.id + '-main');
    if (w) w.focus(); else location.href = 'index.html#' + p;
    return;
  }
  // нажатие на пункт меню сбрасывает поиск в шапке, а «Блоки» — ещё и фильтры (департамент, «только свободные»)
  if (typeof S !== 'undefined' && typeof go === 'function') {
    S.q = ''; const q = document.getElementById('q'); if (q) q.value = '';
    if (p === 'board') { S.dept = ''; S.free = false; }
  }
  go(p);
}
// вкладка «Проживания» этого городка, из которой открыт Enclosement (если она ещё открыта)
function uiMainTab() {
  try { const o = window.opener; return o && !o.closed && o.CAMP && o.CAMP.id === CAMP.id && o.document.body.dataset.page !== 'enc' ? o : null; } catch (e) { return null; }
}

// имя вкладки «Проживания»: ссылка из Enclosement откроет именно её, а не новую
if (document.body.dataset.page !== 'enc') window.name = CAMP.id + '-main';
// enclosement.html у всех городков одинаковый (target="turan-main"): цель ссылки — вкладка «Проживания» этого городка.
// Если «Проживание» уже открыто, ссылка ведёт на его текущий адрес с #страницей — вкладка переключается без перезагрузки
function uiMainLinks() {
  document.querySelectorAll('a[target$="-main"]').forEach((a) => {
    const h0 = a.getAttribute('href');
    a.target = CAMP.id + '-main';
    a.addEventListener('click', () => { const m = uiMainTab(); a.href = m && m.location.hash ? m.location.href : h0; });
  });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', uiMainLinks); else uiMainLinks();   // ui.js подключён до шапки

(function renderSide() {
  const el = document.getElementById('side');
  if (!el) return;
  const cur = document.body.dataset.page === 'enc' ? 'enc' : '';
  el.innerHTML = `<div class="logo"><div class="mk">${CAMP.mk}</div><div class="tx">${CAMP.name} <span>CAMP</span></div></div><nav>` +
    UI_NAV.map(([p, t, i]) => p === null
      ? `<div class="ng">${t}</div>`
      : `<button data-p="${p}" class="${p === cur ? 'on' : ''}" onclick="uiNav('${p}')"${p === 'enc' && !cur ? ' title="Откроется в новой вкладке"' : ''}>${ico(i)}<span>${t}</span>${p === 'enc' && !cur ? ico('extlink', 'sm ext') : ''}</button>`).join('') +
    '</nav>';
})();

// ───────── Рейтинг жильцов: общий для «Проживания» и Enclosement ─────────
// Ключ оценки — табельный номер (без пробелов и ведущих нулей), без него — имя и фамилия.
const uiNormEmp = (e) => String(e ?? '').trim().replace(/\s+/g, '').replace(/^0+(?=\d)/, '').toLowerCase();
const uiRk = (p) => {
  const e = uiNormEmp(p.emp);
  return e ? 'e:' + e : 'n:' + ((p.name || '') + ' ' + (p.sur || '')).trim().toLowerCase().replace(/\s+/g, ' ');
};
const uiEsc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const UI_STAR = 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z';
// звёзды-выбор внутри элемента с id
function rtStars(id, s) {
  return `<span class="stars ed lg">${[1, 2, 3, 4, 5].map((i) => `<svg viewBox="0 0 24 24" class="${i <= s ? 'on' : ''}" onclick="rtPick('${id}',${i})"><path d="${UI_STAR}"/></svg>`).join('')}</span>` +
    (s ? `<span class="rt-n">${s}/5</span>` : '<span class="mu" style="margin-left:6px">нет оценки</span>');
}
function rtPick(id, s) {
  const el = document.getElementById(id);
  if (!el) return;
  el.dataset.s = s;
  el.innerHTML = rtStars(id, s);
}
// поля «Рейтинг» и «Комментарий»; r — текущая оценка человека (если есть)
function rtField(id, r) {
  const s = (r && r.s) || 0;
  return `<div class="grid2" style="margin-top:12px">
    <div class="fld"><span>Рейтинг (необязательно)</span><div class="row" style="margin:0;min-height:38px"><span id="${id}" data-s="${s}">${rtStars(id, s)}</span><button class="b g s" onclick="rtPick('${id}',0)">Без оценки</button></div></div>
    <label class="fld"><span>Комментарий к рейтингу</span><input id="${id}-note" value="${uiEsc((r && r.note) || '')}" placeholder="Например: порядок, без замечаний"></label>
  </div>${r && r.s && r.s <= 2 ? `<div class="card warn tight" style="margin-top:12px">${ico('alert', 'sm')} <b>Низкий рейтинг: ${r.s}/5.</b> ${uiEsc(r.note || '')}</div>` : ''}`;
}
function rtRead(id) {
  const el = document.getElementById(id), n = document.getElementById(id + '-note');
  return { s: el ? +el.dataset.s || 0 : 0, note: n ? n.value.trim() : '' };
}
const rtGet = (db, p) => (db.rating || {})[uiRk(p)] || null;
// сохранить оценку в базу; true — если оценка выбрана
function rtSet(db, p, v) {
  if (!v || !v.s) return false;
  const R = db.rating || (db.rating = {}), k = uiRk(p), o = R[k] || {}, d = new Date();
  R[k] = { ...o, s: v.s, note: v.note || o.note || '', name: p.name || '', sur: p.sur || '', emp: p.emp || '', comp: p.comp || '', dept: p.dept || '',
    upd: new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) };
  return true;
}

// ───────── брони: общий вид предупреждений (Проживание и Enclosement) ─────────
const uiFdy = (s) => (s ? String(s).split('-').reverse().join('.') : '—');
const uiUser = (db, e) => ((db.roles || {})[e] || {}).name || e;
// брони комнаты на период [f,t]; skip(b) — бронь самого заселяемого
function uiBooks(db, key, f, t, skip) {
  return (db.book || []).filter((b) => b.key == key && b.from <= t && b.to >= f && !(skip && skip(b))).sort((a, b) => a.from.localeCompare(b.from));
}
// блок со списком броней. bad=true — мест на эти даты нет (красный), иначе — просто есть брони (жёлтый)
function uiBookBox(db, L, bad, title) {
  if (!L.length) return '';
  const nm = (b) => [b.name, b.sur].filter(Boolean).join(' ');
  return `<div class="bkw${bad ? ' bad' : ''}"><div class="bkw-h">${ico('alert', 'sm')}${title || (bad ? 'Места на эти даты забронированы' : 'На эту комнату есть бронь')} (${L.length})</div>
    ${L.map((b) => `<div class="bkw-i"><b>${uiEsc(nm(b))}</b>${b.emp ? ` <span class="mu">таб. ${uiEsc(b.emp)}</span>` : ''}${b.comp ? ` <span class="mu">· ${uiEsc(b.comp)}</span>` : ''}
      <div class="mu">${ico('cal', 'sm')} с ${uiFdy(b.from)} по ${uiFdy(b.to)}${b.by ? ' · бронировал(а): ' + uiEsc(uiUser(db, b.by)) : ''}</div></div>`).join('')}</div>`;
}
// стилизованное окно вместо confirm/alert. Возвращает Promise<boolean>
function uiDialog({ title, body, ok = 'OK', cancel = 'Отмена', danger = false }) {
  return new Promise((res) => {
    let d = document.getElementById('uidlg');
    if (!d) { d = document.createElement('div'); d.id = 'uidlg'; d.className = 'pk'; document.body.appendChild(d); }
    // значения полей окна (по id) остаются в uiDialog.vals — окно очищается до того, как вызвавший код их прочтёт
    const done = (v) => { uiDialog.vals = {}; d.querySelectorAll('input[id],textarea[id],select[id]').forEach((e) => (uiDialog.vals[e.id] = e.value)); d.style.display = 'none'; d.innerHTML = ''; document.removeEventListener('keydown', key); res(v); };
    const key = (e) => { if (e.key === 'Escape') done(false); };
    d.innerHTML = `<div class="card dlg"><div class="mh"><div><h2>${title}</h2></div></div>${body}
      <div class="mf">${cancel ? `<button class="b ro-ok" data-v="0">${cancel}</button>` : ''}<button class="b ro-ok ${danger ? 'd' : 'p'}" data-v="1">${ok}</button></div></div>`;
    d.onclick = (e) => { const b = e.target.closest('button[data-v]'); if (b) done(b.dataset.v === '1'); else if (e.target === d) done(false); };
    document.addEventListener('keydown', key);
    d.style.display = 'block';
    d.querySelector('button[data-v="1"]').focus();
  });
}

// ───────── смена (день / ночь) и ротация: общие для «Проживания» и Enclosement ─────────
// Ротация и смена запоминаются для сотрудника (DB.prof, ключ как у рейтинга) и подставляются при следующем заезде.
const UI_ROTS = ['14-14', '15-15', '21-21', '30-30'];
const UI_WK = { day: 'День', night: 'Ночь' };
const uiRotNorm = (s) => { const m = String(s || '').match(/(\d{1,3})\s*[-–—\/ ]\s*(\d{1,3})/); return m ? +m[1] + '-' + +m[2] : ''; };
const uiRotDays = (rot) => +String(rot || '').split('-')[0] || 0;            // дней на вахте (первое число)
const uiRotOff = (rot) => +String(rot || '').split('-')[1] || 0;            // дней отдыха (второе число)
const uiRotNext = (rot, left) => (uiRotOff(rot) && left ? uiAddDays(left, uiRotOff(rot)) : '');   // ожидаемый заезд
const uiLocDay = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const uiAddDays = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const profGet = (db, p) => (p && (db.prof || {})[uiRk(p)]) || null;
// метки для карточек: «День» / «Ночь», «Ротация 14-14», комментарий
// «ИЗОЛЯЦИЯ», «изоляция Туран», «изоляция ключ» вместо компании в ADR: где человек на изоляции и не сдал ли ключи.
// Просто «изоляция» — медпункт; с названием городка — изоляция в этом городке; «ключ» — ключи от комнаты у него
function uiIsol(c) {
  const s = String(c || '').replace(/\s+/g, ' ').trim();
  if (!/изол|isolat/i.test(s)) return null;
  const pl = /туран|turan/i.test(s) ? 'turan' : /перманент|permanent/i.test(s) ? 'permanent' : /кереге|kerege/i.test(s) ? 'kerege' : 'med';
  return { pl, key: /ключ|key/i.test(s), raw: s };
}
const UI_ISO_PL = { med: 'медпункт', turan: 'Туран', permanent: 'Перманент', kerege: 'Кереге' };
const uiIsoTxt = (p) => (p && p.iso ? `на изоляции: ${UI_ISO_PL[p.iso] || p.iso}${p.isoKey ? ' · ключи не сдал' : ''}` : '');
function stayTags(p) {
  return (p.iso ? `<span class="c r" title="Сейчас не в комнате: ${p.iso === 'med' ? 'изоляция в медпункте' : 'изоляция в городке ' + uiEsc(UI_ISO_PL[p.iso] || p.iso)}${p.isoKey ? '; ключи от комнаты у него' : ''}">${uiEsc(uiIsoTxt(p))}</span>` : '') +
    (p.wk ? `<span class="c ${p.wk === 'night' ? 'n' : 'y'}">${p.wk === 'night' ? '☾ Ночь' : '☀ День'}</span>` : '') +
    (p.rot ? `<span class="c a">Ротация ${uiEsc(p.rot)}</span>` : '') +
    (p.cmt ? `<span class="c" title="Комментарий">${uiEsc(p.cmt)}</span>` : '');
}
// поля «Смена» и «Ротация». p — человек (его смена/ротация или запомненные в профиле — уже выбраны).
// out — { id, from }: при выборе ротации подставить дату выезда в поле id (заезд from + дни вахты)
function stayField(id, p, db, out) {
  const pr = profGet(db, p);
  const wk = (p && p.wk) || (pr && pr.wk) || '', rot = (p && p.rot) || (pr && pr.rot) || '';
  const custom = rot && !UI_ROTS.includes(rot) ? rot : '';
  const o = out ? ` data-out="${out.id}" data-from="${out.from}"` : '';
  return `<div class="grid2 stay" id="${id}" data-wk="${wk}" data-rot="${rot}"${o} style="margin-top:12px">
    <div class="fld"><span>Смена</span><div class="seg">${['day', 'night'].map((k) => `<button type="button" class="b s ${wk === k ? 'p' : ''}" data-wk="${k}" onclick="stayWk('${id}','${k}')">${k === 'day' ? '☀ ' : '☾ '}${UI_WK[k]}</button>`).join('')}</div></div>
    <div class="fld"><span>Ротация${pr && pr.rot ? ` <span class="mu">· в прошлый раз ${uiEsc(pr.rot)}</span>` : ''}</span><div class="seg">${UI_ROTS.map((r) => `<button type="button" class="b s ${rot === r ? 'p' : ''}" data-rot="${r}" onclick="stayRot('${id}','${r}')">${r}</button>`).join('')}<input id="${id}-c" class="rot-c" placeholder="своя: 28-28" value="${uiEsc(custom)}" oninput="stayRot('${id}',this.value,true)"></div></div>
  </div>`;
}
function stayWk(id, k) {
  const el = document.getElementById(id);
  if (!el) return;
  el.dataset.wk = el.dataset.wk === k ? '' : k;                                   // повторное нажатие — снять выбор
  el.querySelectorAll('button[data-wk]').forEach((b) => b.classList.toggle('p', b.dataset.wk === el.dataset.wk));
}
function stayRot(id, r, typed) {
  const el = document.getElementById(id);
  if (!el) return;
  r = typed ? uiRotNorm(r) : el.dataset.rot === r ? '' : r;
  el.dataset.rot = r;
  el.querySelectorAll('button[data-rot]').forEach((b) => b.classList.toggle('p', b.dataset.rot === r));
  if (!typed) { const c = document.getElementById(id + '-c'); if (c) c.value = ''; }
  const o = el.dataset.out && document.getElementById(el.dataset.out);
  if (o && r && el.dataset.from) o.value = uiAddDays(el.dataset.from, uiRotDays(r));    // дата выезда по ротации
}
function stayRead(id) {
  const el = document.getElementById(id);
  return el ? { wk: el.dataset.wk || '', rot: uiRotNorm(el.dataset.rot) } : null;
}
// записать смену и ротацию человеку и запомнить для следующих заездов
function staySet(db, p, v) {
  if (!v) return;
  if (v.wk) p.wk = v.wk; else delete p.wk;
  if (v.rot) p.rot = v.rot; else delete p.rot;
  if (!v.wk && !v.rot) return;
  const P = db.prof || (db.prof = {}), k = uiRk(p), d = new Date();
  P[k] = { ...(P[k] || {}), ...(v.wk ? { wk: v.wk } : {}), ...(v.rot ? { rot: v.rot } : {}), name: p.name || '', sur: p.sur || '', emp: p.emp || '',
    upd: new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) };
}

// ───────── РАБОЧИЙ ДЕНЬ ─────────
// Рабочий день меняет ответственный кнопкой «Закрыть отчёт» на дашборде: DB.repDay = { d — текущий рабочий день,
// closed — { день: когда закрыт } }. Изменение сразу приходит всем компьютерам городка (kv 'repDay').
// Пока отчёт ни разу не закрывали — сегодняшняя календарная дата; после 15:00 день сам не меняется.
const UI_CUT = 15;
const uiIso = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const uiRep = () => (typeof DB !== 'undefined' && DB && DB.repDay) || null;
function uiClockDay(d) {
  const x = d ? new Date(d) : new Date();
  if (x.getHours() >= UI_CUT) x.setDate(x.getDate() + 1);
  return uiIso(x);
}
// Сам по часам рабочий день НЕ меняется: только кнопкой «Закрыть отчёт». Пока отчёт ни разу не закрывали — календарная дата.
function uiOpDay(d) {
  if (d) return uiClockDay(d);
  const r = uiRep();
  return r && r.d ? r.d : uiIso(new Date());
}
// момент закрытия рабочего дня D — как ISO-строка для сравнения с отметками времени:
// когда отчёт закрыли кнопкой, иначе D 15:00 по местному времени
const uiCut = (D) => { const r = uiRep(); return (r && r.closed && r.closed[D]) || new Date(D + 'T' + String(UI_CUT).padStart(2, '0') + ':00:00').toISOString(); };
const uiHm = (iso) => { const d = new Date(iso); return String(d.getDate()).padStart(2, '0') + '.' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
// подпись рабочего дня: «09.12 15:00 — 10.12 15:00» / «с 09.12 16:20 — до закрытия отчёта»
function uiDayRange(D) {
  const r = uiRep(), c = r && r.closed;
  if (!c) return uiFdy(uiAddDays(D, -1)).slice(0, 5) + ' ' + UI_CUT + ':00 — ' + uiFdy(D).slice(0, 5) + ' ' + UI_CUT + ':00';
  const a = c[uiAddDays(D, -1)], b = c[D];
  return (a ? 'с ' + uiHm(a) : 'с ' + uiFdy(uiAddDays(D, -1)).slice(0, 5) + ' ' + UI_CUT + ':00') + ' — ' + (b ? uiHm(b) : 'до закрытия отчёта');
}
// история комнаты: последние 3 жильца, выехавшие из неё (выселение, переселение, исчезли из файла ADR) — хранится
// в самой комнате (rooms.last), поэтому синхронизируется и не пропадает через 10 дней, как архив DB.left
// тот же человек уже проживает (в любой комнате): по таб. №; если номера нет у одного из двоих — по ФИО (порядок слов, ё/е не важны)
const uiEmpN = (e) => String(e ?? '').trim().replace(/\s+/g, '').replace(/^0+(?=\d)/, '').toLowerCase();
const UI_GL = { а: 'a', е: 'e', ё: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', к: 'k', м: 'm', т: 't', в: 'b', н: 'h', і: 'i', ј: 'j' };
const uiNmK = (x) => [x.name, x.sur].join(' ').toLowerCase().replace(/[аеёорсухкмтвніј]/g, (c) => UI_GL[c] || c).split(/[\s-]+/).filter(Boolean).sort().join(' ');
function uiSamePerson(a, b) {
  const ea = uiEmpN(a.emp), eb = uiEmpN(b.emp);
  if (ea && eb) return ea === eb;
  const k = uiNmK(a); return !!k && k === uiNmK(b);
}
function uiLives(db, x) { return (db.people || []).find((p) => p !== x && p.id !== x.id && !p.gone && uiSamePerson(p, x)) || null; }
function uiRoomLeft(db, p, key, how, to) {
  const r = db.rooms && db.rooms[key];
  if (!r || !p) return;
  const k = (x) => String((x.name || '') + ' ' + (x.sur || '')).toLowerCase().split(/\s+/).filter(Boolean).sort().join(' ');
  const L = (r.last || []).filter((x) => !(x.pid && x.pid === p.id) && k(x) !== k(p));
  r.last = [{ pid: p.id, name: p.name || '', sur: p.sur || '', emp: p.emp || '', comp: p.comp || '', in: p.in || '', gone: new Date().toISOString(), how: how || 'out', ...(to ? { to } : {}) }, ...L].slice(0, 3);
}
// выселение: человек уходит в архив DB.left (10 дней) — чтобы собрать отчёт за прошедший день
// в комнате снова не больше двух — отметка «третьим» больше не нужна
function uiThirdFix(db, key) {
  const L = (db.people || []).filter((x) => x.key === key);
  if (L.length <= 2) L.forEach((x) => { if (x.third) delete x.third; });
}
function uiGone(db, p) {
  db.people = db.people.filter((x) => x.id !== p.id);
  uiThirdFix(db, p.key);
  // ротация известна — запоминаем день выезда: по нему считается ожидаемый заезд (выезд + дни отдыха)
  const P = db.prof || (db.prof = {}), k = uiRk(p), rot = p.rot || (P[k] && P[k].rot);
  if (rot) P[k] = { ...(P[k] || {}), rot, name: p.name || '', sur: p.sur || '', emp: p.emp || '', comp: p.comp || '', dept: p.dept || '', left: uiLocDay(new Date()) };
  const now = new Date(), lim = new Date(now - 10 * 864e5).toISOString();
  db.left = (db.left || []).filter((x) => x.id !== p.id && x.gone > lim);
  db.left.push({ ...p, gone: now.toISOString() });
  uiRoomLeft(db, p, p.key, 'out');
}
// отмена выселения: убрать из архива
function uiUngone(db, id) {
  const p = (db.left || []).find((x) => x.id === id), r = p && db.rooms && db.rooms[p.key];
  if (r && r.last) { r.last = r.last.filter((x) => x.pid !== id); if (!r.last.length) delete r.last; }   // выселение отменено — из истории комнаты убираем
  db.left = (db.left || []).filter((x) => x.id !== id);
}
// жильцы на момент закрытия дня D: заехавшие позже 15:00 — не входят, выселенные позже 15:00 — ещё живут,
// переселённые позже 15:00 — в прежней комнате
function uiAsOf(db, D) {
  const c = uiCut(D);
  if (c > new Date().toISOString()) return db.people;                           // день ещё не закрыт — как сейчас
  return db.people.concat(db.left || [])
    .filter((p) => (!p.at || p.at <= c) && (!p.gone || p.gone > c))
    .map((p) => {
      let q = p;
      if (p.gone) { q = { ...p }; delete q.gone; }
      if (p.mvAt && p.mvAt > c && p.mvFrom) q = { ...q, key: p.mvFrom };
      return q;
    });
}

// ───────── УМНЫЙ ПОИСК ПО ФИО ─────────
// Для людей без табельного № (подрядчики): кириллица = латиница («Сахажанов» = «Sakhazhanov»),
// порядок слов любой, небольшие опечатки прощаются.
const UI_TR = Object.fromEntries([...'абвгдеёжзийклмнопрстуфхцчшщъыьэюяәғқңөұүһі'].map((c, i) =>
  [c, ['a','b','v','g','d','e','e','zh','z','i','i','k','l','m','n','o','p','r','s','t','u','f','kh','ts','ch','sh','sch','','y','','e','yu','ya','a','g','k','n','o','u','u','h','i'][i]]));
// одно слово → латинский «скелет»: kh→h, zh→j, y→i, двойные буквы — одна и т.д.
function uiNrm0(s) {
  // двойные буквы схлопываем и до замен: «Iuliia» → «iulia» → «ula», как «Юлия» (иначе после «ia» → «a» остаётся «ulia»)
  let t = [...String(s || '').toLowerCase()].map((c) => UI_TR[c] ?? c).join('').replace(/[^a-z]/g, '').replace(/(.)\1+/g, '$1');
  [['sch', 'sh'], ['kh', 'h'], ['dzh', 'j'], ['zh', 'j'], ['ts', 'c'], ['ch', 'c'], ['sh', 's'], ['yu', 'u'], ['iu', 'u'], ['ya', 'a'], ['ia', 'a'], ['ye', 'e'], ['yo', 'o'], ['q', 'k'], ['x', 'ks'], ['w', 'v'], ['y', 'i']]
    .forEach(([a, b]) => (t = t.split(a).join(b)));
  return t.replace(/(.)\1+/g, '$1');
}
const UI_NRM = new Map();
const uiNrm = (s) => { s = String(s || ''); let t = UI_NRM.get(s); if (t === undefined) { t = uiNrm0(s); if (UI_NRM.size > 400000) UI_NRM.clear(); UI_NRM.set(s, t); } return t; };
// расстояние Левенштейна с ранним выходом (нужно только «≤ lim»)
const UI_LEV = [new Int32Array(64), new Int32Array(64)];
function uiLev(a, b, lim, bn) {
  const n = bn == null ? b.length : Math.min(bn, b.length);       // bn — сравнить с началом b (без b.slice)
  if (Math.abs(a.length - n) > lim) return lim + 1;
  if (n + 1 > UI_LEV[0].length) { UI_LEV[0] = new Int32Array(n + 64); UI_LEV[1] = new Int32Array(n + 64); }
  let prev = UI_LEV[0], cur = UI_LEV[1];
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i; let mn = i;
    const c = a.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const d = prev[j - 1] + (c === b.charCodeAt(j - 1) ? 0 : 1), x = prev[j] + 1, y = cur[j - 1] + 1;
      const v = d < x ? (d < y ? d : y) : (x < y ? x : y);
      cur[j] = v; if (v < mn) mn = v;
    }
    if (mn > lim) return lim + 1;
    const t = prev; prev = cur; cur = t;
  }
  return prev[n];
}
// насколько текст подходит под запрос: 0 — нет; больше — лучше. Каждое слово запроса должно найтись.
// Слова с цифрами (таб. №, комната «A1-5») ищутся как есть.
// текст, подготовленный для поиска заранее (для длинных списков — чтобы не разбирать его на каждую букву)
// одноместная комната (Туран: блоки B и C). Мест в системе 2 (может пригодиться), но в фильтрах «свободные»
// такая комната показывается, только когда в ней никого нет
const uiSingle = (r) => !!(r && window.CAMP && CAMP.single && CAMP.single.test(String(r.b || '')));
// заблокированные места комнаты (r.blk = {n, r: причина, at, u}): туда никого не заселяют, пока блокировку не снимут
// r.blk — список блокировок: [{ r: причина, to: 'ГГГГ-ММ-ДД' (до какой даты, включительно), p: {name, sur, emp, comp} (для кого держим), at, u }]
// старая запись {n, r, at, u} читается как n одинаковых блокировок. Просроченные (to < рабочего дня) не действуют.
const uiBlkAll = (r) => { const b = r && r.blk; if (!b) return []; return Array.isArray(b) ? b.filter(Boolean) : Array.from({ length: Math.max(1, Math.min(2, +b.n || 1)) }, () => ({ r: b.r || '', at: b.at, u: b.u })); };
const uiBlkL = (r) => { const t = uiOpDay(); return uiBlkAll(r).filter((x) => !x.to || x.to >= t); };
const uiBlk = (r) => Math.min(2, uiBlkL(r).length);
const uiBlkPN = (p) => [p.sur, p.name].filter(Boolean).join(' ') + (p.emp ? ' (таб. ' + p.emp + ')' : '');
const uiBlkOne = (x) => [x.p ? 'для ' + uiBlkPN(x.p) : '', x.to ? 'до ' + x.to.split('-').reverse().join('.') : '', x.r ? '— ' + x.r : ''].filter(Boolean).join(' ');
const uiBlkText = (r) => { const L = uiBlkL(r); if (!L.length) return ''; return L.length > 1 ? 'Заблокировано мест: ' + L.length + ' (' + L.map((x) => uiBlkOne(x) || 'без причины').join('; ') + ')' : ('Место заблокировано ' + uiBlkOne(L[0])).trim(); };
// заселить нельзя: жильцов вместе с заблокированными местами уже 2 и больше (третьим тоже нельзя — место держим).
// who — кто заселяется: место, которое держат именно для него, ему не мешает
const uiBlkMine = (r, who) => (who ? uiBlkL(r).find((x) => x.p && uiSamePerson(x.p, who)) || null : null);
const uiBlkFull = (db, key, who) => { const r = db.rooms && db.rooms[key], L = uiBlkL(r), m = uiBlkMine(r, who), b = Math.min(2, L.length - (m ? 1 : 0)); return b > 0 && db.people.filter((p) => p.key === key && p !== who).length + b >= 2; };
// человек заселён в комнату, где для него держали место: блокировка снимается (и просроченные заодно)
function uiBlkUse(db, key, who) {
  const r = db.rooms && db.rooms[key];
  if (!r || !r.blk) return null;
  const m = uiBlkMine(r, who), L = uiBlkL(r).filter((x) => x !== m);
  if (L.length) r.blk = L; else delete r.blk;
  return m;
}
// комната, где держат место для этого человека
const uiBlkFor = (db, who) => { const r = Object.values(db.rooms || {}).find((r) => r.blk && uiBlkMine(r, who)); return r ? r.key : ''; };
function uiPrep(text) {
  const raw = String(text || '').toLowerCase();
  return { raw, W: raw.split(/[\s,.;:()«»"'\/|-]+/).filter(Boolean).map(uiNrm).filter(Boolean) };
}
// разобранный запрос — один раз на запрос, а не на каждую из десятков тысяч записей
let UI_FQ = null;
function uiFindQ(q) {
  if (UI_FQ && UI_FQ.q === q) return UI_FQ.Q;
  const Q = String(q || '').toLowerCase().split(/\s+/).filter(Boolean).map((w) => ({ w, s: /\d/.test(w) || w.length < 2 ? '' : uiNrm(w) }));
  UI_FQ = { q, Q };
  return Q;
}
function uiFind(q, text) {
  const Q = uiFindQ(q);
  if (!Q.length) return 1;
  const { raw, W } = text && typeof text === 'object' ? text : uiPrep(text);
  let score = 0;
  for (const { w, s } of Q) {
    if (!s) { if (!raw.includes(w)) return 0; score += 3; continue; }
    let best = 0;
    for (const t of W) {
      if (t === s) { best = 3; break; }
      if (t.startsWith(s)) best = Math.max(best, 2);
      else if (s.length >= 4 && best < 1) {                    // опечатка: во всём слове или в его начале (человек ещё печатает)
        const lim = s.length >= 8 ? 2 : 1;
        if (uiLev(s, t, lim) <= lim || (s.length >= 5 && uiLev(s, t, lim, s.length) <= lim)) best = 1;
      }
    }
    if (!best && raw.includes(w)) best = 2;
    if (!best) return 0;
    score += best;
  }
  return score;
}

// ───────── ОТЧЁТ ENCLOSEMENT (Excel, оформленный) ─────────
// ExcelJS есть не на всех страницах — подгружаем при первом отчёте
function uiNeedExcelJS() {
  if (window.ExcelJS) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js';
    s.onload = res; s.onerror = () => rej(new Error('библиотека ExcelJS не загрузилась (нужен интернет)'));
    document.head.appendChild(s);
  });
}
function uiSaveFile(buf, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
const UI_WDAY = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
// db — данные городка, D — рабочий день. Возвращает false, если не получилось.
async function uiEncReport(db, D) {
  try { await uiNeedExcelJS(); } catch (e) { alert('Отчёт Enclosement: ' + e.message); return false; }
  const camp = (typeof CAMP !== 'undefined' && CAMP) || { id: '', title: '', name: 'camp' };
  const vgT = (id) => ((typeof CAMP_LIST !== 'undefined' ? CAMP_LIST : []).find((c) => c.id === id) || {}).title || id;
  const L = (db.enc || []).filter((e) => e.date === D && !e.del);
  const fio = (e) => [e.sur, e.name, e.mid].filter(Boolean).join(' ');
  const other = (e) => e.vg && e.vg !== camp.id;
  // EUSS — после остальных и со своей нумерацией с 1 (как на сайте и на печати)
  const eu = (e) => /eurasia\s*service|(^|[^a-z])euss([^a-z]|$)/i.test(String(e.comp || ''));
  const part = (t) => L.filter((e) => e.type === t).sort((a, b) => !!other(a) - !!other(b) || eu(a) - eu(b) || (a.n || 0) - (b.n || 0));
  const NO = new Map();
  ['in', 'out'].forEach((t) => [false, true].forEach((x) => part(t).filter((e) => !other(e) && eu(e) === x).forEach((e, i) => NO.set(e, i + 1))));
  const I = part('in'), O = part('out');
  const own = (A) => A.filter((e) => !other(e)), done = (A) => own(A).filter((e) => e.done).length;

  const C = { navy: '1F3A5F', ink: '1F2937', mu: '6B7280', line: 'D9DEE7', zebra: 'F6F8FB', gr: '1E7A50', grS: 'E7F6EE', am: '9A6700', amS: 'FFF4D6', bl: '2B59C3', blS: 'E8EEFC', or: 'B54708', orS: 'FDEBDD', vg: '5B5F97', vgS: 'ECEBFA' };
  const fill = (c) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + c } });
  const font = (o = {}) => ({ name: 'Calibri', size: o.s || 11, color: { argb: 'FF' + (o.c || C.ink) }, bold: !!o.b, italic: !!o.i });
  const bd = { style: 'thin', color: { argb: 'FF' + C.line } }, box = { top: bd, left: bd, bottom: bd, right: bd };
  // две таблицы рядом: слева «Прибытие», справа «Отправление», между ними узкий промежуток
  const COLS = [['№', 4.5], ['Время', 10], ['Фамилия Имя', 27], ['Таб. №', 9], ['Компания', 22], ['Комната', 9], ['Статус', 14]];
  const K = COLS.length, GAP = K + 1, RX = K + 2, N = K * 2 + 1;                  // RX — первая колонка правой таблицы
  const colL = (n) => { let t = ''; while (n) { const m = (n - 1) % 26; t = String.fromCharCode(65 + m) + t; n = (n - m - 1) / 26; } return t; };
  const last = colL(N);

  const wb = new ExcelJS.Workbook();
  wb.creator = 'ADR'; wb.created = new Date();
  const ws = wb.addWorksheet('Enclosement', { views: [{ showGridLines: false, state: 'frozen', ySplit: 9 }],
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '8:9',
      margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.5, header: 0.2, footer: 0.2 } } });
  ws.columns = [...COLS, ['', 2], ...COLS].map(([, w]) => ({ width: w }));
  ws.headerFooter.oddFooter = '&L&8' + camp.title + ' · Enclosement ' + uiFdy(D) + '&R&8стр. &P из &N';

  // шапка
  ws.mergeCells(`A1:${last}1`);
  Object.assign(ws.getCell('A1'), { value: 'ENCLOSEMENT · ' + String(camp.title).toUpperCase(), font: font({ s: 18, b: true, c: 'FFFFFF' }), fill: fill(C.navy), alignment: { vertical: 'middle', indent: 1 } });
  ws.getRow(1).height = 34;
  ws.mergeCells(`A2:${last}2`);
  const wd = UI_WDAY[new Date(D + 'T00:00:00').getDay()];
  const nVg = L.filter(other).length;
  Object.assign(ws.getCell('A2'), { value: `Рабочий день ${uiFdy(D)} (${wd}) · ${uiDayRange(D)} · сформирован ${uiHm(new Date().toISOString())}` + (nVg ? ` · в других ВГ: ${nVg}` : ''),
    font: font({ c: 'FFFFFF', s: 10 }), fill: fill(C.navy), alignment: { vertical: 'middle', indent: 1 } });
  ws.getRow(2).height = 20;

  // плитки-итоги — над своей таблицей
  const vgSub = (A) => { const n = A.filter(other).length; return n ? ` · в других ВГ ${n}` : ''; };
  ws.getRow(4).height = 16; ws.getRow(5).height = 30; ws.getRow(6).height = 16;
  [['ПРИБЫТИЕ', `${done(I)} из ${own(I).length}`, 'заселены' + vgSub(I), C.gr, C.grS, 1],
   ['ОТПРАВЛЕНИЕ', `${done(O)} из ${own(O).length}`, 'выехали' + vgSub(O), C.or, C.orS, RX]].forEach(([t, v, sub, c, cs, a]) => {
    const b = a + K - 1;
    [4, 5, 6].forEach((r) => ws.mergeCells(r, a, r, b));
    const set = (r, val, f) => { const x = ws.getCell(r, a); x.value = val; x.font = f; x.alignment = { vertical: 'middle', horizontal: 'center' }; };
    set(4, t, font({ s: 9, b: true, c })); set(5, v, font({ s: 20, b: true, c })); set(6, sub, font({ s: 9, c: C.mu }));
    for (let col = a; col <= b; col++) [4, 5, 6].forEach((r) => { const x = ws.getCell(r, col); x.fill = fill(cs); if (r === 4) x.border = { top: { style: 'medium', color: { argb: 'FF' + c } } }; });
  });

  // заголовки разделов и колонок (строки 8–9 повторяются на каждой странице при печати)
  const head = (title, A, c, cs, a) => {
    ws.mergeCells(8, a, 8, a + K - 1);
    Object.assign(ws.getCell(8, a), { value: `${title} — ${A.length}`, font: font({ s: 13, b: true, c: 'FFFFFF' }), fill: fill(c), alignment: { vertical: 'middle', indent: 1 } });
    COLS.forEach(([h], i) => Object.assign(ws.getCell(9, a + i), { value: h, font: font({ s: 10, b: true, c }), fill: fill(cs), border: box, alignment: { vertical: 'middle', horizontal: i === 2 || i === 4 ? 'left' : 'center' } }));
  };
  head('ПРИБЫТИЕ', I, C.gr, C.grS, 1);
  head('ОТПРАВЛЕНИЕ', O, C.or, C.orS, RX);
  ws.getRow(8).height = 24; ws.getRow(9).height = 20;

  const put = (e, j, a, isIn) => {
    const ov = other(e), bus = !isIn && e.bus && e.bus[camp.id];
    const st = ov ? ['→ ' + vgT(e.vg), C.vg, C.vgS] : e.done ? [isIn ? '✓ Заселён' : '✓ Выехал', C.gr, C.grS] : ['Ожидается', C.am, C.amS];
    const room = ov ? e.vgRoom || '' : e.block ? e.block + (e.room ? '-' + e.room : '') : '';
    const vals = [other(e) ? '' : NO.get(e), bus ? bus + (e.time ? ' / ' + e.time : '') : e.time || '', fio(e), e.emp || '', e.comp || '', room, st[0]];
    vals.forEach((v, i) => {
      const x = ws.getCell(10 + j, a + i);
      x.value = v; x.border = box;
      x.font = font({ s: 10, b: i === 2, c: ov && i < K - 1 ? C.mu : C.ink });
      x.alignment = { vertical: 'middle', horizontal: i === 2 || i === 4 ? 'left' : 'center', shrinkToFit: i === 2 || i === 4 };
      if (j % 2) x.fill = fill(C.zebra);
    });
    const s = ws.getCell(10 + j, a + K - 1); s.font = font({ s: 10, b: true, c: st[1] }); s.fill = fill(st[2]);
  };
  const empty = (a) => { ws.mergeCells(10, a, 10, a + K - 1); Object.assign(ws.getCell(10, a), { value: 'Записей нет', font: font({ i: true, c: C.mu }), alignment: { horizontal: 'center' }, border: box }); };
  if (I.length) I.forEach((e, j) => put(e, j, 1, true)); else empty(1);
  if (O.length) O.forEach((e, j) => put(e, j, RX, false)); else empty(RX);
  const rows = Math.max(I.length, O.length, 1);
  for (let j = 0; j < rows; j++) ws.getRow(10 + j).height = 18;
  const r = 10 + rows + 1;
  ws.getCell(r, 1).value = `Итого записей: ${L.length} · прибытие ${I.length}, отправление ${O.length}` + (nVg ? ` · в других ВГ ${nVg}` : '') + (O.some((e) => e.bus && e.bus[camp.id]) ? ' · время отправления: автобус / поезд' : '');
  ws.getCell(r, 1).font = font({ s: 9, i: true, c: C.mu });

  // второй лист — плоская таблица с фильтрами (для сортировки и поиска)
  const ws2 = wb.addWorksheet('Таблица', { views: [{ state: 'frozen', ySplit: 1 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const H2 = ['Тип', '№', 'Время', 'Фамилия', 'Имя', 'Таб. №', 'Компания', 'Блок', 'Комната', 'ВГ', 'Выезд до', 'Отмечен'];
  ws2.columns = [12, 5, 10, 18, 16, 11, 26, 8, 9, 16, 11, 10].map((w) => ({ width: w }));
  ws2.addRow(H2).eachCell((x) => { x.font = font({ b: true, c: 'FFFFFF', s: 10 }); x.fill = fill(C.navy); x.alignment = { horizontal: 'center', vertical: 'middle' }; });
  [...I, ...O].forEach((e) => ws2.addRow([e.type === 'in' ? 'Прибытие' : 'Отправление', e.n || '', e.time || '', e.sur || '', e.name || '', e.emp || '', e.comp || '', e.block || '', e.room || '',
    other(e) ? vgT(e.vg) + (e.vgRoom ? ' ' + e.vgRoom : '') : camp.title, e.out ? uiFdy(e.out) : '', e.done ? 'да' : 'нет']).eachCell((x) => { x.font = font({ s: 10 }); x.border = box; }));
  ws2.autoFilter = { from: 'A1', to: { row: 1, column: H2.length } };

  uiSaveFile(await wb.xlsx.writeBuffer(), D.split('-').reverse().join('_') + '_Enclosement_' + (camp.name || camp.id) + '.xlsx');
  return true;
}

// ───────── История изменений ─────────
// Каждое событие — отдельная запись { id, at — время (ISO), u — почта аккаунта, a — действие, d — подробности }.
// В облаке — таблица <городок>hist (supabase/history_rows.sql): записи только добавляются, править и удалять их нельзя.
// На компьютере — последние HIST_KEEP событий; более ранние «Данные → История изменений» догружает из облака.
const HIST_KEEP = 2000;
const uiHistHash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
// старые записи ({ t: '10.12.2026, 15:17:26', a, d } без номера) → новый вид; номер — из содержания, одинаковый на всех компьютерах
function uiHistOld(h) {
  if (h && h.id && h.at) return h;
  const t = String((h && h.t) || ''), m = t.match(/(\d{1,2})\.(\d{1,2})\.(\d{4}),?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const at = m ? new Date(+m[3], m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0)).toISOString() : '';
  return { id: 'h' + uiHistHash([t, h && h.a, h && h.d].join('|')), at, u: (h && h.u) || '', a: (h && h.a) || '', d: (h && h.d) || '' };
}
function uiHistFix(D) {
  const H = Array.isArray(D.hist) ? D.hist : [];
  if (H.length && H.every((h) => h && h.id && h.at) && H.length <= HIST_KEEP + 200) return D.hist;
  const seen = new Set();
  D.hist = H.filter(Boolean).map(uiHistOld).filter((h) => !seen.has(h.id) && seen.add(h.id))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, HIST_KEEP);
  return D.hist;
}
// добавить события (из облака, из соседней вкладки): без повторов, по времени, не больше HIST_KEEP
function uiHistMerge(D, list) {
  const H = uiHistFix(D), ids = new Set(H.map((h) => h.id));
  const add = (list || []).filter(Boolean).map(uiHistOld).filter((h) => !ids.has(h.id) && ids.add(h.id));
  if (!add.length) return H;
  D.hist = H.concat(add).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, HIST_KEEP);
  return D.hist;
}
// записать событие. soc — действие, разрешённое и «только просмотру» (комментарии)
function uiLog(a, d, soc) {
  if (typeof DB === 'undefined' || !DB) return;
  if (window.sbRole === 'viewer' && !soc) return;              // просмотр: правка всё равно будет отменена
  const H = Array.isArray(DB.hist) ? DB.hist : (DB.hist = []);
  const h = { id: 'h' + (window.newId ? newId() : Date.now() * 1000 + Math.floor(Math.random() * 1000)), at: new Date().toISOString(), u: window.sbEmail || '', a: String(a || ''), d: d == null ? '' : String(d) };
  H.unshift(h);
  (window.__histNew = window.__histNew || []).push(h.id);       // к последнему событию sync.js приложит «было / стало» — для отмены
  if (H.length > HIST_KEEP + 200) H.length = HIST_KEEP;
  window.__histMark = true;                                    // действие описано — автоописание для этих правок не нужно
  setTimeout(uiHistCheck, 1500);                               // набралось на архив — предложить скачать
}

// Автоописание: правка, для которой у действия нет своей записи в истории, всё равно попадает в историю —
// sync.js передаёт сюда изменённые записи (таблица, номер, было, стало).
const HIST_T = { rooms: 'комната', people: 'проживающий', assign: 'закрепление', book: 'бронь', enc: 'Enclosement', rates: 'оценка рейтинга' };
const HIST_TM = { rooms: 'комнаты', people: 'проживающие', assign: 'закрепления', book: 'брони', enc: 'Enclosement', rates: 'рейтинг' };
const HIST_ADD = { rooms: 'добавлена комната', people: 'добавлен проживающий', assign: 'добавлено закрепление:', book: 'добавлена бронь:', enc: 'добавлена запись Enclosement:', rates: 'поставлена оценка:' };
const HIST_DEL = { rooms: 'удалена комната', people: 'удалён проживающий', assign: 'удалено закрепление:', book: 'удалена бронь:', enc: 'удалена запись Enclosement:', rates: 'сброшена оценка:' };
const HIST_KV = { depts: 'Департаменты', companies: 'Компании', rating: 'Рейтинг', roles: 'Пользователи и доступ', prof: 'Ротация и смена сотрудников', staff: 'Справочник сотрудников', repDay: 'Рабочий день (закрытие отчёта)', histCut: 'Архив истории' };
const HIST_F = { cp: 'скопировано', st: 'Состояние', key: 'комната', name: 'имя', sur: 'фамилия', emp: 'таб. №', comp: 'компания', dept: 'департамент', wk: 'смена', shift: 'вахта', in: 'заезд', out: 'выезд', rot: 'ротация', cmt: 'комментарий', gone: 'выселен', from: 'с', to: 'по', done: 'отмечен', time: 'время', block: 'блок', room: 'комната', vg: 'ВГ', vgRoom: 'комната в ВГ', s: 'оценка', note: 'примечание', type: 'тип', date: 'дата', n: '№', third: 'третьим', b: 'блок', f: 'этаж', cap: 'мест', st: 'состояние' };
const HIST_SKIP = new Set(['id', 'at', 'upd', 'ts', 'snap', 'src', 'by', 'doneBy', 'mvFrom', 'mvAt']);
function uiHistVal(v) {
  if (v === undefined || v === null || v === '') return '—';
  if (v === true) return 'да';
  if (v === false) return 'нет';
  if (typeof v === 'string') { const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/); const s = m ? `${m[3]}.${m[2]}.${m[1]}` : v.replace(/\|/g, '-'); return s.length > 60 ? s.slice(0, 57) + '…' : s; }
  if (typeof v === 'object' && typeof ROOM_ST !== 'undefined' && ROOM_ST[v.s] && 'r' in v) return ROOM_ST[v.s].t + (v.r ? ' — ' + uiHistVal(v.r) : '');   // состояние комнаты
  if (typeof v === 'object') { const s = JSON.stringify(v); return s.length > 60 ? s.slice(0, 57) + '…' : s; }
  return String(v);
}
function uiHistWho(t, x) {
  if (!x) return '';
  if (t === 'rooms') return uiHistVal(x.key || '');
  const n = [x.sur, x.name].filter(Boolean).join(' ').trim() || (x.emp ? 'таб. № ' + x.emp : '');
  const r = x.key ? uiHistVal(x.key) : x.room ? [x.block, x.room].filter(Boolean).join('-') : '';
  return (n || 'без имени') + (r && r !== '—' ? ` (${r})` : '');
}
function uiHistFields(o, n) {
  const ks = [...new Set([...Object.keys(o || {}), ...Object.keys(n || {})])].filter((k) => !HIST_SKIP.has(k) && JSON.stringify(o[k] ?? null) !== JSON.stringify(n[k] ?? null));
  if (!ks.length) return '';
  if (ks.length > 6) return `изменено полей: ${ks.length}`;
  return ks.map((k) => `${HIST_F[k] || k}: ${uiHistVal(o[k])} → ${uiHistVal(n[k])}`).join(', ');
}
function uiHistKv(id, o, n) {
  const L = HIST_KV[id] || id, a = o && o.v, b = n && n.v;
  if (b === undefined) return `${L}: очищено`;
  if (Array.isArray(a) || Array.isArray(b)) {
    const A = Array.isArray(a) ? a : [], B = Array.isArray(b) ? b : [];
    if (B.length && typeof B[0] === 'object') return `${L}: ${A.length} → ${B.length} записей`;
    const add = B.filter((x) => !A.includes(x)), del = A.filter((x) => !B.includes(x));
    return `${L}: ` + [add.length ? 'добавлено ' + add.slice(0, 5).map((x) => `«${x}»`).join(', ') + (add.length > 5 ? ` и ещё ${add.length - 5}` : '') : '', del.length ? 'убрано ' + del.slice(0, 5).map((x) => `«${x}»`).join(', ') + (del.length > 5 ? ` и ещё ${del.length - 5}` : '') : ''].filter(Boolean).join('; ');
  }
  if (b && typeof b === 'object') {
    const A = (a && typeof a === 'object') ? a : {}, ks = [...new Set([...Object.keys(A), ...Object.keys(b)])].filter((k) => JSON.stringify(A[k] ?? null) !== JSON.stringify(b[k] ?? null));
    if (id === 'repDay') return `${L}: рабочий день ${uiHistVal(b.d)}`;
    if (ks.length > 5) return `${L}: изменено записей ${ks.length}`;
    return `${L}: ` + ks.map((k) => (A[k] === undefined ? `добавлено ${k}` : b[k] === undefined ? `убрано ${k}` : `${k}: ${uiHistFields(A[k] || {}, b[k] || {}) || 'изменено'}`)).join('; ');
  }
  return `${L}: ${uiHistVal(a)} → ${uiHistVal(b)}`;
}
// list: [[таблица, номер, было (JSON или undefined), стало (JSON или null)]] → { a, d } или null
function uiHistAuto(list) {
  const P = (j) => { try { return j == null ? undefined : JSON.parse(j); } catch (e) { return undefined; } };
  const rec = list.filter(([t]) => t !== 'kv'), kv = list.filter(([t]) => t === 'kv');
  const parts = kv.map(([, id, o, n]) => uiHistKv(id, P(o), P(n)));
  if (rec.length <= 5) {
    rec.forEach(([t, id, o, n]) => {
      const A = P(o), B = P(n), T = HIST_T[t] || t;
      if (!A && B) parts.push(`${(HIST_ADD[t] || 'добавлено: ' + T)} ${uiHistWho(t, B)}`);
      else if (A && !B) parts.push(`${(HIST_DEL[t] || 'удалено: ' + T)} ${uiHistWho(t, A)}`);
      else if (A && B) { const f = uiHistFields(A, B); if (f) parts.push(`${T} ${uiHistWho(t, B)}: ${f}`); }
    });
  } else {
    const by = {};
    rec.forEach(([t, , o, n]) => { const c = (by[t] = by[t] || [0, 0, 0]); c[o === undefined ? 0 : n === null ? 2 : 1]++; });
    Object.entries(by).forEach(([t, [a, u, d]]) => parts.push(`${HIST_TM[t] || t}: ` + [a && `добавлено ${a}`, u && `изменено ${u}`, d && `удалено ${d}`].filter(Boolean).join(', ')));
  }
  if (!parts.length) return null;
  return { a: rec.length > 5 ? 'Массовое изменение данных' : 'Изменение данных', d: parts.join('; ') };
}

// ───────── Архив истории ─────────
// Набралось HIST_LIM событий — компьютер, на котором это случилось, предлагает скачать архив (Excel) и начать
// историю заново. На сайте архивные события больше не показываются (DB.histCut — общий для всех компьютеров);
// в облаке они остаются (их нельзя удалить) — запасная копия на случай потери файла.
const HIST_LIM = 300;
let uiHistCutC = null, uiHistCutS = null;
function uiHistHidden(h) {
  const c = typeof DB !== 'undefined' && DB && DB.histCut;
  if (!c || !c.at || !h || (h.at || '') > c.at) return false;
  if (uiHistCutC !== c) { uiHistCutC = c; uiHistCutS = new Set(c.ids || []); }
  return uiHistCutS.has(h.id) || (h.at || '') <= (c.old || '');
}
const uiHistNow = (D) => uiHistFix(D).filter((h) => !uiHistHidden(h));
// администратор назначен (таблица admins), а вошедший — не он: импорт файлов, выгрузка и архив истории недоступны.
// Администратора нет — всё как раньше (у всех с полным доступом)
const uiAdmOnly = () => !window.sbIsAdmin && Object.keys((window.sbAdmins && window.sbAdmins()) || {}).length > 0;
const UI_ADM_MSG = 'Только администратор';
let uiHistAsked = 0;
function uiHistCheck() {
  if (window.sbRole === 'viewer' || uiAdmOnly() || typeof DB === 'undefined' || !DB) return;
  const n = uiHistNow(DB).length;
  if (n < HIST_LIM || Date.now() - uiHistAsked < 30 * 60e3) return;
  const d = document.getElementById('uidlg');
  if (d && d.style.display === 'block') return;
  uiHistAsked = Date.now();
  uiDialog({
    title: 'История изменений заполнена',
    body: `<p>В истории <b>${n}</b> событий. Скачайте архив в Excel: в нём всё, что было (когда, кто, что сделал). После этого история на сайте начнётся заново.</p><p class="mu">Файл сохраните — это и есть архив. Если нажать «Позже», напомню через 30 минут; история при этом не теряется.</p>`,
    ok: 'Скачать архив и начать заново', cancel: 'Позже',
  }).then((ok) => { if (ok) uiHistArchive(); });
}
// красиво оформленная история: лист «История» и лист «Итоги» (кто сколько, какие действия)
async function uiHistXlsx(L, title, fname) {
  if (uiAdmOnly()) { if (typeof toast === 'function') toast('Скачать историю может только администратор'); return false; }
  try { await uiNeedExcelJS(); } catch (e) { alert('История: ' + e.message); return false; }
  const nm = (u) => (u ? (DB.roles || {})[u]?.name || u : '—');
  const wb = new ExcelJS.Workbook(), F = 'Arial', NAVY = 'FF1F3A5F';
  const ws = wb.addWorksheet('История', { views: [{ state: 'frozen', ySplit: 4 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  ws.columns = [12, 8, 20, 28, 26, 90].map((width) => ({ width }));
  ws.mergeCells('A1:F1'); Object.assign(ws.getCell('A1'), { value: title, font: { name: F, size: 15, bold: true, color: { argb: NAVY } } });
  const at = L.map((h) => h.at).filter(Boolean).sort(), dt = (s) => new Date(s).toLocaleString('ru-RU');
  ws.mergeCells('A2:F2'); Object.assign(ws.getCell('A2'), { value: `${CAMP.title || CAMP.name || ''} · событий: ${L.length}${at.length ? ` · с ${dt(at[0])} по ${dt(at[at.length - 1])}` : ''} · выгружено ${dt(new Date().toISOString())}`, font: { name: F, size: 10, color: { argb: 'FF6B7280' } } });
  const hr = ws.getRow(4); hr.values = ['Дата', 'Время', 'Кто', 'Почта', 'Действие', 'Подробности']; hr.height = 22;
  hr.eachCell((c) => { c.font = { name: F, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; c.alignment = { vertical: 'middle', horizontal: 'center' }; });
  const box = { top: { style: 'thin', color: { argb: 'FFD9DEE7' } }, bottom: { style: 'thin', color: { argb: 'FFD9DEE7' } }, left: { style: 'thin', color: { argb: 'FFD9DEE7' } }, right: { style: 'thin', color: { argb: 'FFD9DEE7' } } };
  L.forEach((h, i) => {
    const d = new Date(h.at), ok = h.at && !isNaN(d);
    const r = ws.addRow([ok ? d.toLocaleDateString('ru-RU') : '', ok ? d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '', nm(h.u), h.u || '', h.a, h.d]);
    r.eachCell({ includeEmpty: true }, (c, k) => { c.font = { name: F, size: 10, bold: k === 3 || k === 5 }; c.border = box; c.alignment = { vertical: 'top', wrapText: k === 6, horizontal: k <= 2 ? 'center' : 'left' }; if (i % 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F7FA' } }; });
  });
  ws.autoFilter = { from: 'A4', to: { row: 4 + L.length, column: 6 } };
  // итоги
  const s = wb.addWorksheet('Итоги');
  s.columns = [34, 14].map((width) => ({ width }));
  const block = (r, head, M) => {
    const h = s.getRow(r); h.values = [head, 'Событий']; h.eachCell((c) => { c.font = { name: F, bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } }; });
    [...M.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, v], i) => { const x = s.getRow(r + 1 + i); x.values = [k, v]; x.eachCell((c) => { c.font = { name: F, size: 10 }; c.border = box; }); });
    return r + M.size + 3;
  };
  const cnt = (f) => L.reduce((m, h) => m.set(f(h), (m.get(f(h)) || 0) + 1), new Map());
  Object.assign(s.getCell('A1'), { value: 'Итоги', font: { name: F, size: 15, bold: true, color: { argb: NAVY } } });
  block(block(3, 'Кто', cnt((h) => nm(h.u))), 'Действие', cnt((h) => h.a));
  uiSaveFile(await wb.xlsx.writeBuffer(), fname);
  return true;
}
async function uiHistArchive() {
  if (uiAdmOnly()) return typeof toast === 'function' && toast('Скачать архив и очистить историю может только администратор');
  const L = uiHistNow(DB);
  if (!L.length) return;
  const day = (s) => (s || '').slice(0, 10), from = day(L[L.length - 1].at), to = day(L[0].at);
  if (!(await uiHistXlsx(L, 'Архив истории изменений', `History_${CAMP.name || CAMP.id}_${from}_${to}.xlsx`))) return;
  const prev = DB.histCut || {};
  DB.histCut = { at: L[0].at, old: prev.at || '', ids: L.map((h) => h.id), n: L.length, by: window.sbEmail || '', when: new Date().toISOString() };
  DB.hist = uiHistFix(DB).filter((h) => !uiHistHidden(h));          // на компьютере архивное больше не держим
  uiLog('Архив истории', `скачан архив: ${L.length} событий с ${from.split('-').reverse().join('.')} по ${to.split('-').reverse().join('.')}; история начата заново`);
  save();
  if (typeof go === 'function' && typeof S !== 'undefined') go(S.page); else if (typeof render === 'function') render();
  toast('Архив скачан, история начата заново');
}

// ───────── Подсказка «?» ─────────
// Длинные пояснения не занимают место: значок «?», текст — при наведении мыши или нажатии (на телефоне)
function uiTip(text, label) {
  return `<span class="tip" tabindex="0" onclick="event.stopPropagation();event.preventDefault()"><span class="tip-i">?</span>${label ? `<span class="tip-l">${label}</span>` : ''}<span class="tip-b" role="tooltip">${text}</span></span>`;
}
// подсказка не должна уходить за край экрана: открываем влево, если справа мало места
document.addEventListener('mouseover', (e) => { const t = e.target.closest && e.target.closest('.tip'); if (t) t.classList.toggle('l', t.getBoundingClientRect().left > window.innerWidth - 340); });
document.addEventListener('focusin', (e) => { const t = e.target.closest && e.target.closest('.tip'); if (t) t.classList.toggle('l', t.getBoundingClientRect().left > window.innerWidth - 340); });

// ───────── СТАТУС КОМНАТЫ ─────────
// «Уборка», «Ремонт», «Неисправно» (+ причина) — в записи комнаты (r.st), синхронизируется вместе с комнатой.
// Такая комната не предлагается для заселения (поиск мест, выбор комнаты в Enclosement, «свободные» на «Блоках»);
// заселить можно — после предупреждения. Кто уже живёт — остаётся.
const ROOM_ST = { clean: { t: 'Уборка', c: 'y' }, repair: { t: 'Ремонт', c: 'r' }, broken: { t: 'Неисправно', c: 'r' } };
const uiRoomSt = (r) => { const s = r && r.st; return s && ROOM_ST[s.s] ? s : null; };
const uiRoomStText = (r) => { const s = uiRoomSt(r); return s ? ROOM_ST[s.s].t + (s.r ? ' — ' + s.r : '') : ''; };
function uiRoomStTag(r) {
  const s = uiRoomSt(r);
  if (!s) return '';
  return `<span class="c ${ROOM_ST[s.s].c} rst" title="${uiEsc(uiRoomStText(r))}">${ROOM_ST[s.s].t}</span>`;
}
// предупреждение перед заселением / переселением в неготовую комнату; true — можно продолжать
async function uiRoomStOk(db, key, who) {
  const r = db.rooms && db.rooms[key], s = uiRoomSt(r);
  if (!s) return true;
  return uiDialog({
    title: `Комната ${String(key).replace('|', '-')}: ${ROOM_ST[s.s].t.toLowerCase()}`,
    body: `<p>Комната отмечена как <b>«${uiEsc(ROOM_ST[s.s].t)}»</b>${s.r ? `: ${uiEsc(s.r)}` : ''}.</p>
      <p>${who ? `Всё равно поселить <b>${uiEsc(who)}</b> сюда?` : 'Всё равно заселить?'}</p>`,
    ok: 'Всё равно заселить', cancel: 'Отмена', danger: true,
  });
}

// ───────── ОТМЕНА ДЕЙСТВИЯ ─────────
// sync.js при каждой сверке знает, какие записи изменило действие (было → стало), и передаёт их сюда вместе
// с событием истории. 10 минут у события в «Истории» есть кнопка «Отменить» — записи возвращаются к «было».
// Хранится в localStorage (общий для вкладок «Проживание» и Enclosement), только в этом браузере — то есть свои действия.
// Если запись после действия уже изменили (другой человек или вы сами) — отмена не делается, сайт объясняет почему.
const UNDO_MIN = 10, UNDO_MAX = 80;                              // минут; записей в одном действии
const UNDO_NO = /^(Импорт|Архив истории|Восстановление|Отмена|Сообщение|Комментарий)/;
const uiUndoKey = () => (window.CAMP ? CAMP.ls : 'adr') + '_undo';
function uiUndoAll() {
  let M = {};
  try { M = JSON.parse(localStorage.getItem(uiUndoKey()) || '{}') || {}; } catch (e) { M = {}; }
  const t = Date.now() - UNDO_MIN * 60000;
  Object.keys(M).forEach((k) => { if (!M[k] || M[k].at < t) delete M[k]; });
  return M;
}
function uiUndoSave(M) {
  try { localStorage.setItem(uiUndoKey(), JSON.stringify(M)); }
  catch (e) { try { localStorage.removeItem(uiUndoKey()); } catch (x) { /* нет места — без отмены */ } }
}
// ch: [[таблица, номер, было (JSON или undefined), стало (JSON или null)], ...]
function uiUndoKeep(ch) {
  const ids = window.__histNew || [];
  window.__histNew = [];
  const id = ids[0], h = id && (DB.hist || []).find((x) => x.id === id);          // первое событие действия (заселение, а не оценка при нём)
  if (!h || UNDO_NO.test(h.a) || !ch.length || ch.length > UNDO_MAX) return;
  if (ch.some(([t, k]) => t === 'kv' && /^(staff|hist|histCut|roles)$/.test(k))) return;
  const L = ch.map(([t, k, b, a]) => [t, k, b == null ? null : b, a == null ? null : a]);
  if (JSON.stringify(L).length > 300000) return;
  const M = uiUndoAll();
  M[id] = { at: Date.now(), u: h.u || '', ch: L };
  uiUndoSave(M);
}
const uiUndoCan = (h) => !!(h && window.sbRows && !(window.sbRole === 'viewer') && uiUndoAll()[h.id] && (h.u || '') === (window.sbEmail || ''));
// понятное название записи для сообщения «уже изменили»
function uiUndoWhat(t, k, j) {
  let x = null;
  try { x = j ? JSON.parse(j) : null; } catch (e) { x = null; }
  if (t === 'kv') return (HIST_KV[k] || k);
  const nm = x && [x.name, x.sur].filter(Boolean).join(' ');
  const room = x && (x.key ? String(x.key).replace('|', '-') : x.block ? x.block + (x.room ? '-' + x.room : '') : '');
  return (HIST_T[t] || t) + (nm ? ' ' + nm : '') + (room ? ' (' + room + ')' : t === 'rooms' ? ' ' + String(k).replace('|', '-') : '');
}
async function uiUndo(id) {
  if (typeof load === 'function' && typeof mut === 'function') load();          // Enclosement: свежая база
  const M = uiUndoAll(), u = M[id], h = uiHistNow(DB).find((x) => x.id === id);
  const say = (m) => (typeof toast === 'function' ? toast(m) : alert(m));
  if (!u || !h) return say('Отменить уже нельзя: прошло больше ' + UNDO_MIN + ' минут');
  const cur = (t, k) => { const m = (C[t] = C[t] || window.sbRows(t)); return m.has(k) ? m.get(k) : null; };
  let C = {};
  const busy = () => { C = {}; return u.ch.filter(([t, k, , a]) => cur(t, k) !== a); };
  let bad = busy();
  if (!bad.length) {
    const ok = await uiDialog({
      title: 'Отменить действие?',
      body: `<p><b>${uiEsc(h.a)}</b>${h.d ? ': ' + uiEsc(h.d) : ''}</p><p>Данные вернутся к состоянию до этого действия. Отмена тоже запишется в историю.</p>`,
      ok: 'Отменить действие', cancel: 'Нет',
    });
    if (!ok) return;
    if (typeof load === 'function' && typeof mut === 'function') load();
    bad = busy();
  }
  if (bad.length) {
    await uiDialog({
      title: 'Отменить нельзя',
      body: `<p>После этого действия записи уже изменились — отмена затёрла бы более новые данные:</p>
        <ul>${bad.slice(0, 8).map(([t, k, b, a]) => `<li>${uiEsc(uiUndoWhat(t, k, cur(t, k) || a || b))}</li>`).join('')}</ul>
        <p>Исправьте вручную.</p>`,
      ok: 'Понятно', cancel: '',
    });
    return;
  }
  const apply = () => {
    u.ch.slice().reverse().forEach(([t, k, b]) => window.sbApply(t, k, b));
    uiLog('Отмена', `${h.a}${h.d ? ': ' + h.d : ''}`);
  };
  delete M[id];
  uiUndoSave(M);
  if (typeof mut === 'function') mut(apply);
  else { apply(); if (typeof refresh === 'function') refresh(); }
  say('Действие отменено');
}

// ── жильцы других городков: поиск и сообщение о переселении ──
// Данные других городков читаются из облака (только чтение) и кэшируются на 2 минуты.
const XC = { at: 0, L: null, busy: null };
const uiXEmp = (e) => String(e ?? '').trim().replace(/\s+/g, '').replace(/^0+(?=\d)/, '').toLowerCase();
async function uiXPeople(force) {
  if (!window.sbCamp || !sbCamp.ok()) return null;
  if (!force && XC.L && Date.now() - XC.at < 120000) return XC.L;
  if (XC.busy) return XC.busy;
  XC.busy = (async () => {
    const out = [];
    for (const c of CAMP_LIST.filter((x) => x.id !== CAMP.id)) {
      try {
        const rows = await sbCamp.fetch(c.prefix, 'people');
        rows.forEach((r) => { const p = r && r.data; if (p && p.key && !p.gone && (p.name || p.sur)) out.push({ ...p, xc: c.id, xt: c.title }); });
      } catch (e) { console.warn('Жильцы ' + c.title + ' не загружены:', (e && e.message) || e); }
    }
    XC.L = out; XC.at = Date.now();
    return out;
  })();
  try { return await XC.busy; } finally { XC.busy = null; }
}
// тот же человек: по табельному №, а если его нет у одного из двух — по имени и фамилии
function uiXSame(a, b) {
  const ea = uiXEmp(a.emp), eb = uiXEmp(b.emp);
  if (ea && eb) return ea === eb;
  if (!(a.name && a.sur && b.name && b.sur)) return false;
  // кириллица = латиница (Дильназ = Dilnaz), порядок слов не важен
  const k = (x) => (x.name + ' ' + x.sur).split(/\s+/).filter(Boolean).map(uiNrm).sort().join(' ');
  return k(a) === k(b);
}
const uiXRoom = (k) => String(k || '').replace('|', '-');
// после заселения: человек ещё числится в другом городке — сообщаем ресепшену того городка
async function uiXMove(p) {
  let L;
  try { L = await uiXPeople(true); } catch (e) { return; }
  const F = (L || []).filter((x) => uiXSame(x, p));
  if (!F.length) return;
  const who = [p.name, p.sur].filter(Boolean).join(' ') + (p.emp ? ' (таб. ' + p.emp + ')' : '');
  const here = CAMP.title + ', комната ' + uiXRoom(p.key);
  const ok = await uiDialog({
    title: 'Переселение из другого городка',
    body: `<p><b>${esc(who)}</b> ещё числится ${F.map((x) => `в <b>${esc(x.xt)}</b>, комната <b>${esc(uiXRoom(x.key))}</b>`).join(' и ')}.</p>
      <p>Отправить ресепшену ${F.length > 1 ? 'этих городков' : 'этого городка'} сообщение о выселении там?</p>`,
    ok: 'Отправить сообщение', cancel: 'Не отправлять',
  });
  if (!ok) return;
  DB.msgs = DB.msgs || [];
  const at = new Date().toISOString();
  [...new Set(F.map((x) => x.xc))].forEach((c, i) => {
    const rooms = F.filter((x) => x.xc === c).map((x) => uiXRoom(x.key)).join(', ');
    // xmv — данные для кнопки «Выселить» у получателя: кого (id жильцов того городка) и куда переселён
    const X = F.filter((x) => x.xc === c);
    DB.msgs.push({ id: Date.now() * 10 + i, from: window.sbEmail || 'local', camp: CAMP.id, to: 'camp:' + c, at, read: [window.sbEmail || 'local'],
      xmv: { ids: X.map((x) => x.id), name: p.name || '', sur: p.sur || '', emp: p.emp || '', camp: CAMP.id, room: uiXRoom(p.key) },
      text: `Переселение: ${who} теперь живёт в ${here}. У вас ещё числится в комнате ${rooms} — выселите, пожалуйста.` });
  });
  if (typeof log === 'function') log('Сообщение о переселении', `${who}: ${F.map((x) => x.xt + ' ' + uiXRoom(x.key)).join(', ')}`);
  save();
  XC.L = null;
  if (typeof toast === 'function') toast('Сообщение отправлено');
}
