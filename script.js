const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? '').replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])
    );
let DB = { rooms: {}, people: [], assign: [], hist: [], nid: 1, book: [] };
let DBV = 0; // версия данных: растёт при каждом сохранении и изменении из облака (по ней сбрасываются кэши)
try {
  Object.assign(DB, JSON.parse(localStorage.getItem(CAMP.ls) || '{}'));
} catch (e) {}
const save = () => {
  DBV++;
  try { NS_LV++; } catch (e) {}
  if (window.sbRole === 'viewer') return roRevert(); // режим просмотра
  try {
    localStorage.setItem(CAMP.ls, JSON.stringify(DB));
  } catch (e) {
    alert('⚠ Не удалось сохранить данные (память браузера переполнена). Скачайте резервную копию: Данные → Резервная копия.');
  }
  if (window.sbPush) sbPush(); // отправка в облако (sync.js)
  try { nsWarm(); } catch (e) {}
  try { navBadge(); } catch (e) {}
};
const S = {
  page: 'dashboard',
  blk: '',
  q: '',
  dept: '',
  fl: 0,
  free: false,
  open: null,
  mt: 'res',
  dashDept: '',
  dashComp: '',
  dashBlk: '',
  dashEmpty: false,
};
const iso = (d) =>
    new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10),
  today = () => uiOpDay();                         // рабочий день: меняется только кнопкой «Закрыть отчёт»
const addDays = (s, n) => {
  const d = new Date(s + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return iso(d);
};
const diff = (s) =>
  Math.round(
    (new Date(s + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5
  );
const fd = (s) => (s ? s.split('-').reverse().slice(0, 2).join('.') : '—');
// история изменений: кто, когда, что (ui.js → uiLog)
const log = (a, d, soc) => uiLog(a, d, soc);
const toast = (m) => {
  const t = $('#toast');
  t.textContent = m;
  t.style.display = 'block';
  setTimeout(() => (t.style.display = 'none'), 2200);
};
const BL = () =>
  [...new Set(Object.values(DB.rooms).map((r) => r.b))].sort((a, b) =>
    a.localeCompare(b, 0, { numeric: true })
  );
  const depts = () => {
    if (!DB.depts) {
      const seed = [
        ...new Set(
          Object.values(DB.rooms)
            .map((r) => r.dept)
            .concat(DB.people.map((p) => p.dept))
            .filter(Boolean)
        ),
      ];
      if (!seed.length) return [];
      DB.depts = seed;
      save();
    }
    return [...DB.depts].sort((a, b) => a.localeCompare(b, 'ru'));
  };
const idx = (arr) => {
  const m = {};
  arr.forEach((p) => (m[p.key] ??= []).push(p));
  return m;
};
const nm = (p) => (p.name + ' ' + p.sur).trim();
const opts = (a, sel, all) =>
  (all ? `<option value="">${all}</option>` : '') +
  a
    .map((x) => `<option ${x == sel ? 'selected' : ''}>${esc(x)}</option>`)
    .join('');
function chip(p) {
  if (!p.out) return '<span class="c n">нет даты</span>';
  const d = diff(p.out);
  if (d < 0) return `<span class="c r">просрочен ${-d}д</span>`;
  if (d == 0) return '<span class="c r">выезд сегодня</span>';
  return `<span class="c ${d <= 2 ? 'r' : d <= 5 ? 'y' : 'g'}">${d} дн.</span>`;
}
const shB = (s) => (s ? `<span class="sh ${s}" title="Вахта ${s}">${s}</span>` : '');
// смена жильца на карточке комнаты: Д — день, Н — ночь (из записи или запомненная для человека)
const wkOf = (p) => p.wk || (typeof profGet === 'function' && profGet(DB, p)?.wk) || '';
const wkB = (p) => { const w = wkOf(p); return w === 'day' ? '<span class="wkb D" title="Дневная смена">Д</span>' : w === 'night' ? '<span class="wkb N" title="Ночная смена">Н</span>' : ''; };
const kd = (k) => String(k).replace('|', '-');
// значение для подстановки в onclick='…' (кавычки в именах не ломают разметку)
const qa = (s) => encodeURIComponent(String(s)).replace(/'/g, '%27');
// табельный номер: без пробелов и ведущих нулей
const normEmp = (e) => String(e ?? '').trim().replace(/\s+/g, '').replace(/^0+(?=\d)/, '').toLowerCase();
const fld = (label, input, cls) => `<label class="fld${cls ? ' ' + cls : ''}"><span>${label}</span>${input}</label>`;
const tw = (head, rows, more) => `<div class="tw"><table><thead><tr>${head.map((h) => (typeof h === 'string' ? `<th>${h}</th>` : `<th class="${h[1]}">${h[0]}</th>`)).join('')}</tr></thead><tbody>${rows}</tbody></table>${more ? `<div class="more">${more}</div>` : ''}</div>`;
const noRows = (n, t) => `<tr><td colspan="${n}" class="mu" style="text-align:center;padding:28px">${t || 'Ничего не найдено'}</td></tr>`;
const fileBtn = (label, accept, handler, primary) => `<label class="b${primary ? ' p' : ''}">${ico('up', 'sm')}${label}<input type="file" class="hid" accept="${accept}" onchange="${handler};this.value=''"></label>`;
// импорт файлов (ADR, справочник, WFM, POB, восстановление копии): когда назначен администратор — только он
const canImport = () => canEdit() && !uiAdmOnly();
const IMP_NO = 'Импорт файлов — только администратор';
const impBtn = (label, accept, handler, primary) => (canImport() ? fileBtn(label, accept, handler, primary) : `<div class="mu imp-no">${ico('shield', 'sm')}${IMP_NO}</div>`);
const impOk = () => (canImport() ? true : (toast(canEdit() ? IMP_NO : 'Режим просмотра: изменять данные нельзя'), false));

// ───────── РЕЙТИНГ ЖИЛЬЦОВ ─────────
// Хранится отдельно от проживания (DB.rating), чтобы оценка оставалась после выселения и повторного заезда.
// Ключ — табельный номер, а если его нет — имя и фамилия.
const rts = () => DB.rating || (DB.rating = {});
const rk = uiRk; // общий ключ с Enclosement (ui.js)
const rOf = (p) => rts()[rk(p)] || null;
function stars(s, key, big) {
  const ed = key != null;
  return `<span class="stars${ed ? ' ed' : ''}${big ? ' lg' : ''}" ${ed ? 'title="Нажмите, чтобы оценить"' : ''}>` +
    [1, 2, 3, 4, 5].map((i) => `<svg viewBox="0 0 24 24" class="${i <= (s || 0) ? 'on' : ''}"${ed ? ` onclick="event.stopPropagation();rate('${qa(key)}',${i})"` : ''}><path d="${'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z'}"/></svg>`).join('') +
    '</span>';
}
// те же звёзды текстом — для длинных таблиц (в 5 раз легче для браузера, чем картинки)
function starsLite(s, key) {
  const ed = key != null;
  return `<span class="stars${ed ? ' ed' : ''}"${ed ? ` title="Нажмите, чтобы оценить" onclick="event.stopPropagation();const i=event.target.dataset.i;if(i)rate('${qa(key)}',+i)"` : ''}>` +
    [1, 2, 3, 4, 5].map((i) => `<i data-i="${i}"${i <= (s || 0) ? ' class="on"' : ''}>★</i>`).join('') + '</span>';
}
// найти человека (жильца, бронь или уже оценённого) по ключу рейтинга
function rPerson(key) {
  return DB.people.find((p) => rk(p) === key) || bk().find((p) => rk(p) === key) || rts()[key] || null;
}
function rate(k, s) {
  const key = decodeURIComponent(k), p = rPerson(key);
  if (!p) return;
  const R = rts(), o = R[key] || {};
  R[key] = { ...o, s, name: p.name || '', sur: p.sur || '', emp: p.emp || '', comp: p.comp || '', dept: p.dept || '', upd: today() };
  log('Рейтинг', `${nm(p)}: ${s}/5`);
  save();
  toast(`Оценка ${nm(p)}: ${s} из 5`);
  rerender();
}
function rateNote(k) {
  const key = decodeURIComponent(k), p = rPerson(key);
  if (!p) return;
  const r = rts()[key] || {};
  $('#md').innerHTML = `<div class="mh"><div><h2>Оценка жильца</h2><div class="mu">${esc(nm(p))}${p.emp ? ' · таб. № ' + esc(p.emp) : ''}</div></div>
    <button class="b g ic x" onclick="rateClose()">${ico('x')}</button></div>
    <div class="row" id="rt-s" data-s="${r.s || 0}">${[1, 2, 3, 4, 5].map((i) => `<button class="b s ${i == r.s ? 'p' : ''}" onclick="document.getElementById('rt-s').dataset.s=${i};this.parentNode.querySelectorAll('button').forEach((b,j)=>b.classList.toggle('p',j+1==${i}))">${i}</button>`).join('')}
      <span class="mu">1 — плохо, 5 — отлично</span></div>
    ${fld('Комментарий (нарушения, порядок в комнате, отзывы)', `<textarea id="rt-n" rows="4" placeholder="Например: порядок в комнате, без замечаний">${esc(r.note || '')}</textarea>`)}
    <div class="mf">${r.s ? `<button class="b d" style="margin-right:auto" onclick="rateDel('${qa(key)}')">Сбросить оценку</button>` : ''}
      <button class="b" onclick="rateClose()">Отмена</button><button class="b p" onclick="rateSave('${qa(key)}')">Сохранить</button></div>`;
  S.rtRoom = S.open; // вернуться в карточку комнаты после сохранения
  S.open = null;
  $('#ov').classList.add('on');
}
function rateClose() {
  const k = S.rtRoom;
  S.rtRoom = null;
  closeM();
  if (k && DB.rooms[k]) openRoom(k);
}
function rateSave(k) {
  const key = decodeURIComponent(k), p = rPerson(key), s = +$('#rt-s').dataset.s;
  if (!s) return toast('Выберите оценку от 1 до 5');
  const R = rts();
  R[key] = { ...(R[key] || {}), s, note: $('#rt-n').value.trim(), name: p.name || '', sur: p.sur || '', emp: p.emp || '', comp: p.comp || '', dept: p.dept || '', upd: today() };
  log('Рейтинг', `${nm(p)}: ${s}/5`);
  save(); toast('Оценка сохранена'); go(S.page); rateClose();
}
function rateDel(k) {
  const key = decodeURIComponent(k);
  const o = rts()[key];
  delete rts()[key];
  log('Рейтинг', `${o ? nm(o) : key}: оценка сброшена`);
  save(); toast('Оценка сброшена'); go(S.page); rateClose();
}
// перерисовать текущую страницу и открытую карточку комнаты
function rerender() {
  go(S.page);
  if (S.open && DB.rooms[S.open]) openRoom(S.open);
}

// ───────── ИМПОРТ EXCEL ─────────
// человек на изоляции (в ADR вместо компании — «изоляция»): компания и таб. № — из прежней записи, справочника,
// списка активных сотрудников. Таб. № по ФИО — только если у всех однофамильцев с этим ФИО он один и тот же
function isoWho(x, prev) {
  const o = { comp: '', emp: '' };
  if (prev && prev.comp && !uiIsol(prev.comp)) o.comp = prev.comp;
  if (prev && prev.emp) o.emp = prev.emp;
  const s = staffByEmp(x.emp), f = s ? null : staffFor(x);
  const A = actByEmp(x.emp) ? [actByEmp(x.emp)] : ACT.L.length ? (actIx().byN.get(nmK(nm(x))) || []).map((y) => y.p) : [];
  const one = (L) => { const u = [...new Set(L.filter(Boolean))]; return u.length === 1 ? u[0] : ''; };
  o.comp = o.comp || (s && s.comp) || (f && f.c) || (A[0] && A[0].comp) || '';
  o.emp = o.emp || (s && s.emp) || (f && f.e) || one(A.map((y) => y.emp)) || '';
  return o;
}
// столбец департамента в ADR: «день» / «ночь» — смена сотрудника, «обучение» — комментарий; в департаменте их не оставляем
const DEPT_NOTE = /^(?:[\d\s.,/\\-]+|(?:до|с|со|по|овер|over|завтра|сегодня|послезавтра)(?=$|[\s\d.,/])[\s\S]*)$|(?:^|\s)ключ(?:и|ей)?(?=$|[\s.,])|нужен|нужна|сломан|не работает|нет кровати/i;
// ключ сравнения департаментов: «Admin» = «ADMIN», «MMA» (латиница) = «ММА» (кириллица), «PLANT1, 2» = «PLANT1 2»,
// «Повара и помощники поваров» = «Повара, помощники поваров», переносы строк и лишние пробелы не важны
const DK_LAT = { а: 'a', в: 'b', е: 'e', ё: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x' };
const deptKey = (s) => unmix(String(s || '')).toLowerCase().replace(/[авеёкмнорстух]/g, (c) => DK_LAT[c])
  .replace(/[^\p{L}\p{N}&]+/gu, ' ').replace(/(^|\s)(и|and)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
const deptRules = () => DB.deptRules || (DB.deptRules = { map: {}, del: [] });
// Варианты одного департамента → одно написание во всех записях (комнаты, жильцы, брони, справочник).
// Написание: выбранное раньше (объединение на странице «Департаменты» или прошлый импорт), иначе самое частое.
// Удалённые на странице «Департаменты» — очищаются. Возвращает число изменённых записей.
function deptNorm(rooms, people, book) {
  const R0 = deptRules(), map = { ...(R0.map || {}) }, del = new Set(R0.del || []), cnt = {};
  const all = [...rooms, ...people, ...book];
  all.forEach((o) => {
    if (!o.dept) return;
    const v = unmix(String(o.dept)).replace(/\s+/g, ' ').trim(), k = deptKey(v);
    if (!k) return;
    ((cnt[k] = cnt[k] || {})[v] = (cnt[k][v] || 0) + 1);
  });
  let ch = 0, rule = false;
  Object.entries(cnt).forEach(([k, vs]) => {
    if (map[k] || del.has(k)) return;
    const best = Object.entries(vs).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    if (Object.keys(vs).length > 1) { map[k] = best; rule = true; }   // вариантов несколько — запоминаем выбранное написание
  });
  all.forEach((o) => {
    if (!o.dept) return;
    const v = unmix(String(o.dept)).replace(/\s+/g, ' ').trim(), k = deptKey(v);
    const to = del.has(k) ? '' : map[k] || v;
    if (to !== o.dept) { o.dept = to; ch++; }
  });
  if (rule) DB.deptRules = { map, del: [...del] };
  return ch;
}
// справочник департаментов: по одному названию на вариант, без удалённых и пометок
function deptList(L) {
  const R0 = deptRules(), del = new Set(R0.del || []), seen = new Map();
  L.forEach((d) => {
    const v = unmix(String(d || '')).replace(/\s+/g, ' ').trim(), k = deptKey(v);
    if (!k || del.has(k) || DEPT_NOTE.test(v)) return;
    const to = (R0.map || {})[k] || v, k2 = deptKey(to);            // объединённые — под названием, в которое объединили
    if (!seen.has(k2)) seen.set(k2, to);
  });
  return [...seen.values()];
}
function deptParse(raw) {
  let wk = '';
  const cm = [];
  const dept = String(raw || '')
    .replace(/(^|[^а-яёa-z])(д[еe]нь|н[оo]чь|[оo]бучени[еe]|day|night|(?:дн[еe]вн|н[оo]чн)ая(?:\s+смена)?)(?=$|[^а-яёa-z])/gi, (m, pre, w) => {
      const l = w.toLowerCase();
      if (l.startsWith('д') || l.startsWith('day')) wk = 'day'; else if (l.startsWith('н') || l.startsWith('night')) wk = 'night'; else if (!cm.includes('обучение')) cm.push('обучение');
      return pre;
    })
    .replace(/\([\s,;/]*\)/g, ' ').replace(/\s*[,;/]\s*(?=[,;/]|$)/g, '').replace(/^[\s,;/\-–—]+|[\s,;/\-–—]+$/g, '').replace(/\s{2,}/g, ' ').trim();
  // пометка о сроке или о комнате вместо департамента («до 15», «12,12», «до завтра», «1 ключ», «нужен ремонт») — в комментарий
  if (dept && DEPT_NOTE.test(dept)) return { dept: '', wk, cmt: [...cm, dept].join(', ') };
  return { dept, wk, cmt: cm.join(', ') };
}
// пометки рядом с именем в ADR: «ночь» / «день» — смена, «ключ» — заметка. Возвращает [имя без пометок, смена, заметки]
function nameTags(raw) {
  let wk = '';
  const notes = [];
  const s = String(raw || '').replace(/(^|[^а-яёa-z])(д[еe]нь|н[оo]чь|ключ)(?=$|[^а-яёa-z])/gi, (m, pre, w) => {
    const l = w.toLowerCase();
    if (l[0] === 'д') wk = 'day'; else if (l[0] === 'н') wk = 'night'; else notes.push('ключ');
    return pre;
  }).replace(/\s{2,}/g, ' ').trim();
  return [s, wk, notes];
}
// обратно в ADR: смена и комментарий возвращаются в столбец департамента
const deptOut = (p) => [p.dept, p.wk === 'day' ? 'день' : p.wk === 'night' ? 'ночь' : '', p.cmt || ''].filter(Boolean).join(' ');
// часть имени из ячейки ADR: без слов с цифрами; заметка из строчных слов («без сменщика») — не имя
const adrNm = (x) => { const a = String(x || '').split(/\s+/).filter(Boolean), w = a.filter((t) => !/\d/.test(t)); return w.length < a.length && !w.some((t) => /^[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ]/.test(t)) ? '' : w.join(' '); };
// Заметка вместо человека в ячейке имени («оверь до», «СИзы в прачку увезли», «Нужен полный ремонт.», «не оба свободны шкафа»):
// без таб. №, по-русски, и либо есть «служебное» слово, либо два и больше слов с маленькой буквы (кроме «оглы», «кызы» …)
const NOTE_LOW = /^(до|после|в|во|на|не|нет|без|и|с|со|по|за|оба|обе|все|уже|пока|если|или)$/;
const NOTE_W = /^(ппр|заедет|заезд|заезжает|заселение|овер|оверь|овертайм|over|нужен|нужна|нужно|полный|ремонт|ремонта|ремонте|свободна|свободны|свободно|свободен|занята|занято|заняты|изоляция|изоляции|изолятор|резерв|бронь|забронирована|забронировано|шкаф|шкафа|шкафы|прачка|прачку|прачечная|увезли|увёз|увез|сломан|сломана|сломано|уборка|уборки|ключ|ключи|сиз|сизы|вещи)$/i;
const NAME_LOW = /^(оглы|кызы|улы|ұлы|қызы|ибн|фон|де|ван|ла|ди)$/i;
function noteName(x) {
  if (!x || x.emp) return false;
  const t = (String(x.name || '') + ' ' + String(x.sur || '')).trim();
  if (!t || !/[а-яё]/i.test(t)) return false;                       // латиница — имена из пропусков
  if (t.split(/\s+/).some((w) => /^[A-Z][a-z'’-]+$/.test(w))) return false;   // есть имя латиницей — человек (пометку убирает nameSplitNote)
  const W = t.split(/\s+/).map((w) => w.replace(/[.,!?;:]+$/, ''));
  if (W.some((w) => NOTE_LOW.test(w) || NOTE_W.test(w))) return true;
  return W.filter((w) => /^[а-яё]/.test(w) && !NAME_LOW.test(w)).length >= 2;
}
// «Marat Ablazimov закрепление с», «военная служба Orynbassar»: человек (латиницей) и пометка по-русски —
// пометку убираем из имени. Возвращает [имя, фамилия, пометка]
function nameSplitNote(name, sur) {
  const all = (name + ' ' + sur).split(/\s+/).filter(Boolean);
  if (!all.some((w) => /^[A-Z][a-z'’-]+$/.test(w)) || !all.some((w) => /^[а-яё]/i.test(w))) return [name, sur, ''];
  const bad = (w) => /^[а-яё]/.test(w) || NOTE_LOW.test(w) || NOTE_W.test(w.replace(/[.,!?;:]+$/, ''));
  const cut = (x) => { const k = [], d = []; x.split(/\s+/).filter(Boolean).forEach((w) => (bad(w) ? d : k).push(w)); return [k.join(' '), d]; };
  const [n, d1] = cut(name), [s, d2] = cut(sur);
  if (!n && !s) return [name, sur, ''];
  return n ? [n, s, [...d1, ...d2].join(' ')] : [s.split(' ')[0], s.split(' ').slice(1).join(' '), [...d1, ...d2].join(' ')];
}
// дата рядом с именем в ADR («11/12», «10.12») → 2026-12-11; год — ближайший к сегодняшнему дню
const ADR_DAY = /^(\d{1,2})[./](\d{1,2})$/;
const ADR_TITLE = /^[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ][a-zа-яёәғқңөұүһі'’-]+$/;
function adrDay(w) {
  const m = ADR_DAY.exec(String(w || '').trim());
  if (!m || +m[1] < 1 || +m[1] > 31 || +m[2] < 1 || +m[2] > 12) return '';
  const t = iso(new Date()), y = +t.slice(0, 4), mk = (yy) => `${yy}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = mk(y), dd = (a) => (new Date(a) - new Date(t)) / 864e5;
  return dd(d) < -180 ? mk(y + 1) : dd(d) > 180 ? mk(y - 1) : d;
}
// пометку — в комментарий комнаты (без повторов)
const addCmt = (r, t) => { t = String(t || '').trim(); if (r && t && !String(r.cmt || '').toLowerCase().includes(t.toLowerCase())) r.cmt = r.cmt ? r.cmt + ', ' + t : t; };
// таб. № закрепления (в ADR его нет): жилец той же комнаты с тем же именем → справочник «Закрепления» → единственный жилец с таким именем
function asgFillEmp(assign, people) {
  const byN = new Map();
  people.forEach((p) => { const k = nmK(nm(p)); if (k) { if (!byN.has(k)) byN.set(k, []); byN.get(k).push(p); } });
  let n = 0;
  assign.forEach((a) => {
    if (a.emp || isCompanySlot(a)) return;
    const L = byN.get(nmK(nm(a))) || [], h = L.find((p) => p.key === a.key && p.emp);
    const e = h?.emp || staffFor(a)?.e || (L.length === 1 && L[0].emp) || '';
    if (e) { a.emp = String(e); n++; }
  });
  return n;
}
// Кереге: на листе одно или два крыла («RIGHT WING» / «LEFT WING» правее), у разных листов разные колонки после Booking Plan:
// должность, план брони («Имя Фамилия»), «Вахта А» / «Вахта В» («ВАХТА А1 / А2»), иногда имя и фамилия в двух колонках.
// Колонки определяются по шапке и по тому, что в них записано в строках комнат.
const ADR_JOB = /(engineer|trainer|specialist|support|manager|technician|operator|supervisor|инженер|тренер|инструктор|специалист|координатор|мастер|начальник|руководител|ассистент|переводчик|повар|горничн|лаборант|механик|рабоч|дворник|продав|администр)/i;
function adrWings(raw) {
  const h = raw.findIndex((r, i) => i < 15 && r.some((x) => /room/i.test(String(x ?? ''))));
  if (h < 0) return [{ o: 0, pos: null, plans: [], asg: [], beds: 2 }];
  const H = raw[h].map((x) => String(x ?? '').trim()), starts = H.map((x, j) => (/resident/i.test(x) ? j : -1)).filter((j) => j >= 0);
  if (!starts.length) starts.push(0);
  return starts.map((o, wi) => {
    const end = Math.min(wi + 1 < starts.length ? starts[wi + 1] : H.length + 20, o + 16);
    let bp = 7;
    for (let j = 5; j < end - o; j++) if (/booking/i.test(H[o + j] || '')) { bp = j; break; }
    let stop = raw.findIndex((r, i) => i > h && /number of|total number/i.test(String(r[o + 2] ?? '') + String(r[o + 3] ?? '')));
    if (stop < 0) stop = raw.length;
    const rows = raw.slice(h + 1, stop), at = (r, j) => String(r[o + j] ?? '').trim();
    const rn = rows.map((r, i) => (CAMP.room.test(at(r, 1)) ? i : -1)).filter((i) => i >= 0);
    const beds = rn.length > 1 ? Math.min(4, Math.max(2, rn[1] - rn[0])) : 2;
    const kind = (j) => {
      const V = rows.map((r) => at(r, j)).filter(Boolean);
      if (!V.length || V.every((v) => /^[\d.,\s]+$/.test(v))) return '';
      const cap = (w) => /^[A-ZА-ЯЁӘҒҚҢӨҰҮҺІ][a-zа-яёәғқңөұүһі'’-]+$/.test(w);
      const words = (v) => v.split(/\s+/).filter((w) => w && !/^[A-Z]{3,}$/.test(w));   // «INTEGRO» после имени — метка компании
      const nm2 = V.filter((v) => !ADR_JOB.test(v) && !isCompanySlot({ name: v, sur: '' }) && (() => { const w = words(v); return w.length >= 2 && w.length <= 4 && w.every(cap); })()).length;
      const one = V.filter((v) => !ADR_JOB.test(v) && /^\S+$/.test(v) && cap(v)).length;
      return nm2 >= V.length * 0.6 ? 'name' : one >= V.length * 0.6 ? 'word' : 'text';
    };
    const shOf = (t, n) => (/вахта|vahta|shift/i.test(t) ? (/(вахта|vahta|shift)\s*[вb](\s|$)|[аa]\s*2/i.test(t) ? 'B' : 'A') : n ? 'B' : 'A');
    let pos = null;
    const plans = [];
    for (let j = bp + 1; j < Math.min(end - o, bp + 8); j++) {
      const t = kind(j);
      if (!t) continue;
      if (t === 'name' || (t === 'word' && kind(j + 1) === 'word')) {
        plans.push({ c: j, ...(t === 'word' ? { c2: j + 1 } : {}), s: shOf(H[o + j] || '', plans.length) });
        if (t === 'word') j++;
      } else if (t === 'text' && pos == null && !plans.length) pos = j;
    }
    return { o, pos, plans, asg: [], beds, stop };
  });
}
// Туран, Перманент: этажи (Туран) / крылья (Перманент) листа — по ячейкам «Resident№» в шапке. У разных листов они стоят по-разному:
// в Перманенте у B1, B1.1, B3 второе крыло сдвинуто на колонку (Q, а не P). Крыло со скрытой колонкой комнат пропускаем:
// у A1, A4, A5, A7 Перманента скрыты колонки AE–AO — остаток шаблона Турана, таких комнат в Перманенте нет.
// Шапки нет (старая выгрузка) — смещения из настроек городка.
function adrOffs(raw, ws) {
  const isR = (x) => /^resident/i.test(String(x ?? '').trim()), cols = (ws && ws['!cols']) || [];
  const h = raw.findIndex((r, i) => i < 15 && isR(r[0]));
  const L = h < 0 ? [] : raw[h].map((x, j) => (isR(x) && !cols[j + 1]?.hidden ? j : -1)).filter((j) => j >= 0);
  return L.length ? L : CAMP.offs;
}
// Туран, Перманент: колонки департамента и закреплений крыла — по шапке. У листов Перманента порядок разный:
// A1–A12 — «Department» и «Вахта А / В» в J, K–L, M–N; C1–C5 — «Position» в J, «Administrator Reception» (департамент комнаты) в K,
// вахты на колонку правее; B1, B1.1, B3 — «Company» в K и вахты тоже правее. Нет шапки (наша выгрузка без вахт) — по настройке городка.
function adrCols(raw, o, end) {
  const h = raw.findIndex((r, i) => i < 15 && /^resident/i.test(String(r[o] ?? '').trim()));
  const H = (j) => String((h >= 0 && raw[h][o + j]) ?? '').trim().toLowerCase(), J = [];
  for (let j = 8; j < Math.min(end - o, 16); j++) J.push(j);
  const f = (re) => J.find((j) => re.test(H(j)));
  const dc = f(/department|administrator/) ?? f(/^position/) ?? 9;
  const a = f(/^вахта\s*[аa]$/), b = f(/^вахта\s*[вb]$/);
  // «Administrator Reception» — департамент всей комнаты (записан в первой строке), а не каждого жильца
  return { dc, rdc: /administrator/.test(H(dc)), asg: a != null && b != null ? [[a, 'A'], [b, 'B']] : CAMP.assign };
}
function importXlsx(f) {
  if (!f) return;
  if (!impOk()) return;
  const r = new FileReader();
  r.onload = (e) => {
    try {
      const wb = XLSX.read(e.target.result, { type: 'array', cellStyles: true }),   // cellStyles — чтобы видеть скрытые колонки
        rooms = {},
        books = [],                                                  // «Имя Фамилия 11/12» — заедет: брони из ADR
        people = [],
        assign = [];
      // не тот файл (справочник, Travel-календарь, пустой) — отказ: иначе база заменилась бы пустой, и в облаке тоже
      const blocks = wb.SheetNames.filter((n) => CAMP.sheet.test(n.trim()));
      if (!blocks.length) {
        const L = wb.SheetNames.slice(0, 6).join(', ') + (wb.SheetNames.length > 6 ? '…' : '');
        return alert(`Это не файл ADR ${CAMP.title}: в нём нет листов блоков.\nЛисты в файле: ${L || 'нет'}.\n\nБаза не изменена.`);
      }
      const old = {};
      // одинаковые ФИО в одной комнате (места на компанию «ТОО …») — список, каждому свой прежний
      DB.people.forEach((p) => (old[p.key + '|' + nm(p).toLowerCase()] ||= []).push(p));
      const usedP = new Set();
      let nid = DB.nid;
      // «over» после фамилии — человек на овертайме: убираем из фамилии, ставим отметку
      const ovr = (x) => { const m = /\s+over\s*$/i.exec(x); return m ? [x.slice(0, m.index).trim(), true] : [x.trim(), false]; };
      // дата из Excel (число дней с 1900 г.) или текст «15.12.2026» → 2026-12-15
      const xd = (v) => {
        if (typeof v === 'number' && v > 43831) { /* не раньше 2020 г. */ const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10); }
        const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(String(v).trim());
        return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
      };
      // дата выезда без верного года: в ADR пишут «15.01» прошлым годом, а имеют в виду следующий.
      // Если дата раньше чем 60 дней назад — переносим на следующий год (15.01.2026 → 15.01.2027).
      const fwd = (d) => {
        if (!d) return d;
        const lim = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
        for (let i = 0; i < 3 && d < lim; i++) d = String(+d.slice(0, 4) + 1) + d.slice(4);
        return d;
      };
      blocks.forEach(
        (sn) => {
          const raw = XLSX.utils.sheet_to_json(wb.Sheets[sn], {
              header: 1,
              defval: '',
            }),
            b = sn.trim().toUpperCase();
          // крылья / этажи листа и их колонки: Туран, Перманент — по настройке городка; Кереге — по шапке каждого листа
          const wings = CAMP.auto ? adrWings(raw) : adrOffs(raw, wb.Sheets[sn]).map((o, i, A) => ({ o, pos: CAMP.posCol, plans: CAMP.planCol != null ? [{ c: CAMP.planCol, s: 'A' }] : [], beds: 2, ...adrCols(raw, o, A[i + 1] ?? o + 16) }));
          wings.forEach((W, fi) => {
            const o = W.o;
            let cur = null,
              k = 0;
            // данные идут после строки-шапки «Room №»: в исходном ADR это 6-я строка, в нашей выгрузке — 3-я
            const h0 = raw.findIndex((r, i) => i < 15 && /room|комн/i.test(String(r[1 + o] ?? '')));
            for (let i = h0 >= 0 ? h0 + 1 : 6; i < (W.stop || raw.length); i++) {
              const r = raw[i],
                rm = String(r[1 + o] ?? '').trim(),
                c = (x) => String(r[x + o] ?? '').trim();
              if (CAMP.room.test(rm)) {
                cur = { key: b + '|' + rm, b, n: +rm, f: fi + 1, dept: '' };
                rooms[cur.key] = cur;
                k = 0;
              }
              if (!cur || k++ >= W.beds) continue;
              const dcol = W.pos != null ? W.pos : CAMP.auto ? null : W.dc;   // Кереге без колонки должности — департамента нет
              if (!cur.dept && !cur.cmt && W.dc != null && c(W.dc)) {
                // пометка комнаты («С4/3» — переедут из C4, комнаты 3; «Туран») в нашей выгрузке стоит в столбце департамента — снова в комментарий
                if (/^[A-CА-С]\d+(\.\d+)?\s*\/\s*\d+$|^(туран|перманент|кереге)$/i.test(c(W.dc))) cur.cmt = c(W.dc);
                else { const d9 = deptParse(c(W.dc)); cur.dept = d9.dept; if (!d9.dept && d9.cmt) cur.cmt = d9.cmt; }
              }
              // пометка вместо жильца («изоляция», «ремонт»): одно слово с маленькой буквы, без фамилии и таб. №
              // (Туран, Перманент — в комментарий комнаты, в выгрузке остаётся в столбце департамента; Кереге — как раньше)
              if (c(2) && !c(3) && /^[а-яёa-z][а-яёa-z\s.-]*$/.test(c(2))) {
                // «изоляция» вместо имени — место человека на изоляции: отметка комнаты, а не департамент
                if (/изол/i.test(c(2))) { addCmt(cur, 'место человека на изоляции'); continue; }
                const d2 = deptParse(c(2));
                if (W.pos != null) { if (!cur.dept) cur.dept = d2.dept; } else if (!cur.dept && !cur.cmt) cur.cmt = d2.dept || d2.cmt;
                continue;
              }
              // Кереге: должность / пометка в строке без жильца — департамент комнаты (если на место есть план), иначе комментарий
              if (W.pos != null && !c(2) && !c(3) && c(W.pos)) {
                const t = c(W.pos);
                if (W.plans.some((x) => c(x.c)) && !cur.dept) cur.dept = deptParse(t).dept; else addCmt(cur, t);
              }
              if (c(2) || c(3)) {
                // пометки после фамилии: «over» — овертайм, «А8/1» — переедет в A8, комнату 1, когда она освободится
                const [sur0, wkS, nS] = nameTags(c(3)), [name0, wkN, nN] = nameTags(c(2));
                let [sur, ot] = ovr(sur0), mv = '';
                const mm = /\s+([A-CА-С]\d+(?:\.\d+)?)\s*[\/-]\s*(\d{1,3})$/i.exec(sur);
                if (mm) { mv = mm[1].toUpperCase().replace(/А/g, 'A').replace(/В/g, 'B').replace(/С/g, 'C') + '|' + +mm[2]; sur = sur.slice(0, mm.index).trim(); }
                if (!ot) [sur, ot] = ovr(sur);
                // прочие пометки с цифрами рядом с именем («09/12» и т.п.) — убираем из имени, сохраняем как заметку
                const notes = [...nS, ...nN], cl = (x) => x.split(/\s+/).filter((w) => (/\d/.test(w) ? (notes.push(w), false) : true)).join(' ');
                sur = cl(sur);
                let name = cl(name0), nt = '';
                [name, sur, nt] = nameSplitNote(name, sur);
                if (nt) notes.push(nt);
                const key = cur.key,
                  o2 = (old[key + '|' + (name + ' ' + sur).trim().toLowerCase()] || []).find((x) => !usedP.has(x.id));
                const kd = CAMP.dateCol != null ? fwd(xd(r[CAMP.dateCol + o])) : '';
                const dp = dcol == null ? { dept: '' } : W.rdc ? { dept: cur.dept || '' } : deptParse(c(dcol));
                // «Nikolay Maltsev 11/12»: дата рядом с именем — человек только заедет в этот день.
                // Сегодня или позже — бронь (место не занято жильцом), раньше — уже заехал (дата заезда)
                // признак «заедет»: ячейка имени пустая, имя, фамилия и дата — в ячейке фамилии (в ADR такая строка не считается занятым местом).
                // Если имя в своей ячейке — человек живёт, дата рядом с фамилией — его пометка (переезд, выезд)
                const di = !c(2) ? notes.findIndex((w) => ADR_DAY.test(w)) : -1, arr = di >= 0 ? adrDay(notes[di]) : '';
                if (arr) notes.splice(di, 1);
                const isP = (name + ' ' + sur).split(/\s+/).some((w) => ADR_TITLE.test(w) && !NOTE_W.test(w));
                const emp1 = (CAMP.empCol != null && /^\d{3,}$/.test(c(CAMP.empCol).replace(/\.0$/, '')) ? c(CAMP.empCol).replace(/\.0$/, '') : '') || o2?.emp || '';
                // не жилец, а пометка комнаты: «С4/3», «В1/12» (без имени после чистки), одно слово «Туран» без фамилии и таб. №,
                // Перманент: ячейка имени пустая и Excel не считает место занятым («Иванов Пётр», «ТОО Компания» с 0 в контрольной колонке)
                const bare = !(name + sur).trim(), one = !sur && !emp1 && /^[А-ЯЁӘҒҚҢӨҰҮҺІ][а-яёәғқңөұүһі]+$/.test(name);
                const zero = CAMP.cntCol != null && !c(2) && !arr && String(r[CAMP.cntCol + o] ?? '').trim() === '0';
                if (bare || one || zero) addCmt(cur, (c(2) + ' ' + c(3)).trim());
                else if (arr && !isP && !isCompanySlot({ name, sur })) addCmt(cur, (c(2) + ' ' + c(3)).trim());          // «Заедет 10/12», «ППР 14/12» — пометка комнаты
                else if (noteName({ name, sur, emp: CAMP.empCol != null ? c(CAMP.empCol) : '' })) addCmt(cur, (c(2) + ' ' + c(3)).trim());   // заметка, а не жилец
                // место компании вместо имени («ТОО "Компания"») — бронь на сотрудников этой компании, а не жилец: с сегодняшнего дня
                // (или с даты рядом, если она позже); заедут — заселяются по брони
                else if ((arr && arr >= iso(new Date())) || (isCompanySlot({ name, sur }) && !emp1)) {   // по календарю, не по рабочему дню
                  const co = isCompanySlot({ name, sur }), t0 = iso(new Date()), from = arr && arr > t0 ? arr : t0;
                  const ob = (DB.book || []).find((b) => b.src === 'adr' && b.key === key && nmK(nm(b)) === nmK(name + ' ' + sur) && !books.some((x) => x.id === b.id));
                  books.push({ id: ob ? ob.id : newId(), key, name, sur, emp: emp1, comp: c(5) || (co ? (name + ' ' + sur).trim() : ''), dept: dp.dept, shift: '', from, to: kd && kd > from ? kd : uiAddDays(from, 14),
                    ...(co ? { co: true } : {}), ...(dp.wk || wkS || wkN ? { wk: dp.wk || wkS || wkN } : {}), ...(notes.length ? { cmt: notes.join(' ') } : {}), src: 'adr', by: 'ADR', at: ob?.at || new Date().toISOString() });
                }
                else { const iso = uiIsol(c(5)); people.push({
                  // тот же человек в той же комнате — тот же номер записи (иначе каждый импорт заново создаёт все записи)
                  id: o2 ? (usedP.add(o2.id), o2.id) : newId(),
                  key,
                  name,
                  sur,
                  // таб. № короче 3 цифр («1») — заглушка, а не номер
                  // «изоляция» вместо компании — настоящие компания и таб. № (из прежней записи, справочника, списка активных) и пометка
                  ...(() => { if (!iso) return { emp: emp1, comp: c(5) }; const w = isoWho({ name, sur, emp: emp1, key }, o2); return { emp: emp1 || w.emp, comp: w.comp }; })(),
                  ...(iso ? { iso: iso.pl, isoRaw: iso.raw, ...(iso.key ? { isoKey: true } : {}) } : {}),
                  dept: dp.dept,
                  ...(dp.wk || wkS || wkN || o2?.wk ? { wk: dp.wk || wkS || wkN || o2.wk } : {}),
                  ...(dp.cmt ? { cmt: dp.cmt } : {}),
                  ...(o2?.rot ? { rot: o2.rot } : {}),
                  shift: o2?.shift || '',
                  in: o2?.in || arr || '',
                  out: kd || o2?.out || '',
                  ...(ot ? { ot: true } : {}),
                  ...(mv ? { mv } : {}),
                  ...(notes.length ? { note: notes.join(' ') } : {}),
                }); }
              }
              W.asg.forEach(([x, s]) => {
                if (c(x) || c(x + 1))
                  { const [an0, w1] = nameTags(c(x)), [au0, w2] = nameTags(c(x + 1));
                    // в ячейках закреплений бывают телефоны и заметки («87758248077», «20/10 без сменщика») — это не имя
                    const [an, au, at] = nameSplitNote(adrNm(an0), adrNm(ovr(au0)[0]));
                    if (at) addCmt(cur, at);
                    if (noteName({ name: an, sur: au })) addCmt(cur, (an + ' ' + au).trim());
                    else if (an || au) assign.push({ id: newId(), key: cur.key, shift: s, name: an, sur: au, ...(w1 || w2 ? { wk: w1 || w2 } : {}) }); }
              });
              // Кереге: Booking Plan и «Вахта А / В» — «Имя Фамилия» одной ячейкой или имя и фамилия в двух соседних
              W.plans.forEach((x) => {
                const t = (c(x.c) + (x.c2 != null ? ' ' + c(x.c2) : '')).split(/\s+/).filter((w) => !ADR_DAY.test(w)).join(' ').trim();
                if (!t || /^[\d.,\s]+$/.test(t)) return;
                const [pn, ps, pt] = nameSplitNote(t, ''), w = (pn + ' ' + ps).trim().split(/\s+/);
                if (pt) addCmt(cur, pt);
                if (noteName({ name: w[0], sur: w.slice(1).join(' ') })) addCmt(cur, t);
                else assign.push({ id: newId(), key: cur.key, shift: x.s, name: w[0], sur: ovr(w.slice(1).join(' '))[0] });
              });
            }
          });
        }
      );
      people.forEach((p) => {
        if (p.shift) return;
        const a = assign.find(
          (a) =>
            a.key == p.key &&
            a.name.toLowerCase() == p.name.toLowerCase() &&
            a.sur.toLowerCase() == p.sur.toLowerCase()
        );
        p.shift = a ? a.shift : '';
      });
      const oldA = {};
      (DB.assign || []).forEach((a) => { if (a.emp) oldA[a.key + '|' + nm(a).toLowerCase() + '|' + a.shift] = a.emp; });
      assign.forEach((a) => { const e = oldA[a.key + '|' + nm(a).toLowerCase() + '|' + a.shift]; if (e) a.emp = e; });
      const nE = asgFillEmp(assign, people);                          // таб. № — из проживающих и справочника
      // закрепления, которые не изменились, сохраняют прежний номер записи
      const oldAid = {};
      (DB.assign || []).forEach((a) => (oldAid[a.key + '|' + nm(a).toLowerCase() + '|' + a.shift] ||= []).push(a.id));
      assign.forEach((a) => { const L = oldAid[a.key + '|' + nm(a).toLowerCase() + '|' + a.shift]; if (L && L.length) a.id = L.shift(); });
      const nR = Object.keys(rooms).length, oR = Object.keys(DB.rooms || {}).length, oP = DB.people.length;
      if (!nR) return alert(`В файле есть листы блоков (${blocks.slice(0, 6).join(', ')}), но ни одной комнаты не найдено — это не ADR или шаблон изменился.\n\nБаза не изменена.`);
      // замена базы — только с подтверждением, по настоящим числам из файла; резко меньше людей — отдельное предупреждение
      if (oP || oR) {
        const few = oP >= 20 && people.length < oP / 2, k = Math.round(oP / Math.max(1, people.length));
        const rz = k % 10 >= 2 && k % 10 <= 4 && (k % 100 < 12 || k % 100 > 14) ? 'раза' : 'раз';
        if (!confirm(`Импорт заменит данные проживания.\n\nСейчас: ${oR} комнат, ${oP} проживающих, ${(DB.assign || []).length} закреплений.\nВ файле: ${nR} комнат, ${people.length} проживающих, ${assign.length} закреплений${books.some((b) => !b.co) ? `, ${books.filter((b) => !b.co).length} заедут (будут бронями)` : ''}${books.some((b) => b.co) ? `, ${books.filter((b) => b.co).length} мест — брони на компании` : ''}.` +
          (few ? `\n\n⚠ ${people.length ? `Проживающих в файле в ${k} ${rz} меньше, чем сейчас` : 'В файле нет ни одного проживающего'}. Проверьте, тот ли это файл.` : '') +
          '\n\nЗаселённые позже, которых нет в файле, пропадут. Перед заменой будет скачана резервная копия. Продолжить?')) return;
        backup();
      }
      Object.values(rooms).forEach((r) => { const o = (DB.rooms || {})[r.key]; if (o && o.st) r.st = o.st; if (o && o.last) r.last = o.last; if (o && o.blk) r.blk = o.blk; });   // состояние комнаты и её история — не из файла
      { // кого в файле больше нет в этой комнате — в историю комнаты («по ADR»)
        const nw = new Set(people.map((x) => x.key + '|' + nmK(nm(x))));
        DB.people.forEach((p) => { if (!nw.has(p.key + '|' + nmK(nm(p)))) { const to = people.find((x) => nmK(nm(x)) === nmK(nm(p))); uiRoomLeft({ rooms }, p, p.key, to ? 'mv' : 'adr', to ? to.key : ''); } });
      }
      DB.rooms = rooms;
      deptNorm(Object.values(rooms), people, DB.book || []);           // варианты написания → одно, удалённые — убраны
      DB.depts = deptList([
        ...(DB.depts || []).map((d) => deptParse(d).dept),
        ...Object.values(rooms).map((r) => r.dept),
        ...people.map((p) => p.dept),
      ]);
      DB.people = people;
      // брони из ADR («заедет 11/12») заменяются новыми; созданные вручную — остаются (повтор того же человека в комнате не добавляется)
      // брони из People On Board тех, кто уже живёт по ADR, больше не нужны
      const liveN = new Set(people.map((x) => nmK(nm(x))));
      const manual = (DB.book || []).filter((b) => b.src !== 'adr' && !(b.src === 'pob' && liveN.has(nmK(nm(b)))));
      DB.book = [...manual, ...books.filter((b) => !manual.some((m) => m.key === b.key && nmK(nm(m)) === nmK(nm(b))))];
      DB.assign = assign;
      DB.nid = nid;
      log('Импорт ADR', `${f.name}: ${Object.keys(rooms).length} комнат, ${people.length} проживающих, ${assign.length} закреплений` + (books.some((b) => !b.co) ? `, заедут (брони): ${books.filter((b) => !b.co).length}` : '') + (books.some((b) => b.co) ? `, брони на компании: ${books.filter((b) => b.co).length}` : '') + (nE ? `, таб. № подставлен в ${nE}` : '') + (oP || oR ? ` (было: ${oR} комнат, ${oP} проживающих)` : ''));
      save();
      S.blk = BL()[0] || '';
      toast('Импорт завершён');
      go('board');
    } catch (err) {
      alert('Ошибка импорта: ' + err.message);
    }
  };
  r.readAsArrayBuffer(f);
}

// ───────── НАВИГАЦИЯ ─────────
const PAGES = {
  dashboard: ['Дашборд', 'Загрузка лагеря по компаниям и блокам'],
  board: ['Блоки', 'Комнаты блока — нажмите на комнату, чтобы заселить, выселить или продлить'],
  employees: ['Сотрудники', 'Все закреплённые и проживающие'],
  rating: ['Рейтинг жильцов', 'Оценки от 1 до 5 и комментарии — сохраняются и после выезда'],
  assign: ['Закрепления', 'Комнаты, закреплённые за департаментами и людьми'],
  out: ['Выезды', 'Выезды по дате и ожидаемые заезды по ротации'],
  book: ['Брони', 'Будущие заезды по дате'],
  search: ['Поиск мест и овертайм', 'Свободные места на дату и продление проживания'],
  depts: ['Департаменты', 'Справочник департаментов'],
  comments: ['Комментарии', 'Замечания по комнатам от всех пользователей'],
  data: ['Данные', 'Импорт, экспорт, резервные копии и история'],
  admin: ['Администратор', 'Все городки и сервер — только просмотр'],
};
const isPage = (p) => Object.prototype.hasOwnProperty.call(PAGES, p);   // не «constructor», «toString» и т.п. из прототипа
function go(p) {
  const prev = S.page, h = location.hash.slice(1);
  if (!isPage(p) || (p === 'admin' && !window.sbIsAdmin)) p = 'dashboard';
  DUP = null;
  S.page = p;
  if (!S.blk) S.blk = BL()[0] || '';
  const searching = p == 'board' && S.q.trim();
  $('#ptitle').textContent = searching ? 'Результаты поиска' : p == 'board' && S.blk ? 'Блок ' + S.blk : PAGES[p][0];
  $('#psub').textContent = searching ? 'По запросу «' + S.q.trim() + '»' : PAGES[p][1];
  $('#tabs').classList.toggle('on', p == 'board' && !searching);
  if (p == 'board' && !searching) {
    const cnt = {};
    DB.people.forEach((x) => { const b = DB.rooms[x.key]?.b; if (b) cnt[b] = (cnt[b] || 0) + 1; });
    const tot = {};
    Object.values(DB.rooms).forEach((r) => (tot[r.b] = (tot[r.b] || 0) + 2));
    $('#tabs').innerHTML = BL()
      .map((b) => `<button class="${b == S.blk ? 'on' : ''}" onclick="S.blk='${b}';S.q='';$('#q').value='';go('board')"><b>${b}</b><small>${Math.max(0, tot[b] - (cnt[b] || 0))} своб.</small></button>`)
      .join('');
  } else $('#tabs').innerHTML = '';
  document.querySelectorAll('#side nav button').forEach((b) => b.classList.toggle('on', b.dataset.p == p));
  navBadge();
  // переход на другую страницу — запись в истории браузера («Назад» вернёт на прошлую страницу сайта);
  // первое открытие и неверный адрес — без новой записи
  if (h !== p) history[prev && prev !== p && isPage(h) ? 'pushState' : 'replaceState'](null, '', '#' + p);
  msgBadge();
  const n = DB.people.length,
    t = Object.keys(DB.rooms).length * 2,
    l = DB.people.filter((p) => p.out && diff(p.out) <= 2).length;
  $('#stats').innerHTML = `<div class="kp">Занято<b>${n} / ${t}</b></div><div class="kp">Свободно<b>${Math.max(0, t - n)}</b></div><div class="kp${l ? ' w' : ''}">Выезд ≤ 2 дн.<b>${l}</b></div>`;
  ({
    dashboard: pDashboard,
    admin: pAdmin,
    board,
    search: pSearch,
    assign: pAssign,
    out: pOut,
    book: pBook,
    employees: pEmployees,
    rating: pRating,
    comments: pComments,
    depts: pDepts,
    data: pData,
  })[p]();
}

const empty = `<div class="card empty">${ico('inbox')}<div class="big" style="color:var(--tx)">Данных пока нет</div>
  <div style="margin:6px 0 16px">Импортируйте рабочий файл ADR (Excel), чтобы появились блоки и комнаты.</div>
  <button class="b p" onclick="go('data')">Перейти к импорту</button></div>`;

// ───────── ДАШБОРД ─────────
// Департамент: если введено точное название из справочника — только он, иначе поиск по части названия
function deptMatcher(q) {
  q = String(q || '').trim().toLowerCase();
  if (!q) return () => true;
  const exact = depts().some((d) => d.toLowerCase() === q);
  return (d) => {
    d = String(d || '').trim().toLowerCase();
    return !!d && (exact ? d === q : d.includes(q));
  };
}
// комнаты департамента: закреплённые за ним; комнаты без департамента — если в них живёт кто-то из него.
// Комнаты других департаментов не попадают, даже если там живёт его сотрудник. Это же уходит в экспорт.
function deptRooms(q) {
  const m = deptMatcher(q), I = idx(DB.people);
  return Object.values(DB.rooms).filter((r) => (r.dept ? m(r.dept) : (I[r.key] || []).some((p) => m(p.dept))));
}
const roomSort = (a, b) => a.b.localeCompare(b.b, 0, { numeric: true }) || a.n - b.n;
// Один и тот же человек числится в нескольких комнатах: совпадает таб. № или имя (если таб. № у кого-то не указан)
let DUP = null; // сбрасывается при каждой перерисовке (go)
function dupIdx() {
  if (DUP) return DUP;
  const nk = (p) => nm(p).toLowerCase().replace(/\s+/g, ' ');
  const byE = {}, byN = {};
  DB.people.forEach((p) => {
    const e = normEmp(p.emp), n = nk(p);
    if (e) (byE[e] ??= []).push(p);
    if (n) (byN[n] ??= []).push(p);
  });
  DUP = new Map();
  DB.people.forEach((p) => {
    const e = normEmp(p.emp), same = new Set(e ? byE[e] : []);
    (byN[nk(p)] || []).forEach((o) => { const oe = normEmp(o.emp); if (!e || !oe || oe === e) same.add(o); });
    const keys = [...new Set([...same].filter((o) => o.key !== p.key).map((o) => o.key))];
    if (keys.length) DUP.set(p.id, keys);
  });
  return DUP;
}
const dupIcon = (p) => {
  const k = dupIdx().get(p.id);
  return k ? `<span class="dup" title="Этот человек также числится в комнате ${k.map(kd).join(', ')} — нажмите, чтобы открыть" onclick="event.stopPropagation();openRoom('${k[0]}')">${ico('copy', 'sm')}${k.length > 1 ? k.length : ''}</span>` : '';
};
// овертайм («over» в шаблоне ADR)
const otTag = (p) => (p.ot ? ' <span class="c y" title="Овертайм">ОТ</span>' : '')
  + (p.mv ? ` <span class="c a" title="Закреплён в ${esc(p.mv.replace('|', '-'))} — переедет, когда комната освободится">→ ${esc(p.mv.replace('|', '-'))}</span>` : '');
// кто ждёт переезда в эту комнату
const mvWait = (key) => DB.people.filter((p) => p.mv === key && p.key !== key);
function roomCard(r, res, as, withBlock) {
  const n = res.length;
  let bl = uiBlk(r);
  const beds = Array.from({ length: Math.max(2, n) }, (_, i) => res[i])
    .map((p) => {
      if (!p && bl > 0) { bl--; return `<div class="bed bl" title="${esc(uiBlkText(r))}"><span>${ico('lock', 'sm')}Заблокировано</span></div>`; }
      if (!p) return '<div class="bed fr"><span>Свободно</span></div>';
      const rt = rOf(p);
      return `<div class="bed"><span>${shB(p.shift)}${esc(nm(p))}${wkB(p)}${p.third ? '<span class="c y" style="margin-left:4px" title="Заселён третьим (временно)">3-й</span>' : ''}${otTag(p)}${dupIcon(p)}${rt && rt.s <= 2 ? ` <span class="c r" title="Низкий рейтинг">${rt.s}★</span>` : ''}</span>${chip(p)}</div>`;
    })
    .join('');
  const nc = typeof cmOpen === 'function' ? cmOpen(r.key) : 0;
  // закрепления: значок и их число — видно без открытия комнаты
  const icons = (as ? `<span class="asc" title="Закреплений: ${as}">${ico('link', 'sm')}${as}</span>` : '') + (bk().some((b) => b.key == r.key) ? ico('cal', 'sm') : '') +
    (nc ? `<span class="cmb" title="Комментарии: ${nc}">${ico('msg', 'sm')}${nc}</span>` : '');
  const ns = uiRoomSt(r);
  const nb = n + uiBlk(r);
  return `<div class="rc ${nb == 0 ? '' : nb == 1 ? 'h' : 'f'}${ns ? ' ns' : ''}" onclick="openRoom('${r.key}')">
    <div class="t"><span>${withBlock ? r.b + '-' : ''}${r.n}${icons}</span>${ns ? uiRoomStTag(r) : `<small title="${esc(r.dept)}">${esc(r.dept)}</small>`}</div>${beds}${mvLine(r.key)}</div>`;
}
// в комнате, куда люди ждут переезда: «Ждут переезда: Глотов (из A8-16)»
function mvLine(key) {
  const W = mvWait(key);
  return W.length ? `<div class="mu" style="font-size:12px;padding:6px 2px 0">${ico('right', 'sm')} Ждут переезда: ${W.map((p) => `${esc(nm(p))} (из ${esc(p.key.replace('|', '-'))})`).join(', ')}</div>` : '';
}

// ───────── ДАШБОРД ─────────
// Фильтры: департамент, компания (нажатие на строку сводки), блок, «только пустые».
// Ровно эти комнаты уходят в экспорт.
const compOfP = (p) => String(p.comp || '').trim() || 'Без компании';
function dashScope() {
  const q = S.dashDept.trim(), I = idx(DB.people);
  let rooms = q ? deptRooms(q) : Object.values(DB.rooms);
  if (S.dashBlk) rooms = rooms.filter((r) => r.b === S.dashBlk);
  if (S.dashComp) rooms = rooms.filter((r) => (I[r.key] || []).some((p) => compOfP(p) === S.dashComp));
  if (S.dashEmpty) rooms = rooms.filter((r) => !(I[r.key] || []).length);
  return rooms.sort(roomSort);
}
function dashSet(k, v) { S[k] = v; pDashboard(); }
// ───────── РАБОЧИЙ ДЕНЬ НА ДАШБОРДЕ ─────────
// S.day — выбранный рабочий день ('' — текущий). Прошедший день показывается «на 15:00»: без заехавших позже,
// с выселенными позже (архив 10 дней), переселённые позже — в прежней комнате.
const pastDay = () => (S.day && S.day < today() ? S.day : '');
function setDay(v) { S.day = v && v < today() ? v : ''; pDashboard(); }
function dayBar() {
  const D = pastDay(), T = today(), d = D || T;
  const lim = uiAddDays(T, -10), ck = uiClockDay(), lag = ck > T ? ck : '', cal = uiIso(new Date()), ahead = T > uiAddDays(cal, 1);
  return `<div class="card tight daybar${D ? ' past' : ''}"><div class="row" style="margin:0">
    <b>Рабочий день</b>
    <button class="b g s ic ro-ok" title="Предыдущий день" onclick="setDay(uiAddDays('${d}',-1))" ${d <= lim ? 'disabled' : ''}>${ico('left', 'sm')}</button>
    <input type="date" class="ro-ok" value="${d}" min="${lim}" max="${T}" onchange="setDay(this.value)">
    <button class="b g s ic ro-ok" title="Следующий день" onclick="setDay(uiAddDays('${d}',1))" ${D ? '' : 'disabled'}>${ico('right', 'sm')}</button>
    <span class="mu">${uiDayRange(d)}</span>
    ${D ? `<span class="c y">Данные на ${uiHm(uiCut(D))} — заехавшие позже не учтены</span><button class="b s ro-ok" onclick="setDay('')">Сегодня</button>`
      : ahead ? `<span class="c r" title="Отчёт закрывали несколько раз подряд — рабочий день ушёл вперёд">Рабочий день ${uiFdy(T).slice(0, 5)} — впереди календаря (сегодня ${uiFdy(cal).slice(0, 5)})</span>${window.sbRole === 'viewer' ? '' : `<button class="b s p" onclick="repDayFix()">Исправить рабочий день</button>`}`
      : lag ? `<span class="c r" title="Рабочий день меняется кнопкой «Закрыть отчёт»">Отчёт за ${uiFdy(T).slice(0, 5)} не закрыт — по часам уже ${uiFdy(lag).slice(0, 5)}</span>`
      : `<span class="c g">текущий</span>`}
    ${!D && !ahead && window.sbIsAdmin ? `<button class="b g s ic" title="Изменить рабочий день вручную" onclick="repDayFix()">${ico('edit', 'sm')}</button>` : ''}
    <button class="b s ro-ok" style="margin-left:auto" onclick="exportDashboard()">${ico('down', 'sm')}ADR за ${uiFdy(d).slice(0, 5)}</button>
    ${D ? '' : `<button class="b s p" onclick="closeReport()" title="Скачать ADR и Enclosement за день и перейти на следующий рабочий день у всех в городке">${ico('check', 'sm')}Закрыть отчёт за ${uiFdy(T).slice(0, 5)}</button>`}
  </div></div>`;
}
// «Закрыть отчёт»: у ответственного скачиваются ADR и Enclosement за рабочий день, затем рабочий день
// становится следующим — у всех компьютеров городка сразу (kv 'repDay'), без скачивания файлов у них.
async function closeReport() {
  if (window.sbRole === 'viewer') return toast('Режим просмотра: закрыть отчёт нельзя');
  const cal = uiIso(new Date());
  if (today() > cal) {                       // день ещё не наступил: повторное нажатие не уводит рабочий день вперёд
    const r = DB.repDay || {}, at = r.closed && r.closed[uiAddDays(today(), -1)];
    return uiDialog({ title: 'Отчёт уже закрыт', ok: 'Понятно', cancel: '',
      body: `<p>Отчёт за <b>${uiFdy(uiAddDays(today(), -1))}</b> уже закрыт${at ? ' ' + uiHm(at) : ''}${r.by ? ' (' + esc(r.by) + ')' : ''}. Рабочий день — <b>${uiFdy(today())}</b>.</p><p class="mu">Отчёт за ${uiFdy(today())} можно закрыть не раньше ${uiFdy(today())}.</p>` });
  }
  const D = today(), N = uiAddDays(D, 1), E = (DB.enc || []).filter((e) => e.date === D && !e.del && !(e.vg && e.vg !== CAMP.id));
  const wi = E.filter((e) => e.type === 'in' && !e.done).length, wo = E.filter((e) => e.type === 'out' && !e.done).length;
  const ok = await uiDialog({
    title: 'Закрыть отчёт за ' + uiFdy(D) + '?', ok: 'Закрыть отчёт',
    body: `<p>Скачаются два файла за <b>${uiFdy(D)}</b>: <b>ADR</b> (проживание сейчас) и <b>Enclosement</b> (прибытия и отправления).</p>
      <p>Затем рабочий день станет <b>${uiFdy(N)}</b> — сразу у всех в ${esc(CAMP.title)}. У остальных меняется только дата, файлы скачиваются только у вас.</p>
      ${wi || wo ? `<div class="bkw"><div class="bkw-h">${ico('alert', 'sm')}Не отмечены в Enclosement</div><div class="bkw-i">${wi ? `прибытий: <b>${wi}</b>` : ''}${wi && wo ? ' · ' : ''}${wo ? `отправлений: <b>${wo}</b>` : ''} — в отчёте будут как «Ожидается».</div></div>` : ''}`,
  });
  if (!ok) return;
  const R = DB.repDay || {}, closed = { ...(R.closed || {}), [D]: new Date().toISOString() };
  DB.repDay = { ...R, d: D, closed };                                                // время закрытия — уже в шапке отчёта
  await exportADR(null, '', D);
  await uiEncReport(DB, D);
  Object.keys(closed).sort().slice(0, -30).forEach((k) => delete closed[k]);        // храним последние 30 закрытий
  DB.repDay = { d: N, closed, by: (DB.roles || {})[window.sbEmail]?.name || window.sbEmail || '' };
  log('Отчёт закрыт', `${uiFdy(D)} → рабочий день ${uiFdy(N)}`);
  const bk = await repBackup(D);
  S.day = '';
  save();
  go(S.page);
  toast('Отчёт за ' + uiFdy(D) + ' закрыт · рабочий день ' + uiFdy(N) + (bk ? ' · резервная копия сохранена' : ''));
}
// исправить рабочий день вручную (например, если отчёт закрыли несколько раз подряд)
async function repDayFix() {
  if (window.sbRole === 'viewer') return;
  const cal = uiIso(new Date()), R = DB.repDay || {}, T = today(), max = uiAddDays(cal, 1);
  const def = T > max ? (R.closed && R.closed[cal] ? max : cal) : T;
  if (!(await uiDialog({ title: 'Рабочий день', ok: 'Сохранить',
    body: `<p>Сейчас рабочий день: <b>${uiFdy(T)}</b>, по календарю сегодня <b>${uiFdy(cal)}</b>.</p>
      <div class="fld"><span>Рабочий день</span><input id="rdf" type="date" value="${def}" min="${uiAddDays(cal, -10)}" max="${max}"></div>
      <div class="mu" style="margin-top:8px">Изменится сразу у всех в ${esc(CAMP.title)} и в Enclosement. Отметки о закрытии отчёта за этот день и позже снимаются — их можно закрыть заново.</div>` }))) return;
  const d = uiDialog.vals.rdf;
  if (!d || d > max) return toast('Рабочий день не может быть позже ' + uiFdy(max));
  const closed = { ...(R.closed || {}) };
  Object.keys(closed).forEach((k) => { if (k >= d) delete closed[k]; });
  DB.repDay = { d, closed, by: (DB.roles || {})[window.sbEmail]?.name || window.sbEmail || '' };
  log('Рабочий день исправлен', `${uiFdy(T)} → ${uiFdy(d)}`);
  S.day = ''; save(); go(S.page); toast('Рабочий день: ' + uiFdy(d));
}
// резервная копия базы городка при закрытии отчёта: в облако (таблица backups, хранится 45 дней);
// не получилось (нет связи, не выполнен backups.sql) — копия скачивается файлом на этот компьютер
const bkData = () => { const o = { ...DB }; delete o.hist; return { v: 1, camp: CAMP.id, at: new Date().toISOString(), db: o }; };
// краткая сводка дня D для «Сводки» и «Койко-дней» (панель администратора): кто ночевал (жильцы на закрытие дня),
// сколько мест, сколько заехало и выехало по Enclosement. p: [таб. №, имя, фамилия, компания, комната, департамент]
function bkStat(db, D) {
  const E = (db.enc || []).filter((e) => e.date === D && e.done && !e.del && !(e.vg && e.vg !== CAMP.id));
  return {
    v: 1, cap: Object.keys(db.rooms || {}).length * 2,
    p: uiAsOf(db, D).map((p) => [p.emp || '', p.name || '', p.sur || '', p.comp || '', p.key || '', p.dept || '']),
    in: E.filter((e) => e.type === 'in').length, out: E.filter((e) => e.type === 'out').length,
  };
}
async function repBackup(D) {
  const data = bkData();
  try {
    if (!window.sbBackup) throw new Error('нет связи с облаком');
    await Promise.race([sbBackup.save(D, data, bkStat(DB, D)), new Promise((_, rej) => setTimeout(() => rej(new Error('сервер не ответил')), 20000))]);
    return true;
  } catch (e) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data.db)], { type: 'application/json' }));
    a.download = CAMP.id + '_backup_' + D + '.json'; a.click();
    alert('Резервная копия в облако не сохранена' + (e.message === 'NOTABLE' ? ' — выполните supabase/backups.sql в Supabase → SQL Editor' : ': ' + e.message) + '.\nКопия скачана файлом на этот компьютер.');
    return false;
  }
}
function pDashboard() {
  const D = pastDay(), real = DB.people;
  if (D) DB.people = uiAsOf(DB, D);                // только на время отрисовки (синхронно — сохранение не вмешается)
  try { pDashboard0(); } finally { DB.people = real; }
  if (Object.keys(DB.rooms).length) $('#main').insertAdjacentHTML('afterbegin', dayBar());
}
function pDashboard0() {
  if (!Object.keys(DB.rooms).length) return ($('#main').innerHTML = empty);
  const deptsList = depts();
  const q = S.dashDept.trim(), m = deptMatcher(q);
  const blocks = BL();
  if (S.dashBlk && !blocks.includes(S.dashBlk)) S.dashBlk = '';
  const I = idx(DB.people);
  const rooms = dashScope();
  const filtered = !!(q || S.dashBlk || S.dashComp || S.dashEmpty);
  // сводка: люди по департаменту и блоку (компанию не фильтруем — чтобы можно было выбрать другую строку)
  const people = DB.people.filter((p) => (!q || m(p.dept)) && (!S.dashBlk || DB.rooms[p.key]?.b === S.dashBlk));
  const scopePeople = rooms.flatMap((r) => (I[r.key] || []).filter((p) => !S.dashComp || compOfP(p) === S.dashComp));

  const places = rooms.length * 2,
    occ = rooms.reduce((s, r) => s + Math.min(2, (I[r.key] || []).length), 0),
    blkd = rooms.reduce((s, r) => s + Math.max(0, Math.min(uiBlk(r), 2 - (I[r.key] || []).length)), 0),
    blkR = rooms.filter((r) => uiBlk(r)).length, blkP = rooms.reduce((s, r) => s + uiBlkL(r).filter((x) => x.p).length, 0),
    freeRooms = rooms.filter((r) => !(I[r.key] || []).length).length,
    soon = scopePeople.filter((p) => p.out && diff(p.out) <= 2).length,
    load = places ? Math.round((occ / places) * 100) : 0,
    nsR = rooms.filter(uiRoomSt);

  const matrix = {};
  people.forEach((p) => {
    const comp = compOfP(p);
    if (!matrix[comp]) matrix[comp] = { total: 0 };
    const b = DB.rooms[p.key]?.b || '?';
    matrix[comp][b] = (matrix[comp][b] || 0) + 1;
    matrix[comp].total++;
  });
  if (S.dashComp && !matrix[S.dashComp]) matrix[S.dashComp] = { total: 0 };

  const what = [q && `департамент «${esc(q)}»`, S.dashComp && `компания «${esc(S.dashComp)}»`, S.dashBlk && `блок ${S.dashBlk}`, S.dashEmpty && 'только пустые'].filter(Boolean).join(' · ');
  let h = `<div class="card"><div class="row end" style="margin:0">
     ${fld('Департамент', `<input type="text" id="dash-dept" list="dl-dash" placeholder="Все департаменты" oninput="S.dashFocus=1;S.dashDept=this.value;clearTimeout(window.dt);window.dt=setTimeout(pDashboard,300)" value="${esc(S.dashDept)}">`)}
     <datalist id="dl-dash">${deptsList.map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
     ${fld('Компания', `<select onchange="dashSet('dashComp',this.value)">${opts(Object.keys(matrix).sort((a, b) => a.localeCompare(b, 'ru')), S.dashComp, 'Все компании')}</select>`)}
     ${fld('Блок', `<select onchange="dashSet('dashBlk',this.value)">${opts(blocks, S.dashBlk, 'Все блоки')}</select>`, 'sm')}
     <label class="chk" title="Выгрузить только комнаты, где никто не живёт"><input type="checkbox" ${S.dashEmpty ? 'checked' : ''} onchange="dashSet('dashEmpty',this.checked)"> Только пустые комнаты</label>
   </div>
   <div class="row" style="margin:14px 0 0">
     <span class="mu">${filtered ? `Выбрано: ${what}. В файл попадут <b>${rooms.length}</b> комн.` : `В файл попадут все комнаты лагеря: <b>${rooms.length}</b>.`}</span>
     <span class="sp" style="flex:1"></span>
     ${filtered ? `<button class="b ro-ok" onclick="S.dashDept='';S.dashComp='';S.dashBlk='';S.dashEmpty=false;pDashboard()">${ico('x', 'sm')}Сбросить фильтры</button>` : ''}
     <button class="b p ro-ok" onclick="exportDashboard()" ${!rooms.length ? 'disabled' : ''}>${ico('down', 'sm')}Экспорт в Excel (ADR)</button>
   </div></div>`;

  h += `<div class="kpis">
    <div class="kpi a"><div class="l">Загрузка</div><div class="v">${load}%</div><div class="meter ${load >= 95 ? 'f' : load >= 80 ? 'h' : ''}"><i style="width:${load}%"></i></div></div>
    <div class="kpi"><div class="l">Занято мест</div><div class="v">${occ}</div><div class="s">из ${places}</div></div>
    <div class="kpi g"><div class="l">Свободно мест</div><div class="v">${Math.max(0, places - occ - blkd)}</div><div class="s">пустых комнат: ${freeRooms}${blkd ? ` · заблокировано мест: ${blkd}` : ''}</div></div>
    <div class="kpi"${blkR ? ' onclick="blkList()" style="cursor:pointer" title="Список заблокированных мест"' : ''}><div class="l">${ico('lock', 'sm')} Заблокировано комнат</div><div class="v">${blkR}</div><div class="s">${blkR ? `мест: ${blkd}${blkP ? ` · для сотрудников: ${blkP}` : ''} · <a href="#" onclick="event.stopPropagation();blkList();return false" style="color:inherit">список →</a>` : 'нет блокировок'}</div></div>
    <div class="kpi"><div class="l">Комнат</div><div class="v">${rooms.length}</div><div class="s">${filtered ? 'по фильтру' : 'в ' + blocks.length + ' блоках'}</div></div>
    <div class="kpi ${soon ? 'r' : ''}"><div class="l">Выезд в ближайшие 2 дня</div><div class="v">${soon}</div><div class="s"><a href="#" onclick="go('out');return false" style="color:inherit">все выезды →</a></div></div>
  </div>`;
  // неготовые комнаты — списком, нажатие открывает комнату
  if (nsR.length) h += `<div class="ns-list"><span class="mu">Не готовы к заселению: <b>${nsR.length}</b></span> ${nsR.sort(roomSort).slice(0, 60).map((r) => `<button class="pill" onclick="openRoom('${r.key}')" title="${esc(uiRoomStText(r))}">${r.b}-${r.n} <span class="c ${ROOM_ST[r.st.s].c}">${ROOM_ST[r.st.s].t}</span></button>`).join('')}${nsR.length > 60 ? ` <span class="mu">и ещё ${nsR.length - 60}</span>` : ''}</div>`;

  const comps = Object.keys(matrix).sort((a, b) => a.localeCompare(b, 'ru'));
  const shownB = S.dashBlk ? [S.dashBlk] : blocks;
  const colTot = {};
  comps.forEach((c) => shownB.forEach((b) => (colTot[b] = (colTot[b] || 0) + (matrix[c][b] || 0))));
  h += `<h3>Проживающие по компаниям и блокам <span class="cnt">${people.length}</span><span class="mu" style="text-transform:none;letter-spacing:0;font-weight:400">· нажмите на компанию или блок, чтобы показать их комнаты</span></h3>` +
    `<div class="tw"><table class="matrix-table"><thead><tr><th class="sticky-col">Компания</th>${shownB.map((b) => `<th class="clk${S.dashBlk === b ? ' sel' : ''}" onclick="dashSet('dashBlk',S.dashBlk==='${b}'?'':'${b}')" title="Показать блок ${b}">${b}</th>`).join('')}<th class="tot">Всего</th></tr></thead><tbody>` +
    (comps.length
      ? comps.map((c) => `<tr class="k${S.dashComp === c ? ' sel' : ''}" onclick="dashSet('dashComp',S.dashComp===decodeURIComponent('${qa(c)}')?'':decodeURIComponent('${qa(c)}'))" title="Показать комнаты компании"><td class="sticky-col">${esc(c)}</td>${shownB.map((b) => { const v = matrix[c][b] || 0; return `<td class="${v ? '' : 'cell-zero'}">${v || '—'}</td>`; }).join('')}<td class="tot">${matrix[c].total}</td></tr>`).join('') +
        `<tr><td class="sticky-col"><b>Итого</b></td>${shownB.map((b) => `<td><b>${colTot[b] || '—'}</b></td>`).join('')}<td class="tot">${people.length}</td></tr>`
      : noRows(shownB.length + 2, 'Нет данных')) +
    '</tbody></table></div>';

  if (filtered) {
    const A = idx(DB.assign);
    h += `<h3>Комнаты по фильтру <span class="cnt">${rooms.length}</span></h3>`;
    h += rooms.length
      ? `<div class="rgrid">${rooms.map((r) => roomCard(r, I[r.key] || [], (A[r.key] || []).length, true)).join('')}</div>`
      : '<div class="card empty">Ничего не найдено</div>';
  } else {
    h += `<h3>Блоки</h3><div class="tiles">`;
    blocks.forEach((b) => {
      const rs = Object.values(DB.rooms).filter((r) => r.b === b);
      const occB = rs.reduce((s, r) => s + Math.min(2, (I[r.key] || []).length), 0), pl = rs.length * 2;
      const pc = pl ? Math.round((occB / pl) * 100) : 0;
      h += `<div class="tile" onclick="S.blk='${b}';go('board')">
        <div class="t"><b>${b}</b><span>${pc}%</span></div>
        <div class="meter ${pc >= 95 ? 'f' : pc >= 80 ? 'h' : ''}"><i style="width:${pc}%"></i></div>
        <div class="ft"><span>${occB} из ${pl} мест</span><span>${rs.length} комн.</span></div></div>`;
    });
    h += `</div>`;
  }
  { const o = overFull(); if (o.length) h = `<div class="card acc tight" style="margin-bottom:14px"><div class="row" style="margin:0"><b>Переполненные комнаты: ${o.length}</b><span class="mu">больше двух жильцов (не отмечены третьим) — заселяли одновременно с разных компьютеров?</span>${o.slice(0, 12).map(([k, n]) => `<button class="b s" onclick="openRoom('${k}')">${k.replace('|', '-')} · ${n}</button>`).join('')}</div></div>` + h; }
  { const d = dupFind(); if (d.total || d.twice.length) h = `<div class="card acc tight" style="margin-bottom:14px"><div class="row" style="margin:0"><b>В базе есть повторяющиеся записи: ${d.total + d.twice.length}</b><span class="mu">${d.twice.length ? 'в двух комнатах ' + d.twice.length + ' · ' : ''}проживающие ${d.people.length} · закрепления ${d.assign.length} · брони ${d.book.length} · Enclosement ${d.enc.length}</span><button class="b s p edit" style="margin-left:auto" onclick="go('data')">Убрать дубли</button></div></div>` + h; }
  $('#main').innerHTML = h;
  if (S.dashFocus) {
    S.dashFocus = 0;
    const di = $('#dash-dept');
    if (di) { di.focus(); di.setSelectionRange(di.value.length, di.value.length); }
  }
}
// ───────── ЭКСПОРТ В EXCEL (формат ADR) ─────────
// Собирает книгу в том же виде, что рабочий файл ADR: сводный лист + по листу на каждый блок
// (3 этажа рядом, по 2 строки на комнату), «Список ADR», «Проверка закреплений».
// Дополнительно — лист «Проживание» с датами заезда/выезда (в ADR их нет).
// Excel-формулы остаются живыми: при правке в файле всё пересчитывается.
const ADR_ORDER = CAMP.order || [];
const ADR_LIST = 'Список ADR', ADR_CHECK = 'Проверка закреплений', ADR_SUM = 'Blocks Cumulative Summary';
const ADR_W = [4.5, 6, 18, 22, 30, 24, 5, 3, 22, 26, 13, 16, 13, 16, 2]; // ширины колонок одного этажа
const ADR_FILL = { blue: 'BDD6EE', blue2: 'BDD7EE', room: 'FBE4D5', mid: '9CC2E5', pos: '00FF00', wa: 'FFFF00', wb: '00FFFF', flr: 'FFFF00', hdr: 'ED7D31', white: 'FFFFFF', sum: 'D9E1F2' };
const adrCol = (n) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const adrQ = (b) => "'" + String(b).replace(/'/g, "''") + "'";
const adrOrd = (f) => (f == 1 ? '1ST' : f == 2 ? '2ND' : f == 3 ? '3RD' : f + 'TH');

// src — какие комнаты выгружать: по умолчанию весь лагерь, при выборе департамента — только его комнаты
function adrPlan(src = DB) {
  // овертайм возвращается в шаблон как « over» после фамилии
  src = { ...src, people: src.people.map((p) => ({ ...p, dept: deptOut(p), ...(p.iso ? { comp: p.isoRaw || 'изоляция' } : {}), ...(p.ot || p.mv || p.note ? { sur: [p.sur, p.note, p.mv && p.mv.replace('|', '/'), p.ot && 'over'].filter(Boolean).join(' ') } : {}) })) };
  const I = idx(src.people), A = idx(src.assign);
  const blocks = [...new Set(Object.values(src.rooms).map((r) => r.b))].sort((a, b) => a.localeCompare(b, 0, { numeric: true }));
  const order = [...ADR_ORDER.filter((b) => blocks.includes(b)), ...blocks.filter((b) => !ADR_ORDER.includes(b))];
  const compOf = (p) => String(p.comp || '').trim();

  // ---- мета по блокам: этажи, позиции статистики ----
  const meta = {};
  order.forEach((b) => {
    const rs = Object.values(src.rooms).filter((r) => r.b === b).sort((x, y) => x.n - y.n);
    const fl = {};
    rs.forEach((r) => (fl[r.f] = fl[r.f] || []).push(r));
    const groups = Object.keys(fl).map(Number).sort((x, y) => x - y)
      .map((f) => ({ f, o: (f - 1) * 15, rooms: fl[f], last: 6 + 2 * fl[f].length }));
    const maxR = Math.max(1, ...groups.map((g) => g.rooms.length));
    const people = rs.flatMap((r) => I[r.key] || []);
    const comps = [...new Set(people.map(compOf).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'ru')).map((c) => ({ label: c, blank: false }));
    if (people.some((p) => !compOf(p)) || !comps.length) comps.push({ label: 'Без компании', blank: true });
    const s0 = 8 + 2 * maxR, c0 = s0 + 6;
    meta[b] = { groups, maxR, s0, c0, totalRow: c0 + comps.length, comps };
  });

  // ---- «слоты» = строки всех комнат (общие для Списка ADR и Проверки закреплений) ----
  const slots = [];
  order.forEach((b) => meta[b].groups.forEach((g) => g.rooms.forEach((r, i) => {
    for (let j = 0; j < 2; j++) slots.push({ b, o: g.o, row: 7 + 2 * i + j, room: r.n });
  })));
  const NL = slots.length + 1; // последняя строка Списка ADR

  const sheets = [];
  const mk = (name) => { const sh = { name, cells: {}, merges: [], widths: {}, heights: {}, cf: [], filter: null }; sheets.push(sh); return sh; };
  const put = (sh, r, c, val, s) => { sh.cells[r + ',' + c] = { val, s: s || {} }; };
  const box = (sh, r1, c1, r2, c2, val, s) => { // объединённая область со стилем на каждой ячейке
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) put(sh, r, c, r == r1 && c == c1 ? val : null, s);
    if (r1 != r2 || c1 != c2) sh.merges.push([r1, c1, r2, c2]);
  };
  const F = (f) => ({ f });
  const redCF = (sh, ref) => sh.cf.push({ ref, text: '❌' });

  // ================= 1. СВОДНЫЙ ЛИСТ =================
  const sm = mk(ADR_SUM);
  const cols = [];
  blocks.forEach((b) => meta[b] && meta[b].groups.forEach((g) => cols.push({ b, g, label: b + '-' + g.f })));
  const nC = cols.length, tc = nC + 2; // колонка TOTAL
  sm.widths[1] = 46; for (let c = 2; c <= tc; c++) sm.widths[c] = 9;
  box(sm, 1, 1, 1, tc, 'Blocks Cumulative Summary', { b: true, sz: 14, al: 'left' });
  const hdr = (r, title) => {
    put(sm, r, 1, title, { b: true, fill: ADR_FILL.sum, bd: 'thin' });
    cols.forEach((c, i) => put(sm, r, i + 2, c.label, { b: true, al: 'center', fill: ADR_FILL.sum, bd: 'thin' }));
    put(sm, r, tc, 'TOTAL', { b: true, al: 'center', fill: ADR_FILL.sum, bd: 'thin' });
  };
  hdr(2, '');
  const statRows = [
    ['Number of FREE ROOMS', 0], ['Number of FREE PLACES', 1], ['Number of OCCUPIED PLACES', 2],
    ['Number of Rooms / Количество комнат', 3], ['Total number of PLACES / Общее количество мест', 4],
  ];
  statRows.forEach(([lab, k], ri) => {
    const r = 3 + ri;
    put(sm, r, 1, lab, { b: true, bd: 'thin' });
    cols.forEach((c, i) => put(sm, r, i + 2, F(`${adrQ(c.b)}!${adrCol(c.g.o + 5)}${meta[c.b].s0 + k}`), { al: 'center', bd: 'thin' }));
    put(sm, r, tc, F(`SUM(B${r}:${adrCol(tc - 1)}${r})`), { b: true, al: 'center', bd: 'thin' });
  });
  // компании
  const allComps = [...new Set(src.people.map(compOf).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'ru'));
  const compRows = allComps.map((c) => ({ label: c, blank: false }));
  if (src.people.some((p) => !compOf(p))) compRows.push({ label: 'Без компании', blank: true });
  const r0 = 10;
  hdr(r0 - 1, 'COMPANIES');
  compRows.forEach((cr, ri) => {
    const r = r0 + ri;
    put(sm, r, 1, cr.label, { bd: 'thin' });
    cols.forEach((c, i) => {
      const Fc = adrCol(c.g.o + 6), Gc = adrCol(c.g.o + 7), q = adrQ(c.b);
      const rng = (L) => `${q}!$${L}$7:$${L}$${c.g.last}`;
      put(sm, r, i + 2, F(cr.blank ? `COUNTIFS(${rng(Fc)},"",${rng(Gc)},1)` : `COUNTIF(${rng(Fc)},$A${r})`), { al: 'center', bd: 'thin' });
    });
    put(sm, r, tc, F(`SUM(B${r}:${adrCol(tc - 1)}${r})`), { b: true, al: 'center', bd: 'thin' });
  });
  const rT = r0 + compRows.length;
  put(sm, rT, 1, 'TOTAL', { b: true, fill: ADR_FILL.sum, bd: 'thin' });
  for (let c = 2; c <= tc; c++) put(sm, rT, c, compRows.length ? F(`SUM(${adrCol(c)}${r0}:${adrCol(c)}${rT - 1})`) : 0, { b: true, al: 'center', fill: ADR_FILL.sum, bd: 'thin' });
  // загруженность
  const rl = rT + 3;
  hdr(rl - 1, '');
  put(sm, rl, 1, 'Загруженность (%)', { b: true, bd: 'thin' });
  for (let c = 2; c <= tc; c++) put(sm, rl, c, F(`IFERROR(${adrCol(c)}5/${adrCol(c)}7,0)`), { al: 'center', bd: 'thin', nf: '0%' });
  const letters = [...new Set(cols.map((c) => c.b[0]))].sort().reverse(); // C, B, A — как в образце
  letters.forEach((L, i) => {
    const cc = cols.map((c, k) => (c.b[0] == L ? adrCol(k + 2) : null)).filter(Boolean);
    put(sm, rl + 1 + i, 1, 'Тотал ' + L, { b: true, bd: 'thin' });
    put(sm, rl + 1 + i, 2, F(`IFERROR(SUM(${cc.map((x) => x + '5').join(',')})/SUM(${cc.map((x) => x + '7').join(',')}),0)`), { al: 'center', bd: 'thin', nf: '0%' });
  });
  put(sm, rl + 1 + letters.length, 1, 'Grand Total', { b: true, fill: ADR_FILL.sum, bd: 'thin' });
  put(sm, rl + 1 + letters.length, 2, F(`IFERROR(${adrCol(tc)}5/${adrCol(tc)}7,0)`), { b: true, al: 'center', fill: ADR_FILL.sum, bd: 'thin', nf: '0%' });

  // ================= 2. ЛИСТЫ БЛОКОВ =================
  order.forEach((b) => {
    const m = meta[b], sh = mk(b), isA = b[0] == 'A', KG = CAMP.posCol != null ? CAMP.posCol + 1 : 0;
    const asg = {};
    m.groups.forEach((g) => g.rooms.forEach((r) => {
      const L = A[r.key] || [];
      asg[r.key] = { A: L.filter((a) => a.shift == 'A'), B: L.filter((a) => a.shift == 'B') };
    }));
    m.groups.forEach((g) => {
      const o = g.o, c = (k) => o + k, L = (k) => adrCol(o + k);
      ADR_W.forEach((w, k) => (sh.widths[o + k + 1] = w));
      // шапка
      box(sh, 4, c(4), 4, c(5), b, { b: true, sz: 14 });
      box(sh, 5, c(1), 5, c(8), CAMP.auto ? `${b} ${g.f == 1 ? 'RIGHT' : 'LEFT'} WING` : `${adrOrd(g.f)} FLOOR / ${g.f} ЭТАЖ`, { b: true, fill: ADR_FILL.flr, bd: 'medium' });
      const H = (k, t, s) => put(sh, 6, c(k), t, Object.assign({ b: true, al: 'center', wrap: true, bd: 'medium' }, s));
      H(1, 'Resident№'); H(2, 'Room         №'); H(3, 'Name'); H(4, 'Surname'); H(5, CAMP.col5); H(6, 'Company');
      H(7, 'Number for total amount control', { sz: 8 }); H(8, 'Booking Plan', { sz: 8 });
      if (KG) { H(KG, 'POSITION'); H(CAMP.planCol + 1, 'Вахта А', { sz: 8 }); H(CAMP.planCol + 2, 'Вахта В', { sz: 8 }); }
      else {
        H(10, isA ? 'POSITION' : 'Department');
        box(sh, 6, c(11), 6, c(12), isA ? 'Вахта А' : 'Закрепления', { b: true, fill: ADR_FILL.hdr, bd: 'medium' });
        box(sh, 6, c(13), 6, c(14), isA ? 'Вахта В' : 'Закрепления', { b: true, fill: ADR_FILL.hdr, bd: 'medium' });
      }
      sh.heights[6] = 34.5;
      // комнаты
      g.rooms.forEach((r, i) => {
        const r1 = 7 + 2 * i, r2 = r1 + 1, res = (I[r.key] || []).slice(0, 2), as = asg[r.key];
        // брони на свободные места — как пишут в ADR: ячейка имени пустая, «Имя Фамилия 11/12» в ячейке фамилии
        const bks = bk().filter((x) => x.key === r.key && x.to >= today()).sort((x, y) => x.from.localeCompare(y.from));
        const bg = i % 2 == 0 ? ADR_FILL.blue : ADR_FILL.white;
        box(sh, r1, c(2), r2, c(2), r.n, { b: true, al: 'center', fill: ADR_FILL.room });
        box(sh, r1, c(8), r2, c(8), F(`IF(${L(7)}${r1}+${L(7)}${r2}>0,"1","0")`), { al: 'center', fill: ADR_FILL.mid });
        box(sh, r1, c(15), r2, c(15), F(`COUNTA(${L(6)}${r1}:${L(6)}${r2})`), { al: 'center', fill: ADR_FILL.mid });
        for (let j = 0; j < 2; j++) {
          const rr = r1 + j, p = res[j], a1 = as.A[j], a2 = as.B[j];
          const T = (v) => (v === undefined || v === null || v === '' ? null : v);
          put(sh, rr, c(1), F(`IF(${L(KG ? 3 : 9)}${rr}="","",IF(COUNTIFS('${ADR_LIST}'!$A$2:$A$${NL},${L(3)}${rr}&"",'${ADR_LIST}'!$B$2:$B$${NL},${L(4)}${rr}&"",'${ADR_LIST}'!$C$2:$C$${NL},${L(5)}${rr}&"")>1,"❌","✅"))`), { fill: ADR_FILL.blue });
          // бронь на компанию, которая уже действует, — название компании в ячейке имени, как в ADR
          const bq = !p ? bks[j - res.length] : null, bqC = bq && bq.co && bq.from <= iso(new Date());
          put(sh, rr, c(3), p ? T(p.name) : bqC ? nm(bq) : null, { fill: bg });
          put(sh, rr, c(4), p ? T(p.sur) : bq && !bqC ? `${nm(bq)} ${bq.from.slice(8, 10)}/${bq.from.slice(5, 7)}` : null, { fill: bg });
          // Перманент: в колонке «Ключ» — дата выезда
          put(sh, rr, c(5), p ? T(CAMP.dateCol != null ? (p.out ? p.out.split('-').reverse().join('.') : '') : p.emp) : null, { fill: bg });
          put(sh, rr, c(6), p ? T(p.comp) : null, { fill: bg });
          put(sh, rr, c(7), F(`COUNTA(${L(3)}${rr})`), { al: 'center', fill: ADR_FILL.blue });
          if (KG) {
            // Кереге: должность и Booking Plan («Имя Фамилия» одной ячейкой) — как в их шаблоне
            put(sh, rr, c(KG), T(p && p.dept), { fill: bg });
            // пометка комнаты («изоляция», «ремонт») — в первой свободной строке, как в их файле
            if (!p && r.dept && /^[а-яёa-z]/.test(r.dept) && j == res.length) put(sh, rr, c(3), r.dept, { fill: bg });
            put(sh, rr, c(CAMP.planCol + 1), a1 ? T(nm(a1)) : null, { fill: bg });
            put(sh, rr, c(CAMP.planCol + 2), a2 ? T(nm(a2)) : null, { fill: bg });
            continue;
          }
          put(sh, rr, c(9), F(`IF(OR(ISBLANK(${L(3)}${rr}),ISBLANK(${L(4)}${rr})),"",CONCATENATE(${L(3)}${rr}," ",${L(4)}${rr},"",${L(5)}${rr}))`), { fill: ADR_FILL.mid, bd: 'none' });
          put(sh, rr, c(10), T((p && p.dept) || r.dept || (!p && r.cmt) || ''), { b: true, fill: ADR_FILL.pos });
          put(sh, rr, c(11), a1 ? T(a1.name) : null, { b: true, fill: ADR_FILL.wa });
          put(sh, rr, c(12), a1 ? T(a1.sur) : null, { b: true, fill: ADR_FILL.wa });
          put(sh, rr, c(13), a2 ? T(a2.name) : null, { b: true, fill: ADR_FILL.wb });
          put(sh, rr, c(14), a2 ? T(a2.sur) : null, { b: true, fill: ADR_FILL.wb });
        }
      });
      redCF(sh, `${L(1)}7:${L(1)}${g.last}`);
      // статистика
      const s0 = m.s0, V = L(5);
      const SR = (i, text, v) => { put(sh, s0 + i, c(4), text, { b: true, wrap: true, bd: 'thin' }); put(sh, s0 + i, c(5), v, { b: true, al: 'center', bd: 'thin' }); };
      const rng = (k) => `$${L(k)}$7:$${L(k)}$${g.last}`;
      SR(0, 'Number of FREE ROOMS/Количество свободных номеров:', F(`${g.rooms.length}-COUNTIF(${rng(8)},"1")`));
      SR(1, 'Number of FREE PLACES/Количество свободных мест:', F(`${V}${s0 + 4}-${V}${s0 + 2}`));
      SR(2, 'Number of OCCUPIED PLACES/Количество оккупированных мест:', F(`SUM(${rng(7)})`));
      SR(3, 'Number of Rooms', g.rooms.length);
      SR(4, 'Total number of PLACES/Общее количество мест:', F(`${V}${s0 + 3}*2`));
      put(sh, s0 + 5, c(4), 'OCCUPANTS BY COMPANY', { b: true, fill: ADR_FILL.sum, bd: 'thin' });
      put(sh, s0 + 5, c(5), null, { fill: ADR_FILL.sum, bd: 'thin' });
      m.comps.forEach((cm, i) => {
        const rr = m.c0 + i;
        put(sh, rr, c(4), cm.label, { bd: 'thin' });
        put(sh, rr, c(5), F(cm.blank ? `COUNTIFS(${rng(6)},"",${rng(7)},1)` : `COUNTIF(${rng(6)},${L(4)}${rr})`), { al: 'center', bd: 'thin' });
      });
      put(sh, m.totalRow, c(4), 'TOTAL', { b: true, fill: ADR_FILL.sum, bd: 'thin' });
      put(sh, m.totalRow, c(5), F(`SUM(${V}${m.c0}:${V}${m.totalRow - 1})`), { b: true, al: 'center', fill: ADR_FILL.sum, bd: 'thin' });
    });
  });

  // ================= 3. СПИСОК ADR =================
  const ls = mk(ADR_LIST);
  ['Name', 'Surname', 'Employee Number', 'Company', 'BLOCK', 'Room', 'Name Surname'].forEach((t, i) => put(ls, 1, i + 1, t, { b: true, fill: ADR_FILL.sum, bd: 'thin' }));
  [16, 20, 28, 28, 8, 8, 30].forEach((w, i) => (ls.widths[i + 1] = w));
  slots.forEach((s, i) => {
    const r = i + 2, q = adrQ(s.b);
    [3, 4, 5, 6].forEach((k, ci) => { const ref = `${q}!${adrCol(s.o + k)}${s.row}`; put(ls, r, ci + 1, F(`IF(${ref}="","",${ref})`), {}); });
    put(ls, r, 5, s.b, {}); put(ls, r, 6, s.room, {});
    put(ls, r, 7, F(`IF(OR(A${r}="",B${r}=""),"",A${r}&" "&B${r})`), {});
  });
  ls.filter = `A1:G${NL}`;

  // ================= 4. ПРОВЕРКА ЗАКРЕПЛЕНИЙ =================
  const ck = mk(ADR_CHECK);
  ['✅/ ❌', 'Name', 'Surname', 'Name Surname', 'Block', 'Room', '✅/ ❌', 'Name', 'Surname', 'Name Surname', 'Block', 'Room']
    .forEach((t, i) => put(ck, 1, i + 1, t, { b: true, fill: i < 6 ? ADR_FILL.wa : ADR_FILL.wb, bd: 'thin' }));
  [8, 16, 20, 30, 8, 8, 8, 16, 20, 30, 8, 8].forEach((w, i) => (ck.widths[i + 1] = w));
  slots.forEach((s, i) => {
    const r = i + 2, q = adrQ(s.b);
    const ref = (k) => `${q}!${adrCol(s.o + k)}${s.row}`;
    put(ck, r, 1, F(`IF(D${r}="","",IF(COUNTIF($D$2:$D$${NL},D${r})+COUNTIF($J$2:$J$${NL},D${r})>1,"❌","✅"))`), {});
    put(ck, r, 2, F(`IF(${ref(11)}="","",${ref(11)})`), {}); put(ck, r, 3, F(`IF(${ref(12)}="","",${ref(12)})`), {});
    put(ck, r, 4, F(`IF(OR(B${r}="",C${r}=""),"",CONCATENATE(B${r}," ",C${r}))`), {});
    put(ck, r, 5, s.b, {}); put(ck, r, 6, s.room, {});
    put(ck, r, 7, F(`IF(J${r}="","",IF(COUNTIF($D$2:$D$${NL},J${r})+COUNTIF($J$2:$J$${NL},J${r})>1,"❌","✅"))`), {});
    put(ck, r, 8, F(`IF(${ref(13)}="","",${ref(13)})`), {}); put(ck, r, 9, F(`IF(${ref(14)}="","",${ref(14)})`), {});
    put(ck, r, 10, F(`IF(OR(H${r}="",I${r}=""),"",CONCATENATE(H${r}," ",I${r}))`), {});
    put(ck, r, 11, s.b, {}); put(ck, r, 12, s.room, {});
  });
  redCF(ck, `A2:A${NL}`); redCF(ck, `G2:G${NL}`);

  // ================= 5. ПРОЖИВАНИЕ (даты заезда/выезда) =================
  const pr = mk('Проживание');
  ['Блок', 'Комната', 'Имя', 'Фамилия', 'Таб. №', 'Компания', 'Департамент', 'Вахта', 'Заезд', 'Выезд', 'Осталось дней']
    .forEach((t, i) => put(pr, 1, i + 1, t, { b: true, fill: ADR_FILL.sum, bd: 'thin' }));
  [8, 10, 16, 20, 14, 28, 24, 8, 12, 12, 14].forEach((w, i) => (pr.widths[i + 1] = w));
  const rank = (b) => { const i = order.indexOf(b); return i < 0 ? 999 : i; };
  const ppl = src.people.map((p) => ({ p, r: src.rooms[p.key] })).filter((x) => x.r)
    .sort((x, y) => rank(x.r.b) - rank(y.r.b) || x.r.n - y.r.n || (x.p.sur || '').localeCompare(y.p.sur || ''));
  ppl.forEach(({ p, r }, i) => {
    [r.b, r.n, p.name, p.sur, p.emp, p.comp, p.dept, p.shift, p.in, p.out, p.out ? diff(p.out) : '']
      .forEach((v, k) => put(pr, i + 2, k + 1, v === '' || v === undefined ? null : v, {}));
  });
  pr.filter = `A1:K${ppl.length + 1}`;

  // порядок вкладок: сводка, блоки, затем служебные
  return sheets;
}

async function adrWrite(sheets) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Turan Camp';
  wb.calcProperties = { fullCalcOnLoad: true };
  const thin = { style: 'thin', color: { argb: 'FF000000' } }, med = { style: 'medium', color: { argb: 'FF000000' } };
  sheets.forEach((sh) => {
    const ws = wb.addWorksheet(sh.name);
    Object.entries(sh.widths).forEach(([c, w]) => (ws.getColumn(+c).width = w));
    Object.entries(sh.heights).forEach(([r, h]) => (ws.getRow(+r).height = h));
    Object.entries(sh.cells).forEach(([key, { val, s }]) => {
      const [r, c] = key.split(',').map(Number), cell = ws.getCell(r, c);
      if (val !== null && val !== undefined) cell.value = typeof val === 'object' ? { formula: val.f } : val;
      cell.font = { name: 'Calibri', size: s.sz || 12, bold: !!s.b };
      if (s.fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + s.fill } };
      if (s.bd !== 'none') { const bd = s.bd == 'medium' ? med : thin; if (s.bd || s.fill) cell.border = { top: bd, left: bd, bottom: bd, right: bd }; }
      cell.alignment = { horizontal: s.al || 'left', vertical: 'middle', wrapText: !!s.wrap };
      if (s.nf) cell.numFmt = s.nf;
    });
    sh.merges.forEach(([r1, c1, r2, c2]) => ws.mergeCells(r1, c1, r2, c2));
    sh.cf.forEach(({ ref, text }) => ws.addConditionalFormatting({ ref, rules: [{ type: 'cellIs', operator: 'equal', formulae: ['"' + text + '"'], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFF9999' } } } }] }));
    if (sh.filter) ws.autoFilter = sh.filter;
  });
  return wb.xlsx.writeBuffer();
}

// rooms — какие комнаты выгружать (по умолчанию весь лагерь), tag — подпись в имени файла
async function exportADR(rooms, tag, day) {
  if (typeof ExcelJS === 'undefined') return alert('Библиотека ExcelJS не загрузилась (нужен интернет). Обновите страницу и попробуйте снова.');
  if (!Object.keys(DB.rooms).length) return toast('Нет данных для экспорта');
  // отчёт за прошедший рабочий день — жильцы на 15:00 того дня
  const PP = day && day < today() ? uiAsOf(DB, day) : DB.people;
  let src = PP === DB.people ? DB : { ...DB, people: PP };
  if (rooms) {
    if (!rooms.length) return toast('Нет комнат для экспорта');
    const keys = new Set(rooms.map((r) => r.key)), rm = {};
    rooms.forEach((r) => (rm[r.key] = r));
    src = { rooms: rm, people: PP.filter((p) => keys.has(p.key)), assign: DB.assign.filter((a) => keys.has(a.key)) };
  }
  try {
    toast('Готовлю Excel…');
    const buf = await adrWrite(adrPlan(src));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const t = tag ? '_' + tag.replace(/[\\/:*?"<>|«»]+/g, ' ').trim().replace(/\s+/g, '_') : '';
    a.download = (day || today()).split('-').reverse().join('_') + '_ADR_' + CAMP.name + t + '.xlsx';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    toast(rooms ? `Экспорт готов: ${Object.keys(src.rooms).length} комн.` : 'Экспорт готов');
  } catch (err) {
    console.error(err);
    alert('Ошибка экспорта: ' + err.message);
  }
}
function exportDashboard() {
  const f = !!(S.dashDept.trim() || S.dashBlk || S.dashComp || S.dashEmpty);
  const D = pastDay() || today();
  if (!f) return exportADR(null, '', D);
  return exportADR(dashScope(), [S.dashDept.trim(), S.dashComp, S.dashBlk, S.dashEmpty ? 'empty' : ''].filter(Boolean).join(' '), D);
}
function report() { return exportADR(); }

// ───────── БЛОКИ ─────────
// Колонки блока. Туран — по этажам. Где этажей нет — комнаты по номерам, поровну в 2 ряда (25 комнат + №0 → 13 и 13).
function boardCols(rs) {
  if (CAMP.floors !== false) {
    const fls = [...new Set(rs.map((r) => r.f))].sort((a, b) => a - b);
    return fls.map((f) => ({ title: f + ' этаж', rooms: rs.filter((r) => r.f == f) }));
  }
  const all = rs.slice().sort((a, b) => a.n - b.n), h = Math.ceil(all.length / 2);
  const t = (L) => (L.length ? `Комнаты ${L[0].n}–${L[L.length - 1].n}` : 'Комнаты');
  return [all.slice(0, h), all.slice(h)].filter((L) => L.length).map((L) => ({ title: t(L), rooms: L }));
}
function board() {
  const M = $('#main'),
    q = S.q.trim().toLowerCase();
  if (!Object.keys(DB.rooms).length) {
    M.innerHTML = empty;
    return;
  }

  // глобальный поиск из шапки
  if (q) {
    const L = DB.people
      .map((p) => [p, uiFind(q, nsPrep(nm(p) + ' ' + p.emp + ' ' + p.key + ' ' + kd(p.key) + ' ' + p.dept + ' ' + p.comp))])
      .filter((x) => x[1]).sort((a, b) => b[1] - a[1]).map((x) => x[0])
      .slice(0, 200);
    // не проживают сейчас: справочник, недавно выехавшие, брони, рейтинг — для подрядчиков без таб. №
    const O = nameSearch(q).filter((x) => x.src !== 'live').slice(0, 60);
    // жильцы других городков (из облака, кэш 2 минуты)
    const xs = XC.L && Date.now() - XC.at < 120000;
    if (!xs && window.sbCamp && sbCamp.ok() && !XC.busy) uiXPeople().then(() => { if (S.page === 'board' && S.q.trim()) board(); });
    const X = (XC.L || []).map((p) => [p, uiFind(q, nsPrep(nm(p) + ' ' + (p.emp || '') + ' ' + uiXRoom(p.key) + ' ' + (p.dept || '') + ' ' + (p.comp || '')))])
      .filter((x) => x[1]).sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 60);
    const xh = X.length ? `<h3 style="margin-top:22px">В других городках <span class="cnt">${X.length}</span></h3>` + tw(['ФИО', 'Таб. №', 'Компания', 'Городок', 'Комната'],
      X.map((p) => `<tr><td><b>${esc(nm(p))}</b>${DB.people.some((y) => uiXSame(y, p)) ? ' <span class="c r" title="Числится и здесь, и там">и здесь</span>' : ''}</td><td>${esc(p.emp) || '<span class="mu">—</span>'}</td><td>${esc(p.comp)}</td><td><span class="c">${esc(p.xt)}</span></td><td>${esc(uiXRoom(p.key))}</td></tr>`).join(""))
      : (!xs && window.sbCamp && sbCamp.ok() ? '<div class="mu" style="margin-top:18px">Ищем в других городках…</div>' : '');
    M.innerHTML = `<h3>Проживают <span class="cnt">${L.length}</span></h3>` + peopleTable(L) +
      (O.length ? `<h3 style="margin-top:22px">Не проживают сейчас <span class="cnt">${O.length}</span></h3>` + tw(['ФИО', 'Таб. №', 'Компания', 'Где найден', 'Рейтинг'],
        O.map((x) => `<tr><td><b>${esc(nm(x))}</b>${x.f ? `<div class="sub"><span class="mu">${esc(x.f)}</span></div>` : ''}</td><td>${esc(x.emp) || '<span class="mu">—</span>'}</td><td>${esc(x.comp)}</td><td>${nfWhere(x)}</td><td>${stars(rOf(x)?.s, rk(x))}</td></tr>`).join('')) : '') + xh;
    return;
  }

  const I = idx(DB.people),
    A = idx(DB.assign),
    rs = Object.values(DB.rooms)
      .filter((r) => r.b == S.blk)
      .sort((a, b) => a.n - b.n);
  const occ = rs.reduce((s, r) => s + Math.min(2, (I[r.key] || []).length), 0), nsN = rs.filter(uiRoomSt).length;

  let h = `<div class="bar">
    <input list="dl-board" value="${esc(S.dept || '')}" placeholder="Фильтр по департаменту" onchange="S.dept=this.value.trim();board()" style="width:280px"><datalist id="dl-board">${depts().map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
    ${S.dept ? `<button class="b ro-ok" onclick="S.dept='';board()">${ico('x', 'sm')}Сбросить</button>` : ''}
    <label class="mu" style="display:inline-flex;gap:8px;align-items:center;cursor:pointer"><input type="checkbox" ${S.free ? 'checked' : ''} onchange="S.free=this.checked;board()"> Только со свободными местами</label>
    <label class="mu" style="display:inline-flex;gap:8px;align-items:center;cursor:pointer" title="Комнаты, за которыми никто не закреплён"><input type="checkbox" id="b-noasg" ${S.noAsg ? 'checked' : ''} onchange="S.noAsg=this.checked;board()"> Только незакреплённые</label>
    <label class="mu" style="display:inline-flex;gap:8px;align-items:center;cursor:pointer" title="Комнаты с заблокированными местами"><input type="checkbox" id="b-blk" ${S.onlyBlk ? 'checked' : ''} onchange="S.onlyBlk=this.checked;board()"> Только заблокированные</label>
    <span class="sp"></span>
    <span class="mu"><span class="c g">свободна</span> <span class="c y">1 место</span> <span class="c r">занята</span> · занято ${occ} из ${rs.length * 2}${nsN ? ` · не готовы к заселению: ${nsN}` : ''}</span>
  </div>`;

  // колонки: этажи (Туран) или две ровные половины по номерам комнат (Перманент, Кереге)
  const cols = boardCols(rs);
  const dm = S.dept ? deptMatcher(S.dept) : null;
  h += `<div class="floors-row" style="--cols:${cols.length || 1}">`;
  cols.forEach((col) => {
    const L = col.rooms.filter(
      (r) =>
        (!dm || (r.dept ? dm(r.dept) : (I[r.key] || []).some((p) => dm(p.dept)))) &&
        (!S.free || ((I[r.key] || []).length + uiBlk(r) < (uiSingle(r) ? 1 : 2) && !uiRoomSt(r))) &&
        (!S.noAsg || !(A[r.key] || []).length) &&
        (!S.onlyBlk || uiBlk(r) > 0)
    );
    h += `<div class="floor-column"><h3>${col.title} <span class="cnt">${L.length}</span></h3><div class="fl">`;
    h += L.map((r) => roomCard(r, I[r.key] || [], (A[r.key] || []).length)).join('');
    if (!L.length) h += `<div class="mu" style="padding:10px 2px">Нет комнат</div>`;
    h += `</div></div>`;
  });
  h += `</div>`;
  M.innerHTML = h;
}

// общая таблица людей (поиск, сотрудники)
function peopleTable(L, limit = 500) {
  return tw(
    ['ФИО', 'Таб. №', 'Компания', 'Департамент', 'Комната', 'Вахта', 'Рейтинг', 'До выезда'],
    L.slice(0, limit).map((p) => {
      const r = rOf(p);
      return `<tr class="k" onclick="openRoom('${p.key}')"><td><b>${esc(nm(p))}</b>${dupIcon(p)}<div class="sub">${stayTags(p)}</div></td><td>${esc(p.emp) || '<span class="mu">—</span>'}</td><td>${esc(p.comp)}</td><td>${esc(p.dept)}</td><td>${kd(p.key)}</td><td>${shB(p.shift)}</td><td>${stars(r?.s, rk(p))}</td><td>${chip(p)}</td></tr>`;
    }).join('') || noRows(8),
    L.length > limit ? `Показаны первые ${limit} из ${L.length} — уточните фильтр` : ''
  );
}

// ───────── КАРТОЧКА КОМНАТЫ ─────────
// Модалка показывает ОДИН раздел за раз (вкладки), а не всё сразу.
const MTABS = [
  ['res', 'Жильцы'],
  ['in', 'Заселить'],
  ['book', 'Брони'],
  ['assign', 'Закрепления'],
  ['cm', 'Комментарии'],
  ['hist', 'История'],
];
function setMT(t) {
  S.mt = t;
  if (S.open) openRoom(S.open);
}
// история комнаты: последние выехавшие (до 3) с датой выезда
function roomLast(r) {
  const L = (r && r.last) || [];
  if (!L.length) return `<div class="empty" style="padding:30px">${ico('clock')}<div>Пока никто не выезжал из этой комнаты</div><div class="mu" style="margin-top:6px">Здесь будут последние 3 жильца и дата их выезда</div></div>`;
  const how = (x) => x.how === 'mv' ? `переселён${x.to ? ' в ' + kd(x.to) : ''}` : x.how === 'adr' ? 'нет в новом файле ADR' : 'выселен';
  return `<div class="mu" style="margin-bottom:8px">Последние жильцы (до 3) и дата выезда</div><div class="tw"><table><thead><tr><th>ФИО</th><th>Таб. № · компания</th><th>Заезд</th><th>Выезд</th></tr></thead><tbody>${L.map((x) =>
    `<tr><td><b>${esc(nm(x))}</b></td><td class="mu">${[esc(x.emp), esc(x.comp)].filter(Boolean).join(' · ') || '—'}</td><td>${x.in ? fdy(x.in) : '—'}</td><td><b>${fdy(uiLocDay(new Date(x.gone)))}</b><div class="sub">${how(x)}</div></td></tr>`).join('')}</tbody></table></div>`;
}
// плашка блокировок во вкладке «Жильцы»: каждая — для кого / до какой даты / причина, «Снять»; для человека — «Заселить»
function roomBlkBar(r, key, res) {
  const L = uiBlkL(r), free = (uiSingle(r) ? 1 : 2) - res.length - L.length, ed = canEdit();
  if (!L.length && (free < 1 || !ed)) return '';
  const row = (x, i) => `<div class="blk-it">${ico('lock', 'sm')}<b>${esc(('Место заблокировано ' + uiBlkOne(x)).trim())}</b><span class="mu">${esc([x.u, x.at ? fd(x.at.slice(0, 10)) : ''].filter(Boolean).join(' · '))}</span>
    ${ed ? `<span style="margin-left:auto;display:flex;gap:6px">${x.p ? `<button class="b s p" onclick="blkIn('${qa(key)}',${i})" title="Заселить того, для кого держим место">Заселить</button>` : ''}<button class="b s" onclick="blkOff('${qa(key)}',${i})">Снять</button></span>` : ''}</div>`;
  return `<div class="blk-bar">${L.map(row).join('')}${ed && free > 0 ? `<div class="blk-it"><span class="mu">Свободных мест: ${free}</span><span style="margin-left:auto;display:flex;gap:6px"><button class="b s" onclick="blkAdd('${qa(key)}',1)" title="Никого не заселять на свободное место: до даты или пока не приедет нужный сотрудник">${ico('lock', 'sm')}Заблокировать место</button>${free > 1 ? `<button class="b s" onclick="blkAdd('${qa(key)}',2)" title="Заблокировать оба места — всю комнату">${ico('lock', 'sm')}Заблокировать 2 места</button>` : ''}</span></div>` : ''}</div>`;
}
async function blkAdd(key, n2) {
  key = decodeURIComponent(key);
  const r = DB.rooms[key];
  if (!r || !canEdit()) return;
  const n = DB.people.filter((p) => p.key === key).length, b = uiBlk(r), free = (uiSingle(r) ? 1 : 2) - n - b;
  if (free < 1) return toast('Свободных мест нет — блокировать нечего');
  const ok = await uiDialog({ title: 'Заблокировать место в ' + kd(key), ok: 'Заблокировать',
    body: `<p class="mu" style="margin-top:0">На заблокированное место никого не заселят — ни из «Проживания», ни из Enclosement, ни по брони. Если указан сотрудник — его самого заселить можно, блокировка тогда снимется сама.</p>
      <div class="sec-t" style="margin:10px 0 6px">Для кого держим место <span class="mu">(необязательно)</span></div>
      ${nameFinder('bl')}
      <div class="grid2" style="margin-top:6px;gap:8px"><input id="bl-e" placeholder="Таб. № — Enter найдёт" onkeydown="if(event.key==='Enter')blkEmp()"><input id="bl-c" placeholder="Компания"><input id="bl-n" placeholder="Имя"><input id="bl-u" placeholder="Фамилия"></div>
      <div class="row" style="margin:10px 0 0">
        <label class="fld"><span>До какой даты <span class="mu">(включительно; пусто — пока не снимут)</span></span><input type="date" id="bl-to" min="${today()}"></label>
        ${free > 1 ? `<label class="fld"><span>Сколько мест заблокировать</span><select id="bl-n2"><option value="1">1 место</option><option value="2" ${n2 === 2 ? 'selected' : ''}>2 места — вся комната</option></select></label>` : ''}</div>
      <label class="fld" style="margin-top:10px"><span>Причина</span><input id="blk-why" placeholder="Например: держим для сменщика" maxlength="200"></label>` });
  if (!ok) return;
  const V = uiDialog.vals || {}, g = (k) => String(V[k] || '').trim().replace(/\s+/g, ' ');
  const p = { name: g('bl-n'), sur: g('bl-u'), emp: g('bl-e').replace(/\.0$/, ''), comp: g('bl-c') };
  const to = g('bl-to'), why = g('blk-why').slice(0, 200), cnt = Math.min(free, +V['bl-n2'] || 1);
  if (to && to < today()) return toast('Дата блокировки уже прошла');
  const who = p.name || p.sur || p.emp ? p : null;
  if (who) {
    const hk = uiBlkFor(DB, who);
    if (hk) return toast(`Для ${uiBlkPN(who)} уже держат место в ${kd(hk)}`);
  }
  const at = new Date().toISOString(), u = window.sbEmail || '', mk = (i) => ({ r: why, at, u, ...(to ? { to } : {}), ...(i === 0 && who ? { p: who } : {}) });
  r.blk = uiBlkL(r).concat(Array.from({ length: cnt }, (_, i) => mk(i)));
  log('Блокировка места', `${kd(key)}: ${r.blk.slice(-cnt).map((x) => ('место ' + uiBlkOne(x)).trim()).join('; ')}`);
  save();
  refresh();
  toast((cnt > 1 ? 'Заблокировано мест: ' + cnt : 'Место заблокировано') + ' в ' + kd(key));
}
// таб. № в окне блокировки — подставить из справочника / жильцов
function blkEmp() {
  const e = $('#bl-e').value.trim(), x = staffByEmp(e) || DB.people.find((p) => normEmp(p.emp) === normEmp(e));
  if (!x) return toast('По таб. № никого не нашли — впишите имя вручную');
  $('#bl-n').value = x.name || ''; $('#bl-u').value = x.sur || ''; $('#bl-c').value = x.comp || '';
}
function blkOff(key, i) {
  key = decodeURIComponent(key);
  const r = DB.rooms[key];
  if (!r || !r.blk || !canEdit()) return;
  const L = uiBlkL(r), x = L[i];
  if (!x) return refresh();
  const rest = L.filter((y) => y !== x);
  if (rest.length) r.blk = rest; else delete r.blk;
  log('Блокировка снята', `${kd(key)}: место ${uiBlkOne(x)}`.trim());
  save();
  refresh();
  toast('Блокировка в ' + kd(key) + ' снята');
}
// «Заселить» у блокировки для сотрудника: открыть форму заселения с его данными
function blkIn(key, i) {
  key = decodeURIComponent(key);
  const x = uiBlkL(DB.rooms[key])[i];
  if (!x || !x.p) return;
  S.open = key;
  const lv = uiLives(DB, x.p);
  if (lv) return askMove(lv, key);
  fillIn(qa(x.p.name || ''), qa(x.p.sur || ''), '', qa(x.p.emp || ''), qa(x.p.comp || ''));
}
// список всех заблокированных мест городка (с дашборда)
function blkList() {
  const L = Object.values(DB.rooms).filter((r) => uiBlk(r)).sort((a, b) => a.b.localeCompare(b.b, 0, { numeric: true }) || a.n - b.n)
    .flatMap((r) => uiBlkL(r).map((x) => ({ r, x })));
  const rooms = new Set(L.map((y) => y.r.key)).size;
  $('#md').innerHTML = `<div class="mh"><div><h2>${ico('lock')} Заблокированные места</h2><div class="mu">Комнат: ${rooms} · мест: ${L.length}</div></div>
    <button class="b g ic x" onclick="closeM()" title="Закрыть (Esc)">${ico('x')}</button></div>
    ${L.length ? tw(['Комната', 'Для кого', 'До', 'Причина', 'Кто заблокировал'], L.map(({ r, x }) => `<tr class="k" onclick="openRoom('${r.key}','res')"><td style="white-space:nowrap"><b>${kd(r.key)}</b>${r.dept ? `<div class="sub">${esc(r.dept)}</div>` : ''}</td>
      <td>${x.p ? esc(uiBlkPN(x.p)) : '<span class="mu">—</span>'}</td><td>${x.to ? fd(x.to) : '<span class="mu">пока не снимут</span>'}</td><td>${esc(x.r) || '<span class="mu">—</span>'}</td>
      <td class="mu">${esc([x.u, x.at ? fd(x.at.slice(0, 10)) : ''].filter(Boolean).join(' · '))}</td></tr>`).join('')) : '<div class="empty" style="padding:30px">Заблокированных мест нет</div>'}`;
  $('#ov').classList.add('on');
}
// заселён тот, для кого держали место — блокировка снимается
function blkUsed(key, p) {
  const x = uiBlkUse(DB, key, p);
  if (x) log('Блокировка снята', `${kd(key)}: заселён ${nm(p)}, для кого держали место`);
}
const blkNo = (key) => `В ${kd(key)} нельзя заселить: ${uiBlkText(DB.rooms[key]).toLowerCase()}. Сначала снимите блокировку в карточке комнаты`;
function roomTabRes(r, key, res) {
  const bar = roomBlkBar(r, key, res);
  if (!res.length)
    return bar + `<div class="empty" style="padding:30px">${ico('bus')}<div style="margin-bottom:14px">Комната свободна</div>
      ${uiBlkFull(DB, key) && !uiBlkL(r).some((x) => x.p) ? '' : `<button class="b p" onclick="setMT('in')">${ico('plus', 'sm')}Заселить</button>`}</div>`;
  return bar + res
    .map((p) => {
      const rt = rOf(p);
      return `<div class="res">
      <div class="hd"><b>${esc(nm(p))}</b>${p.third ? '<span class="c y" title="Заселён третьим (временно) — отметка снимется, когда кто-то выедет">3-й</span>' : ''}${otTag(p)}${dupIcon(p)}${p.shift ? `<span class="c a">Вахта ${p.shift}</span>` : ''}${stayTags(p)}${chip(p)}
        ${p.iso ? `<button class="b s p" style="margin-left:auto" onclick="isoBack(${p.id})" title="Снять метку «на изоляции» — человек снова живёт в комнате">Вернулся с изоляции</button>` : ''}
        <button class="b g s ic" style="${p.iso ? '' : 'margin-left:auto'}" onclick="editPerson(${p.id})" title="Редактировать">${ico('edit', 'sm')}</button></div>
      <div class="meta"><span>Таб. № <b>${esc(p.emp) || '—'}</b></span><span>Компания <b>${esc(p.comp) || '—'}</b></span><span>Департамент <b>${esc(p.dept) || '—'}</b></span><span>Заезд <b>${fd(p.in)}</b></span></div>
      <div class="row" style="margin:0 0 12px">${stars(rt?.s, rk(p))}${rt?.s ? `<span class="rt-n">${rt.s}/5</span>` : '<span class="mu">нет оценки</span>'}
        ${rt?.note ? `<span class="rt-note" title="${esc(rt.note)}">${esc(rt.note)}</span>` : ''}
        <button class="b g s" onclick="rateNote('${qa(rk(p))}')">${rt ? 'Комментарий' : 'Оценить с комментарием'}</button></div>
      <div class="ctl"><span class="mu">Выезд</span><input type="date" value="${p.out}" onchange="setOut(${p.id},this.value)">
        <span class="mu" style="margin-left:6px">Продлить</span>${[1, 3, 7, 15].map((n) => `<button class="b s" onclick="ext(${p.id},${n})">+${n} дн.</button>`).join('')}
        <button class="b s d" style="margin-left:auto" onclick="checkout(${p.id})">Выселить</button></div></div>`;
    })
    .join('');
}
// ───────── ОЖИДАЕМЫЕ ЗАЕЗДЫ ПО РОТАЦИИ ─────────
// Кто выехал с известной ротацией (профиль сотрудника или архив выселенных): ожидаемый заезд = день выезда + дни отдыха.
// Кто сейчас живёт в городке — не ожидается.
const rotKey = (x) => { const e = normEmp(x.emp); return e ? 'e' + e : 'n' + nm(x).split(/\s+/).filter(Boolean).map(uiNrm).sort().join(' '); };
function rotPlan() {
  const live = new Set(), out = new Map();
  DB.people.forEach((p) => { live.add(rotKey(p)); live.add('n' + nm(p).split(/\s+/).filter(Boolean).map(uiNrm).sort().join(' ')); });
  const add = (x, left, rot) => {
    const d = uiRotNext(rot, left), k = rotKey(x);
    if (!d || live.has(k) || live.has('n' + nm(x).split(/\s+/).filter(Boolean).map(uiNrm).sort().join(' '))) return;
    const o = out.get(k);
    if (!o || left > o.left) out.set(k, { name: x.name || '', sur: x.sur || '', emp: x.emp || '', comp: x.comp || '', dept: x.dept || '', rot, left, d, n: diff(d) });
  };
  (DB.left || []).forEach((p) => p.gone && add(p, uiLocDay(new Date(p.gone)), p.rot || profGet(DB, p)?.rot));
  Object.values(DB.prof || {}).forEach((p) => p.left && add(p, p.left, p.rot));
  return [...out.values()].sort((a, b) => a.d.localeCompare(b.d) || nm(a).localeCompare(nm(b), 'ru'));
}
const rotWhen = (n) => (n === 0 ? 'сегодня' : n > 0 ? `через ${n} дн.` : `ожидался ${-n} дн. назад`);
const rotChip = (r) => (r ? `<span class="c ${r.n < 0 ? 'r' : r.n <= 2 ? 'y' : 'a'}" title="Ротация ${esc(r.rot)}, выехал ${fd(r.left)}">заезд ${fd(r.d)} · ${rotWhen(r.n)}</span>` : '');
// ───────── ПОИСК ПО ФИО (подрядчики без табельного №) ─────────
// Все, кого система знает: проживающие, недавно выехавшие (архив 10 дней), справочник, брони, рейтинг.
// источники для поиска по ФИО — собираются один раз и хранятся, пока не изменились данные (DBV), список активных,
// жильцы других городков или день; при 15+ тыс. сотрудников сборка на каждое нажатие клавиши «вешала» сайт
let NS_C = null;
const NS_PREP = new Map();                                 // разобранный текст для поиска — между пересборками
const nsPrep = (t) => { let w = NS_PREP.get(t); if (!w) NS_PREP.set(t, (w = uiPrep(t))); return w; };
// Пересборка — только когда изменились источники. Свои изменения идут через save() (NS_LV). Изменения с других
// компьютеров (onSbData) приходят новыми объектами записей — их видно по составу массивов, а комментарии, сообщения,
// Enclosement, история и т. п. поиск больше не пересобирают (раньше каждое такое событие стоило секунды на слабом ПК)
let NS_LV = 0;
const NS_SRC = ['people', 'left', 'assign', 'book', 'staff', 'prof'];
const nsSig = () => ({ A: NS_SRC.map((k) => DB[k]), E: NS_SRC.map((k) => (Array.isArray(DB[k]) ? DB[k].slice() : null)), R: DB.rating, RV: Object.values(DB.rating || {}) });
function nsSame(g) {
  if (!g || g.R !== DB.rating) return false;
  for (let i = 0; i < NS_SRC.length; i++) {
    const a = DB[NS_SRC[i]], e = g.E[i];
    if (a !== g.A[i] && !(Array.isArray(a) && e && a.length === e.length && a.every((x, j) => x === e[j]))) return false;
    if (a === g.A[i] && e && (a.length !== e.length || !a.every((x, j) => x === e[j]))) return false;
  }
  const RV = Object.values(DB.rating || {});
  return RV.length === g.RV.length && RV.every((x, j) => x === g.RV[j]);
}
const NS_NK = new Map();                                   // ФИО → ключ (слова-скелеты по алфавиту) — между пересборками
const nsNk = (t) => { let k = NS_NK.get(t); if (k === undefined) { if (NS_NK.size > 200000) NS_NK.clear(); NS_NK.set(t, (k = 'n' + t.split(/\s+/).filter(Boolean).map(uiNrm).sort().join(' '))); } return k; };
// собрать заранее, пока человек не печатает: после загрузки и после изменений (в т. ч. от других пользователей),
// чтобы первая буква в поиске не ждала пересборки
let NS_WARM = 0;
function nsWarm() {
  clearTimeout(NS_WARM);
  NS_WARM = setTimeout(() => (window.requestIdleCallback || setTimeout)(() => { try { nameSources(); } catch (e) {} }, { timeout: 3000 }), 600);
}
function nameSources() {
  const c = NS_C;
  if (c && c.lv === NS_LV && c.act === ACT.L && c.xc === XC.L && c.d === today() && nsSame(c.sig)) return c.out;
  const out = nameSources0();
  if (NS_PREP.size > 150000) NS_PREP.clear();
  out.forEach((x) => { if (!x.pre) x.pre = nsPrep(nm(x) + ' ' + (x.f || '') + ' ' + x.emp + ' ' + x.comp); });
  NS_C = { lv: NS_LV, act: ACT.L, xc: XC.L, d: today(), sig: nsSig(), out };
  return out;
}
const NS_ST = {};
function nsStatic(src, arr, mk) {
  const c = NS_ST[src];
  if (c && c.a === arr && c.n === arr.length) return c.L;
  const L = [];
  arr.forEach((y) => {
    const [x, more] = mk(y);
    if (!x || !(x.name || x.sur)) return;
    const e = normEmp(x.emp), n = nsNk(nm(x));
    L.push({ src, name: x.name || '', sur: x.sur || '', emp: x.emp || '', comp: x.comp || '', dept: x.dept || '', shift: x.shift || '', rot: x.rot, wk: x.wk, ...more, _nk: n, _e: e, _n0: n, _e0: e, _id: (e ? 'e' + e : n) + '|' });
  });
  NS_ST[src] = { a: arr, n: arr.length, L };
  return L;
}
function nameSources0() {
  const out = [], seen = new Set(), live = new Set();
  // ключ ФИО считается один раз на запись (x._nk); при 30 тыс. записей это главная часть времени
  const nk = (x) => x._nk || (x._nk = 'n' + nm(x).split(/\s+/).filter(Boolean).map(uiNrm).sort().join(' '));
  const add = (src, x, more) => {
    if (!x || !(x.name || x.sur)) return;
    const e = normEmp(x.emp), n = nsNk(nm(x));
    // кто сейчас живёт — не показываем ещё раз как «выехал», «рейтинг», «справочник» или «бронь»
    if (src !== 'live' && ((e && live.has('e' + e)) || live.has(n))) return;
    const id = (e ? 'e' + e : n) + '|' + (src === 'live' || src === 'xc' ? src + x.id : '');
    if (seen.has(id)) return;
    seen.add(id);
    if (src === 'live') { if (e) live.add('e' + e); live.add(n); }
    out.push({ src, name: x.name || '', sur: x.sur || '', emp: x.emp || '', comp: x.comp || '', dept: x.dept || '', shift: x.shift || '', rot: x.rot, wk: x.wk, ...more, _nk: n, _e: e });
  };
  // справочник и список активных (десятки тысяч, меняются редко): записи собраны заранее и переиспользуются
  const addS = (L) => L.forEach((x) => {
    if ((x._e0 && live.has('e' + x._e0)) || live.has(x._n0) || seen.has(x._id)) return;
    seen.add(x._id); out.push(x);
  });
  DB.people.forEach((p) => add('live', p, { p, key: p.key }));
  (DB.left || []).slice().reverse().forEach((p) => add('left', p, { gone: p.gone, key: p.key }));
  addS(nsStatic('staff', DB.staff || [], (s) => [{ name: s.n, sur: s.s, emp: s.e, comp: s.c }, { f: s.f, sk: s.k, sw: s.w, sx: s.x }]));
  // закрепления ADR: правильные имя, фамилия и компания (раньше в поиске их не было — находилась запись из рейтинга
  // или старой брони, где ФИО целиком в «Имени» и нет компании)
  (DB.assign || []).forEach((a) => { if (!isCompanySlot(a)) add('asg', { ...a, comp: asgComp(a) }, { key: a.key }); });
  if (ACT.L.length) addS(nsStatic('act', actIx().O, (x) => [x.p, { f: x.f, ad: x.dept }]));
  bk().forEach((b) => add('book', b, { key: b.key, from: b.from }));
  Object.values(rts()).forEach((r) => add('rate', r));
  rotPlan().forEach((r) => add('rot', r, { left: r.left }));
  // жильцы других городков (кэш из облака) — чтобы переселить к себе
  (XC.L || []).forEach((p) => add('xc', p, { xt: p.xt, key: p.key }));
  const R = new Map(rotPlan().map((r) => [rotKey(r), r]));
  out.forEach((x) => { if (x.src !== 'live' && x.src !== 'xc' && (R.size || x.rp)) x.rp = R.get(x._e ? 'e' + x._e : x._nk || rotKey(x)); });
  return nfFix(out, nk);
}
// неполные записи (фамилии нет — ФИО целиком в «Имени», нет компании или таб. №) дополняются из записи того же человека,
// где всё есть (проживающий, закрепление ADR, справочник, список активных); повторы одного человека — убираются
function nfFix(out, nk) {
  const full = (x) => !!(x.name && x.sur);
  const ne = (x) => (x._eS === x.emp ? x._eN : ((x._eS = x.emp), (x._eN = normEmp(x.emp))));   // таб. № без пробелов — один раз на запись
  const G = new Map();
  out.forEach((x) => { if (!full(x)) return; const e = ne(x), k = nk(x); if (e && !G.has('e' + e)) G.set('e' + e, x); if (!G.has(k)) G.set(k, x); });
  out.forEach((x) => {
    if (x.src === 'live' || x.src === 'xc') return;
    const e = ne(x), g = (e && G.get('e' + e)) || G.get(nk(x));
    if (!g || g === x) return;
    if (!full(x)) { x.name = g.name; x.sur = g.sur; delete x._nk; delete x.pre; }
    if ((!x.comp && g.comp) || (!x.emp && g.emp)) delete x.pre;                  // текст для поиска изменился
    x.comp = x.comp || g.comp; x.emp = x.emp || g.emp; x.dept = x.dept || g.dept; x.shift = x.shift || g.shift;
  });
  const seen = new Set(), withE = new Set(out.filter((x) => ne(x)).map(nk));
  return out.filter((x) => {
    if (x.src === 'live' || x.src === 'xc') return true;
    const e = ne(x), k = e ? 'e' + e : nk(x);
    if (seen.has(k) || (!e && withE.has(nk(x)))) return false;                // тот же человек уже есть (с таб. №)
    seen.add(k); return true;
  });
}
function nameSearch(q) {
  const L = [];
  for (const x of nameSources()) { const sc = uiFind(q, x.pre); if (sc) L.push({ ...x, sc }); }
  return L.sort((a, b) => b.sc - a.sc || (a.src === 'live' ? -1 : 0));
}
function nfWhere(x) {
  return nfWhere0(x) + (x.rp ? ' ' + rotChip(x.rp) : '');
}
function nfWhere0(x) {
  if (x.src === 'live') return `<span class="c g">живёт ${kd(x.key)}</span>`;
  if (x.src === 'xc') return `<span class="c a">живёт в ${esc(x.xt)} · ${esc(uiXRoom(x.key))}</span>`;
  if (x.src === 'rot') return `<span class="c">выехал ${fd(x.left)}</span>`;
  if (x.src === 'left') return `<span class="c">выехал ${fdt(x.gone)}${x.key ? ' из ' + kd(x.key) : ''}</span>`;
  if (x.src === 'book') return `<span class="c y">бронь ${kd(x.key)} с ${fd(x.from)}</span>`;
  if (x.src === 'asg') return `<span class="c a">закреплён ${kd(x.key)}</span>`;
  if (x.src === 'act') return `<span class="c">список активных${x.ad ? ' · ' + esc(x.ad) : ''}</span>`;
  if (x.src === 'staff') return `<span class="c a">справочник${x.sk ? ' · закреплён ' + kd(x.sk) : x.sw && x.sw !== CAMP.id ? ' · ' + esc(campT(x.sw)) : ''}${x.sx ? ' · ' + esc(x.sx) : ''}</span>`;
  return '<span class="c">был в лагере (рейтинг)</span>';
}
// поля формы для подстановки найденного: таб. №, имя, фамилия, компания, департамент, вахта (null — такого поля нет)
// in — заселение, bk — бронь, as — закрепление в окне комнаты, pa — закрепление на странице «Закрепления»
const NF = { bl: ['#bl-e', '#bl-n', '#bl-u', '#bl-c', null, null], in: ['#fe', '#fn', '#fu', '#fc', '#fd', '#fs'], bk: ['#be', '#bn', '#bu', '#bc', '#bd', '#bs'], as: ['#ae', '#an', '#au', null, null, '#as'], pa: ['#pe', '#pn', '#pu', null, null, '#ps'] };
const nameFinder = (f) => `<div class="nf"><div class="nf-in">${ico('search', 'sm')}<input id="nf-${f}" placeholder="Поиск по ФИО — для подрядчиков без таб. № (можно по-русски или латиницей)" oninput="clearTimeout(window.nft);window.nft=setTimeout(()=>nameFind('${f}'),200)" autocomplete="off"></div><div id="nf-${f}-r" class="nf-r"></div></div>`;
function nameFind(f) {
  const q = $('#nf-' + f).value.trim(), box = $('#nf-' + f + '-r');
  if (q.length < 2) { box.innerHTML = ''; return; }
  if (!(XC.L && Date.now() - XC.at < 120000) && window.sbCamp && sbCamp.ok() && !XC.busy)
    uiXPeople().then(() => { const i = $('#nf-' + f); if (i && i.value.trim() === q) nameFind(f); });
  const L = (S.nf = nameSearch(q).slice(0, 8));
  box.innerHTML = L.map((x, i) => `<button class="nf-i" onclick="namePick('${f}',${i})"><span><b>${esc(nm(x))}</b>${x.f ? ` <span class="mu">${esc(x.f)}</span>` : ''}<br><span class="mu">${[x.emp && 'таб. ' + esc(x.emp), esc(x.comp)].filter(Boolean).join(' · ') || 'компания не указана'}</span></span>${nfWhere(x)}${rOf(x)?.s ? stars(rOf(x).s) : ''}</button>`).join('')
    || '<div class="mu" style="padding:8px 2px">Никого не найдено — заполните данные вручную</div>';
}
function namePick(f, i) {
  const x = (S.nf || [])[i];
  if (!x) return;
  if (f === 'in' && x.src === 'live' && S.open) {                 // уже живёт — переселить, а не заселить второй раз
    if (x.key === S.open) return toast(nm(x) + ' уже живёт в этой комнате');
    return askMove(x.p, S.open);
  }
  const [e, n, u, c, d, s] = NF[f].map((id) => id && $(id));
  if (e && x.emp) e.value = x.emp;
  n.value = x.name; u.value = x.sur;
  if (x.comp && c) c.value = x.comp;
  if (x.dept && d) d.value = x.dept;
  if (x.shift && s) s.value = x.shift;
  if (f === 'in') { $('#in-rt-box').innerHTML = rtField('in-rt', rOf(x)); inStay(x); }
  $('#nf-' + f + '-r').innerHTML = '';
  $('#nf-' + f).value = '';
  if (f === 'bl') return toast('Выбран: ' + nm(x) + (x.src === 'live' ? ' · сейчас живёт в ' + kd(x.key) : ''));
  const rt = rOf(x);
  if (f === 'pa' && x.src === 'live' && DB.rooms[x.key]) { $('#pb').value = x.key.split('|')[0]; $('#pr').value = DB.rooms[x.key].n ?? x.key.split('|')[1]; }   // живёт — его комната по умолчанию
  if (f === 'as' || f === 'pa') {                                  // закрепление: уже закреплён — предупредить, чтобы не было дубля
    const e0 = normEmp(x.emp), k0 = nmK(nm(x)), A = DB.assign.filter((a) => !isCompanySlot(a) && ((e0 && normEmp(a.emp) === e0) || nmK(nm(a)) === k0));
    return toast(A.length ? `${nm(x)} уже закреплён: ${A.map((a) => kd(a.key) + ' · ' + a.shift).join(', ')}` : 'Данные подставлены: ' + nm(x));
  }
  if (x.src === 'xc') return toast(`${nm(x)} живёт в ${x.xt}, комн. ${uiXRoom(x.key)} — после заселения предложим отправить туда сообщение о переселении`);
  toast('Данные подставлены: ' + nm(x) + (rt && rt.s <= 2 ? ` · ⚠ рейтинг ${rt.s}/5` : ''));
}
function roomTabIn(r, key, res) {
  if (res.length >= 3) return '<div class="empty" style="padding:30px">В комнате уже трое — сначала выселите или переселите жильца.</div>';
  const hold = uiBlkFull(DB, key) ? uiBlkL(r).filter((x) => x.p) : [];
  if (uiBlkFull(DB, key) && !hold.length) return `<div class="empty" style="padding:30px">${ico('lock')}<div>${esc(uiBlkText(r))}.</div><div class="mu">Заселить нельзя — сначала снимите блокировку во вкладке «Жильцы».</div></div>`;
  const holdBox = hold.length ? `<div class="card warn" style="margin:0 0 12px;padding:10px 14px">${ico('lock', 'sm')} Место держится для ${hold.map((x) => `<b>${esc(uiBlkPN(x.p))}</b>`).join(', ')} — заселить можно только его.</div>` : '';
  const third = res.length >= 2;                     // комната полная — можно заселить третьим (временно, например при переселении)
  if (window.sbCamp && sbCamp.ok() && !XC.busy) uiXPeople().catch(() => {});        // жильцы других городков — для поиска
  return `${holdBox}${third ? `<div class="card warn" style="margin:0 0 12px;padding:10px 14px"><b>Комната заполнена (2 из 2).</b> Можно заселить или переселить сюда <b>третьим</b> — временно; когда кто-то выедет, отметка «3-й» снимется сама.</div>` : ''}${bookWarn(key)}<div class="hint-q" style="margin:0 0 12px">${uiTip('Введите табельный номер и нажмите Enter — данные подставятся автоматически. Нет таб. № (подрядчик) — найдите по ФИО.', 'Как заселить')}</div>
  ${nameFinder('in')}
  <div class="grid3">
    ${fld('Табельный номер', `<input id="fe" placeholder="Например, 12345" onkeydown="lookupEmp(event)">`)}
    ${fld('Имя', '<input id="fn">')}
    ${fld('Фамилия', '<input id="fu">')}
    ${fld('Компания', '<input id="fc">')}
    ${fld('Департамент', `<input id="fd" list="dl" value="${esc(r.dept)}">`)}
    ${fld('Вахта', `<select id="fs">${opts(['A', 'B'], '', 'Не указана')}</select>`)}
  </div>
  ${fld('Комментарий', '<input id="fk" placeholder="Например: не взял ключи" maxlength="200">')}
  <div id="in-st-box">${stayField('in-st', null, DB, { id: 'fo', from: today() })}</div>
  <div id="in-rt-box">${rtField('in-rt')}</div>
  <div class="row end" style="margin-top:14px">${fld('Дата выезда', `<input id="fo" type="date" value="${addDays(today(), 15)}">`, 'sm')}
    ${[15, 16].map((n) => `<button class="b" onclick="$('#fo').value=addDays(today(),${n})">+${n} дн.</button>`).join('')}
    <button class="b ${third ? 'd' : 'p'}" style="margin-left:auto" onclick="doIn('${key}')">${ico('check', 'sm')}${third ? 'Заселить третьим' : 'Заселить'}</button></div>`;
}
function roomTabBook(r, key, res) {
  const bs = bk().filter((b) => b.key == key).sort((a, c) => a.from.localeCompare(c.from));
  return (
    (bs.length
      ? `<div class="lst">${bs.map((b) => `<div class="it">${shB(b.shift)}<b>${esc(nm(b))}</b><span class="mu">${fd(b.from)} → ${fd(b.to)}${b.by ? ' · бронь: ' + esc(userName(b.by)) : ''}</span>${fromChip(b)}
          <span style="margin-left:auto"></span>${res.length < 2 ? `<button class="b s p" onclick="checkInBook(${b.id})">Заселить</button>` : ''}<button class="b s d ic" title="Удалить бронь" onclick="delBook(${b.id})">${ico('x', 'sm')}</button></div>`).join('')}</div>`
      : '<div class="mu" style="margin-bottom:14px">Броней нет</div>') +
    `<div class="sec-t" style="margin:18px 0 12px">Новая бронь</div>
    <div class="bar bk-who" style="margin:0 0 10px"><button class="pill ${S.bkCo ? '' : 'on'}" onclick="S.bkCo=false;openRoom('${key}','book')">На человека</button><button class="pill ${S.bkCo ? 'on' : ''}" onclick="S.bkCo=true;openRoom('${key}','book')">На компанию</button></div>
    ${S.bkCo ? `<div class="mu" style="margin-bottom:8px">Места в комнате держатся за компанией. ФИО и таб. № сотрудника спросим при заселении по брони.</div>` : nameFinder('bk')}
    <div class="grid3">
      ${S.bkCo ? fld('Мест', `<select id="bq">${[1, 2].map((n) => `<option value="${n}" ${n === Math.max(1, Math.min(2, 2 - res.length)) ? 'selected' : ''}>${n}</option>`).join('')}</select>`) : `${fld('Табельный номер', `<input id="be" placeholder="Enter — найти" onkeydown="if(event.key==='Enter')fillBook()" onchange="if(!$('#bn').value.trim())fillBook()">`)}
      ${fld('Имя', '<input id="bn">')}
      ${fld('Фамилия', '<input id="bu">')}`}
      ${fld('Компания', `<input id="bc" list="co-l" autocomplete="off">${coDatalist()}`)}
      ${fld('Департамент', `<input id="bd" list="dl" value="${esc(r.dept)}">`)}
      ${fld('Вахта', `<select id="bs">${opts(['A', 'B'], '', 'Не указана')}</select>`)}
      ${fld('С', `<input id="bf" type="date" value="${today()}">`)}
      ${fld('По', `<input id="bt" type="date" value="${addDays(today(), 15)}">`)}
    </div>
    <div class="mf"><button class="b p" onclick="addBook('${key}')">${ico('cal', 'sm')}Забронировать</button></div>`
  );
}
function roomTabAssign(r, key, res, as) {
  const live = asgLiveIx();
  return (
    (as.length
      ? `<div class="lst">${as.map((a) => {
          // где человек живёт на самом деле (по таб. № или ФИО): здесь, в другой комнате или нигде
          const lp = live(a), here = (lp && lp.key === key) || res.some((p) => nm(p).toLowerCase() == nm(a).toLowerCase());
          const away = !here && lp && lp.key !== key ? lp : null;
          const emp = asgEmp(a), co = asgComp(a);
          return `<div class="it">${shB(a.shift)}<b>${esc(nm(a))}</b>${asgMark(a)}${emp ? `<span class="mu">таб. № ${esc(emp)}</span>` : ''}${co ? `<span class="mu">${esc(co)}</span>` : ''}<span style="margin-left:auto"></span>${
            here ? '<span class="c g">живёт здесь</span>'
            : away ? `<span class="c y asg-away" title="Закреплён здесь, но по факту живёт в другой комнате">живёт в <a href="#" onclick="event.preventDefault();openRoom('${away.key}')">${kd(away.key)}</a></span>${canEdit() && res.length < 3 ? `<button class="b s p" title="Переселить в закреплённую комнату" onclick="asgRelo(${a.id})">Переселить сюда</button>` : ''}`
            : res.length < 2 ? `<button class="b s p" onclick="fillIn('${qa(a.name)}','${qa(a.sur)}','${a.shift}','${qa(emp)}','${qa(co)}')">Заселить</button>` : ''
          }<button class="b s d ic" title="Снять закрепление" onclick="delA(${a.id})">${ico('x', 'sm')}</button></div>`;
        }).join('')}</div>`
      : '<div class="mu" style="margin-bottom:14px">Нет закреплений за людьми</div>') +
    `<div class="sec-t" style="margin:18px 0 12px">Закрепить человека за комнатой</div>
    ${nameFinder('as')}
    <div class="row end" style="margin:0">
      ${fld('Таб. №', `<input id="ae" placeholder="Enter — найти" onkeydown="if(event.key==='Enter')fillAsg('a')">`, 'sm')}
      ${fld('Имя', '<input id="an">')}${fld('Фамилия', '<input id="au">')}
      ${fld('Вахта', `<select id="as">${opts(['A', 'B'])}</select>`, 'sm')}
      <button class="b p" onclick="addA('${key}')">${ico('link', 'sm')}Закрепить</button></div>`
  );
}
function openRoom(key, tab) {
  const r = DB.rooms[key];
  if (!r) return toast('Комната не найдена. Возможно, данные обновились.');
  // новая комната → всегда начинаем с вкладки «Жильцы»; обновление той же комнаты → остаёмся на своей вкладке
  if (tab) S.mt = tab;
  else if (S.open !== key || !S.mt) S.mt = 'res';
  if (!canEdit() && (S.mt == 'in' || S.mt == 'book')) S.mt = 'res'; // просмотр: заселение и брони скрыты
  S.open = key;
  const res = DB.people.filter((p) => p.key == key),
    as = DB.assign.filter((a) => a.key == key),
    nb = bk().filter((b) => b.key == key).length;
  const cnt = { res: `${res.length}/2`, in: '', book: nb || '', assign: as.length || '', cm: cmOpen(key) || '', hist: (r.last || []).length || '' };
  const body =
    S.mt == 'cm' ? roomTabCm(r, key)
    : S.mt == 'in' ? roomTabIn(r, key, res)
    : S.mt == 'book' ? roomTabBook(r, key, res)
    : S.mt == 'assign' ? roomTabAssign(r, key, res, as)
    : S.mt == 'hist' ? roomLast(r)
    : roomTabRes(r, key, res);
  const nbl = res.length + uiBlk(r);
  const st = (nbl >= 2 ? '<span class="c r">занята</span>' : nbl ? '<span class="c y">1 место свободно</span>' : '<span class="c g">свободна</span>') + (uiBlk(r) ? ` · <span class="c n" title="${esc(uiBlkText(r))}">${ico('lock', 'sm')}${uiBlk(r) > 1 ? uiBlk(r) + ' места заблокированы' : 'место заблокировано'}</span>` : '');
  const h = `<div class="mh"><div><h2>Блок ${r.b} · комната ${r.n}</h2><div class="mu">${CAMP.floors === false ? '' : r.f + ' этаж · '}${st}${uiRoomSt(r) ? ` · ${uiRoomStTag(r)}${r.st.r ? ` <span class="mu">${esc(r.st.r)}</span>` : ''}` : ''}</div></div>
    <button class="b g ic x" onclick="closeM()" title="Закрыть (Esc)">${ico('x')}</button></div>
  <div class="row end" style="margin:0">${fld('Департамент комнаты', `<input id="rd" list="dl" value="${esc(r.dept)}" placeholder="Не закреплена">`)}
    ${fld('Состояние', `<select id="rst">${[['', 'Готова к заселению'], ...Object.entries(ROOM_ST).map(([k, v]) => [k, v.t])].map(([k, t]) => `<option value="${k}" ${(uiRoomSt(r)?.s || '') === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`, 'sm')}
    ${fld('Причина', `<input id="rsr" value="${esc(uiRoomSt(r)?.r || '')}" placeholder="Например: течёт кран" maxlength="200">`)}
    <button class="b" onclick="saveRoom('${key}')">Сохранить</button></div>
  <datalist id="dl">${depts().map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
  <div class="mtabs">${MTABS.filter(([t]) => canEdit() || (t != 'in' && t != 'book')).map(([t, n]) => `<button class="${S.mt == t ? 'on' : ''}" onclick="setMT('${t}')">${n}${cnt[t] !== '' ? ` <small>${cnt[t]}</small>` : ''}</button>`).join('')}</div>
  <div class="mbody">${body}</div>`;
  $('#md').innerHTML = h;
  $('#ov').classList.add('on');
}

// поиск человека по табельному: проживающие → брони → справочник / закрепления → рейтинг → список активных.
// Справочник важнее закрепления ADR: если в ADR под этим таб. № записан другой человек, берём того, кого видно на
// странице «Сотрудники» (иначе бронь подставляла чужое ФИО и казалось, что сотрудник «не находится»)
function findByEmp(emp) {
  const r = findByEmp0(emp);
  if (!r || (r.name && r.sur && r.comp)) return r;
  // неполная запись (старая бронь / рейтинг: ФИО целиком в «Имени», нет компании) — дополняем из закрепления, справочника, списка активных
  const e = normEmp(emp), m = (x) => normEmp(x.emp) === e, a = DB.assign.find(m);
  const g = [staffByEmp(e), a && { ...a, comp: asgComp(a) }, actByEmp(e)].find((x) => x && x.name && x.sur && nmK(nm(x)) === nmK(nm(r)));
  if (!g) return r;
  if (DB.people.includes(r)) return r;                                              // проживающий — как есть (по нему ищется переселение)
  const o = { ...r };
  if (!(o.name && o.sur)) { o.name = g.name; o.sur = g.sur; }
  if (!o.comp) o.comp = g.comp || '';
  return o;
}
function findByEmp0(emp) {
  const e = normEmp(emp);
  if (!e) return null;
  const m = (x) => normEmp(x.emp) === e;
  const lv = DB.people.find(m) || bk().find(m);
  if (lv) return lv;
  const s = staffByEmp(e) || actByEmp(e), a = DB.assign.find(m);
  if (a && (!s || nmK(nm(a)) === nmK(nm(s)))) return { ...a, comp: asgComp(a) || s?.comp || '' };   // в закреплении ADR нет компании — подставляем
  return s || Object.values(rts()).find(m) || staffRows().find((r) => normEmp(r.emp) === e) || null;
}
// поиск по ФИО (строка списка, форма брони без таб. №): как на странице «Сотрудники» — латиница / кириллица,
// любой порядок слов, отчество не мешает. Возвращает человека, только если он один такой
function findByName(text) {
  const T = new Set(String(text || '').split(/[\s,.;]+/).map(uiNrm).filter(Boolean));
  if (T.size < 2) return null;
  const has = (s, two) => { const W = String(s || '').split(/[\s-]+/).map(uiNrm).filter(Boolean); const L = two ? W.slice(0, 2) : W; return L.length >= 2 && L.every((w) => T.has(w)); };
  const F = new Map();
  staffRows().forEach((r) => {
    if (!has(r.name + ' ' + r.sur) && !has(r.s?.f, 1) && !has(r.act?.f, 1)) return;
    const k = normEmp(r.emp) || nmK(r.name + ' ' + r.sur);
    if (!F.has(k)) F.set(k, r);
  });
  if (F.size !== 1) return null;
  const r = [...F.values()][0];
  return (r.emp && findByEmp(r.emp)) || { name: r.name, sur: r.sur, emp: r.emp, comp: r.comp, dept: r.p?.dept || '', shift: r.a?.shift || r.p?.shift || '' };
}
async function lookupEmp(e) {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const emp = e.target.value.trim();
  if (!emp) return;
  let found = findByEmp(emp), xc = null;
  // нет в этом городке — ищем среди жильцов других городков (переселение)
  if (!found && window.sbCamp && sbCamp.ok()) {
    try { await uiXPeople(); } catch (er) {}
    xc = found = (XC.L || []).find((x) => normEmp(x.emp) === normEmp(emp)) || null;
    if (!$('#fn')) return;
  }
  // человек уже живёт в другой комнате — предлагаем переселить (а не заселить второй раз)
  if (found && DB.people.includes(found) && S.open) {
    if (found.key === S.open) return toast(nm(found) + ' уже живёт в этой комнате');
    return askMove(found, S.open);
  }
  if (!found) { $('#in-rt-box').innerHTML = rtField('in-rt'); $('#in-st-box').innerHTML = stayField('in-st', null, DB, { id: 'fo', from: today() }); return toast('Сотрудник не найден — заполните данные вручную'); }
  $('#fn').value = found.name || '';
  $('#fu').value = found.sur || '';
  if (found.comp) $('#fc').value = found.comp;
  if (found.dept) $('#fd').value = found.dept;
  if (found.shift) $('#fs').value = found.shift;
  // уже есть оценка — подставляем её (с предупреждением, если низкая), сотрудник может изменить
  $('#in-rt-box').innerHTML = rtField('in-rt', rOf(found));
  inStay(found);
  toast(xc ? `${nm(found)} живёт в ${xc.xt}, комн. ${uiXRoom(xc.key)} — после заселения предложим отправить туда сообщение о переселении` : 'Сотрудник найден: ' + nm(found));
}

function closeM() {
  S.open = null;
  S.mt = 'res';
  $('#ov').classList.remove('on');
}
function refresh() {
  save();
  go(S.page);
  if (S.open) openRoom(S.open);
}
function setDept(k) {
  DB.rooms[k].dept = $('#rd').value.trim();
  log('Закрепление', `${k} → ${DB.rooms[k].dept}`);
  refresh();
  toast('Департамент комнаты сохранён');
}
// статус комнаты: '' — готова; clean / repair / broken + причина. true — если изменился
function setRoomSt(key, st, why) {
  const r = DB.rooms[key];
  if (!r) return false;
  const old = uiRoomStText(r);
  if (st && ROOM_ST[st]) r.st = { s: st, r: String(why || '').trim().slice(0, 200), at: new Date().toISOString(), u: window.sbEmail || '' };
  else delete r.st;
  const now = uiRoomStText(r);
  if (old === now) return false;
  log('Состояние комнаты', `${kd(key)}: ${now || 'готова к заселению'}${old ? ` (было: ${old})` : ''}`);
  return true;
}
// «Сохранить» в карточке комнаты: департамент и состояние
function saveRoom(key) {
  const r = DB.rooms[key];
  if (!r) return;
  const d = $('#rd').value.trim(), dCh = d !== (r.dept || '');
  if (dCh) { r.dept = d; log('Закрепление', `${key} → ${d}`); }
  const sCh = setRoomSt(key, $('#rst').value, $('#rsr').value);
  refresh();
  toast(sCh && !uiRoomSt(r) ? 'Комната снова готова к заселению' : sCh ? 'Состояние комнаты сохранено' : dCh ? 'Департамент комнаты сохранён' : 'Изменений нет');
}
function setOut(id, v) {
  const p = DB.people.find((x) => x.id == id);
  log('Дата выезда', `${nm(p)} (${kd(p.key)}): ${fd(p.out)} → ${fd(v)}`);
  p.out = v;
  refresh();
}
function ext(id, n) {
  const p = DB.people.find((p) => p.id == id);
  p.out = addDays(p.out && diff(p.out) >= 0 ? p.out : today(), n);
  log('Овертайм', `${nm(p)} +${n}д до ${p.out}`);
  refresh();
  toast(
    bk().some((b) => b.key == p.key && bOver(b, today(), p.out))
      ? '⚠ Продление пересекается с бронью!'
      : 'Продлено до ' + fd(p.out)
  );
}
function checkout(id) {
  const p = DB.people.find((p) => p.id == id);
  if (!confirm('Выселить ' + nm(p) + '?')) return;
  uiGone(DB, p);                                   // в архив выселенных — для отчёта за прошедший день
  log('Выселение', `${nm(p)} из ${kd(p.key)}`);
  refresh();
}
// смена и ротация в форме заселения: прошлые значения человека уже выбраны, дата выезда — по ротации
function inStay(p) {
  $('#in-st-box').innerHTML = stayField('in-st', p, DB, { id: 'fo', from: today() });
  const rot = (p.rot || profGet(DB, p)?.rot);
  if (rot && $('#fo')) $('#fo').value = addDays(today(), uiRotDays(rot));
}
// закреплённый живёт в другой комнате → переселяем его запись сюда (без второго заселения)
function asgRelo(id) {
  const a = DB.assign.find((x) => x.id == id), p = a && asgLiveIx()(a);
  if (!p) return toast('Не нашли, где живёт этот человек');
  if (p.key === a.key) return toast(nm(p) + ' уже живёт в этой комнате');
  return askMove(p, a.key);
}
function fillIn(n, u, s, e, c) {
  S.mt = 'in';
  if (S.open) openRoom(S.open);
  $('#fn').value = decodeURIComponent(n);
  $('#fu').value = decodeURIComponent(u);
  $('#fs').value = s;
  $('#fe').value = decodeURIComponent(e || '');
  if (c) $('#fc').value = decodeURIComponent(c);
  inStay({ name: $('#fn').value, sur: $('#fu').value, emp: $('#fe').value });
  $('#fe').focus();
}
// ───────── ПЕРЕСЕЛЕНИЕ ─────────
// p — проживающий (сейчас в другой комнате), key — куда переселить. Все данные человека сохраняются.
async function askMove(p, key) {
  const R = DB.people.filter((x) => x.key == key), n = R.length;
  if (n >= 3) { toast('В комнате ' + kd(key) + ' уже трое — переселить нельзя'); return false; }
  if (uiBlkFull(DB, key, p)) { toast(blkNo(key)); return false; }
  const third = n >= 2;                              // комната полная — переселяем третьим (временно)
  const t = p.out && p.out > today() ? p.out : today(), L = freeAt(key, today(), t) < 1 ? bookIn(key, today(), t) : [], ns = uiRoomSt(DB.rooms[key]);
  const ok = await uiDialog({
    title: third ? 'Переселить третьим?' : 'Переселить сотрудника?',
    body: `<p><b>${esc(nm(p))}</b>${p.emp ? ' · таб. № ' + esc(p.emp) : ''} сейчас живёт в комнате <b>${kd(p.key)}</b>${p.out ? ', выезд ' + fdy(p.out) : ''}.</p>
      <p>Переселить в комнату <b>${kd(key)}</b>?</p>${third ? `<p class="c y" style="white-space:normal">Комната заполнена: ${R.map((x) => esc(nm(x))).join(', ')}. Будет третьим — временно; когда кто-то выедет, отметка «3-й» снимется сама.</p>` : ''}${ns ? `<p class="c r" style="white-space:normal">Комната ${kd(key)} отмечена: ${esc(uiRoomStText(DB.rooms[key]))}</p>` : ''}${L.length ? uiBookBox(DB, L, true, 'На эти даты в ' + kd(key) + ' есть бронь') : ''}`,
    ok: L.length || ns ? 'Всё равно переселить' : third ? 'Переселить третьим' : 'Переселить', cancel: 'Отмена', danger: !!L.length || !!ns || third,
  });
  if (!ok) return false;
  const n2 = DB.people.filter((x) => x.key == key).length;
  if (n2 >= 3 || (n2 >= 2 && !third)) { toast('В комнате ' + kd(key) + ' уже нет мест'); return false; }
  const from = p.key;
  uiRoomLeft(DB, p, from, 'mv', key);
  p.key = key;
  blkUsed(key, p);
  p.mvFrom = from; p.mvAt = new Date().toISOString();   // для отчёта за день: до 15:00 он ещё в прежней комнате
  if (n2 >= 2) p.third = true; else delete p.third;
  uiThirdFix(DB, from);                                  // в прежней комнате освободилось место
  if (p.mv === key) delete p.mv;                                   // плановый переезд выполнен
  log('Переселение', `${nm(p)}: ${kd(from)} → ${kd(key)}${p.third ? ' (третьим)' : ''}`);
  S.mt = 'res';
  refresh();
  toast(`${nm(p)} переселён: ${kd(from)} → ${kd(key)}${p.third ? ' (третьим)' : ''}`);
  return true;
}
async function doIn(key) {
  const p = {
    id: newId(),
    key,
    name: $('#fn').value.trim(),
    sur: $('#fu').value.trim(),
    emp: $('#fe').value.trim(),
    comp: $('#fc').value.trim(),
    dept: $('#fd').value.trim(),
    shift: $('#fs').value,
    in: today(),
    out: $('#fo').value,
  };
  const cmt = ($('#fk')?.value || '').trim();                 // комментарий при заселении («не взял ключи»)
  if (cmt) p.cmt = cmt;
  if (!p.name && !p.sur) return toast('Укажите имя');
  // человек уже проживает (по таб. №, а без номера — по ФИО) — второй раз не заселяем, предлагаем переселить
  const lives = uiLives(DB, p);
  if (lives) {
    if (lives.key === key) return toast(nm(lives) + ' уже живёт в этой комнате');
    const mv = await askMove(lives, key);
    if (!mv) toast(`Не заселён: ${nm(lives)} уже проживает в комнате ${kd(lives.key)}${p.emp && lives.emp ? '' : '. Если это другой человек с тем же ФИО — укажите таб. №'}`);
    return mv;
  }
  const n0 = DB.people.filter((x) => x.key == key).length;
  if (n0 >= 3) return toast('В комнате уже трое — сначала выселите жильца');
  if (uiBlkFull(DB, key, p)) return toast(blkNo(key));
  if (n0 >= 2 && !(await uiDialog({ title: 'Заселить третьим?', ok: 'Заселить третьим', danger: true,
    body: `<p>В комнате <b>${kd(key)}</b> уже живут: ${DB.people.filter((x) => x.key == key).map((x) => '<b>' + esc(nm(x)) + '</b>').join(', ')}.</p><p><b>${esc(nm(p))}</b> будет заселён третьим (временно). Когда кто-то выедет, отметка «3-й» снимется сама.</p>` }))) return;
  if (!(await uiRoomStOk(DB, key, nm(p)))) return;
  // конфликт с бронью: брони могли появиться с другого компьютера, пока форма была открыта
  // третьим: мест и так нет — предупреждаем, только если на эти даты есть бронь
  if (n0 >= 2 ? bookIn(key, p.in, p.out || p.in).length : freeAt(key, p.in, p.out || p.in) + (uiBlkMine(DB.rooms[key], p) ? 1 : 0) < 1) {
    const L = bookIn(key, p.in, p.out || p.in);
    const go = await uiDialog({
      title: 'Комната ' + key.replace('|', '-') + ' забронирована',
      body: `<p>Вы заселяете <b>${esc(nm(p))}</b> с ${fdy(p.in)} по ${fdy(p.out)}, но свободных мест на эти даты нет из-за брони:</p>${uiBookBox(DB, L, true)}`,
      ok: 'Всё равно заселить', cancel: 'Отмена', danger: true,
    });
    if (!go) return;
    if (DB.people.filter((x) => x.key == key).length >= (n0 >= 2 ? 3 : 2)) return toast('Мест нет — сначала выселите жильца');
    log('Заселение поверх брони', `${nm(p)} → ${key}; бронь: ${L.map(nm).join(', ')}`);
  }
  staySet(DB, p, stayRead('in-st'));
  p.at = new Date().toISOString();                 // время заселения: после 15:00 — в отчёт следующего дня
  if (DB.people.filter((x) => x.key == key).length >= 2) p.third = true;
  DB.people.push(p);
  blkUsed(key, p);
  log('Заселение', `${nm(p)} → ${key}${p.third ? ' (третьим)' : ''}, до ${p.out}${p.rot ? ', ротация ' + p.rot : ''}${p.cmt ? ', комментарий: ' + p.cmt : ''}`);
  // рейтинг, выбранный при заселении
  const v = rtRead('in-rt');
  if (rtSet(DB, p, v)) log('Рейтинг', `${nm(p)}: ${v.s}/5 (при заселении)`);
  S.mt = 'res';
  refresh();
  toast('Заселён');
  uiXMove(p);
}
// табельный номер закрепления: сохранённый или найденный у проживающего с тем же именем
// ix — справочник «имя → проживающие» (для длинных списков, чтобы не перебирать всех на каждой строке)
const nameIdx = () => { const m = new Map(); DB.people.forEach((p) => { const n = nm(p).toLowerCase(); if (!m.has(n)) m.set(n, []); m.get(n).push(p); }); return m; };
function asgEmp(a, ix) {
  if (a.emp && /\d/.test(a.emp)) return a.emp;          // в колонке таб. № иногда ФИО по-русски — это не номер
  const n = nm(a).toLowerCase();
  const L = n && (ix ? ix.get(n) || [] : peopleIx().byL.get(n) || []);
  const p = n && (L.find((p) => p.key == a.key) || L[0]);
  return (p && p.emp) || staffFor(a)?.e || '';
}
// компания закрепления (в ADR её нет): своя → тот же человек среди жильцов → справочник → список активных
// индекс жильцов (по таб. №, по ФИО) — пересобирается, только когда меняются данные (DBV) или сам список
let PIX = null;
function peopleIx() {
  if (PIX && PIX.P === DB.people && PIX.v === DBV && PIX.n === DB.people.length) return PIX;
  const byE = new Map(), byK = new Map(), byL = new Map();
  DB.people.forEach((x) => {
    const e = normEmp(x.emp); if (e && !byE.has(e)) byE.set(e, x);
    const k = nmK(nm(x)); if (k) (byK.get(k) || byK.set(k, []).get(k)).push(x);
    const l = nm(x).toLowerCase(); if (l) (byL.get(l) || byL.set(l, []).get(l)).push(x);
  });
  return (PIX = { P: DB.people, v: DBV, n: DB.people.length, byE, byK, byL });
}
function asgComp(a) {
  if (!a) return '';
  if (a.comp) return a.comp;
  const e = normEmp(asgEmp(a)), k = nmK(nm(a)), X = peopleIx();
  const p = (e && X.byE.get(e)) || (k && (X.byK.get(k) || []).find((x) => !e || !x.emp));
  if (p && p.comp) return p.comp;
  const s = (e && staffByEmp(e)) || null, f = s ? null : staffFor(a, true);
  if (s && s.comp) return s.comp;
  if (f && f.c) return f.c;
  const x = (e && actByEmp(e)) || null;
  if (x) return x.comp;
  if (ACT.L.length) { const L = [...new Set((actIx().byN.get(k) || []).map((y) => y.comp))]; if (L.length === 1) return L[0]; }
  return '';
}
// подставить имя по табельному в форму закрепления: px — префикс полей ('a' — в карточке комнаты, 'p' — на странице)
function fillAsg(px) {
  const emp = $('#' + px + 'e').value.trim();
  if (!emp) return;
  const f = findByEmp(emp);
  if (!f) return toast('Табельный № не найден — введите имя вручную');
  $('#' + px + 'n').value = f.name || '';
  $('#' + px + 'u').value = f.sur || '';
  if (f.shift) $('#' + px + 's').value = f.shift;
  toast('Найден: ' + nm(f) + (f.key ? ' · живёт в ' + kd(f.key) : ''));
}
function addA(key) {
  const a = {
    id: newId(),
    key,
    shift: $('#as').value,
    name: $('#an').value.trim(),
    sur: $('#au').value.trim(),
    emp: $('#ae').value.trim(),
  };
  if (!a.name && !a.sur) return toast('Укажите имя или найдите по табельному №');
  if (!a.emp) delete a.emp;
  DB.assign.push(a);
  log('Закрепление', `${nm(a)} → ${key} (${a.shift})`);
  refresh();
}
function delA(id) {
  const a = DB.assign.find((x) => x.id == id);
  DB.assign = DB.assign.filter((x) => x.id != id);
  if (a) log('Закрепление снято', `${nm(a)} — ${kd(a.key)} (${a.shift})`);
  refresh();
}

// ───────── ВСЕ СОТРУДНИКИ ─────────
// ───────── СПРАВОЧНИК СОТРУДНИКОВ И СТРАНИЦА «СОТРУДНИКИ» ─────────
// Файл «Закрепления»: каждый лист — компания (Kaz Minerals Aktogay, Eurasia Service Solutions …).
// Колонки: таб. № (или ФИО по-русски), имя, фамилия, блок, комната.
// В колонке блока вместо комнаты бывает «PERMANENT» / «KEREGE» (живёт в другом ВГ), «декрет», «B3-237», пусто.
// Хранится в DB.staff (kv 'staff') коротко:
//   e — таб. №, n — имя, s — фамилия, c — компания, k — закреплённая комната («A3|110»),
//   w — городок закрепления (id), x — пометка («декрет»), f — ФИО по-русски.

// кириллица, похожая на латиницу, в номерах блоков («А1», «2Е», «5С») → латиница
const LAT = (x) => String(x || '').replace(/[АаВЕеКкМНОоРрСсТХх]/g, (c) => ({ А: 'A', а: 'A', В: 'B', Е: 'E', е: 'E', К: 'K', к: 'K', М: 'M', Н: 'H', О: 'O', о: 'O', Р: 'P', р: 'P', С: 'C', с: 'C', Т: 'T', Х: 'X', х: 'X' }[c]));
// ключ имени: слова в нижнем регистре по алфавиту («Ivan Petrov» = «Petrov Ivan»)
// похожие кириллица/латиница (в ADR часто «Аidarbek» с русской А) — сводим к одному написанию, чтобы ФИО совпадали
const NM_GL = { а: 'a', е: 'e', ё: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', к: 'k', м: 'm', т: 't', в: 'b', н: 'h', і: 'i', ј: 'j' };
const nmK = (x) => String(x || '').toLowerCase().replace(/[аеёорсухкмтвніј]/g, (c) => NM_GL[c] || c).split(/[\s-]+/).filter(Boolean).sort().join(' ');
const compName = (n) => String(n || '').trim().replace(/\s+/g, ' ').replace(/(^|\s)(\S)/g, (m, a, c) => a + c.toUpperCase());
const campT = (id) => (CAMP_LIST.find((c) => c.id === id) || {}).title || id;
// «ТAбAкбAеB»: в исходных файлах бывают русские слова с латинскими буквами-двойниками — возвращаем кириллицу,
// иначе поиск по ФИО по-русски не находит человека, а повтор той же строки не распознаётся
const CYR = { A: 'А', B: 'В', C: 'С', E: 'Е', H: 'Н', K: 'К', M: 'М', O: 'О', P: 'Р', T: 'Т', X: 'Х', Y: 'У', a: 'а', c: 'с', e: 'е', o: 'о', p: 'р', x: 'х', y: 'у' };
const unmix = (s) => String(s || '').replace(/\S+/g, (w) => (/[а-яё]/i.test(w) && /[a-z]/i.test(w) ? w.replace(/[ABCEHKMOPTXYaceopxy]/g, (c) => CYR[c]) : w));

function staffParse(wb) {
  const L = [];
  wb.SheetNames.forEach((sn) => {
    const comp = compName(sn);
    XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' }).forEach((r) => {
      const c = (i) => String(r[i] ?? '').trim();
      if (!c(1) && !c(2)) return;
      if (/закрепл|^имя|^name/i.test(c(1) + ' ' + c(3))) return;                // строка заголовков
      const e0 = c(0).replace(/\.0$/, ''), emp = /^\d{2,}$/.test(e0) ? e0 : '';
      const o = { e: emp, n: c(1), s: c(2), c: comp, k: '', w: '', x: '' };
      if (!emp && e0) o.f = unmix(e0);                                           // ФИО по-русски вместо таб. №
      const note = (t) => { t = String(t || '').trim(); if (t && !/^#N\/?A$/i.test(t)) o.x = o.x ? o.x + ' ' + t : t; };
      const raw = c(3).replace(/\s+/g, ' '), b = LAT(raw).toUpperCase(), rm = c(4);
      const camp = CAMP_LIST.find((x) => b === x.name);
      // «A3» + 110, «B3-237» + «декрет», «A11-228 декрет»; хвост-пометку берём из исходного текста (без замены букв)
      const RX = /^([A-Z]?\d+(?:\.\d+)?[A-Z]?)(?:\s*-\s*(\d+))?\s*(.*)$/;
      const m = RX.exec(b), m2 = RX.exec(LAT(rm).toUpperCase().trim()), m3 = /([A-Z]\d+(?:\.\d+)?)\s*-\s*(\d+)/.exec(b + ' ' + LAT(rm).toUpperCase());
      if (camp) o.w = camp.id;
      else if (m && (m[2] || /^\d+$/.test(rm))) {
        o.k = m[1] + '|' + +(m[2] || rm); o.w = CAMP.id;
        note(raw.slice(raw.length - m[3].length).toLowerCase()); if (m[2]) note(rm.toLowerCase());
      } else if (m2 && m2[2]) {                                                   // «Декрет» + «B1-137»
        o.k = m2[1] + '|' + +m2[2]; o.w = CAMP.id; note(raw.toLowerCase());
      } else if (m3) {                                                            // «декрет B1-137»
        o.k = m3[1] + '|' + +m3[2]; o.w = CAMP.id; note((raw + ' ' + rm).replace(/\S*\d+\s*-\s*\d+/, '').trim().toLowerCase());
      } else if (b && !/^#N\/?A$/.test(b)) {
        if (/^[^\d]+\s[^\d]+\s/.test(raw) && /[а-яё]/i.test(raw)) o.f = o.f || unmix(raw);      // ФИО по-русски не в той колонке
        else if (!/^[A-Z]{1,3}$/.test(b)) note(raw.toLowerCase());
      }
      else if (!b) note(rm);
      L.push(o);
    });
  });
  return L;
}
function importStaff(f) {
  if (!f) return;
  if (!impOk()) return;
  const r = new FileReader();
  r.onload = async (ev) => {
    try {
      const wb = XLSX.read(ev.target.result, { type: 'array' });
      // список активных сотрудников (колонка «Компания» вместо листа на компанию) — у него своя загрузка
      if (actParse(wb)) {
        if (await uiDialog({ title: 'Это список активных сотрудников', ok: 'Загрузить как список активных',
          body: `<p>В «${esc(f.name)}» — колонки «Табельный», «Name», «Surname», «Компания»: это список активных сотрудников, а не «Закрепления».</p><p class="mu">Справочник «Закрепления» не изменён.</p>` })) importAct(f);
        return;
      }
      const all = staffParse(wb);
      // не тот файл (ADR, Travel, выгрузка, случайный) — отказ, справочник не трогаем. В «Закреплениях» имя и фамилия —
      // буквы без цифр: в настоящих файлах всех трёх городков других строк нет, в ADR и Travel их от трети и больше
      const isBad = (x) => /\d/.test(x.n + x.s) || !/\p{L}/u.test(x.n + x.s), bad = all.filter(isBad);
      if (!all.length || bad.length > all.length * 0.1) {
        const vis = (x) => [x.n, x.s].join(' ').replace(/[^\p{L}\p{N}\p{P}\p{S} ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40);   // без непечатаемых символов
        const ex = bad.map(vis).filter(Boolean).slice(0, 3).map((t) => `«${t}»`).join(', ');
        return uiDialog({
          title: 'Это не файл «Закрепления»', ok: 'Понятно', cancel: '',
          body: `<p>${all.length ? `В ${bad.length} из ${all.length} строк вместо имени и фамилии цифры или пусто${ex ? ` (например ${esc(ex)})` : ''}.` : 'В файле не найдено ни одного сотрудника.'}</p>
            <p>Нужен файл «Закрепления»: таб. №, имя, фамилия, блок, комната — по листу на компанию.</p><p class="mu">Справочник не изменён.</p>`,
        });
      }
      // повтор той же строки — одна запись (комната или городок из повтора дополняют первую). Тот же человек в другой
      // комнате или компании — отдельная запись: в файле два закрепления, об этом сообщаем
      const G = new Map(), L = [], two = [];
      let dup = 0;
      all.forEach((x) => {
        if (isBad(x)) return;                                                     // единичные строки без имени — пропускаем
        const k = normEmp(x.e) + '|' + nmK(x.n + ' ' + x.s), g = G.get(k) || [];
        const y = g.find((y) => ['k', 'w', 'c'].every((p) => !x[p] || !y[p] || x[p] === y[p]));
        if (y) { ['k', 'w', 'x', 'f'].forEach((p) => { if (!y[p] && x[p]) y[p] = x[p]; }); dup++; return; }
        const a = x.k && g.find((y) => y.k);
        if (a) two.push([a, x]);
        g.push(x); G.set(k, g); L.push(x);
      });
      // один табельный № у разных людей: поиск по № подставит первого — показываем, чтобы исправили исходный файл
      const byE = new Map();
      L.forEach((x) => { const e = normEmp(x.e); if (!e) return; const m = byE.get(e) || new Map(); m.set(nmK(x.n + ' ' + x.s), x); byE.set(e, m); });
      const conf = [...byE].filter(([, m]) => m.size > 1).map(([e, m]) => `${e}: ${[...m.values()].map((x) => [x.n, x.s].filter(Boolean).join(' ')).join(' / ')}`);
      const sk = (x) => normEmp(x.e) || nmK(x.n + ' ' + x.s), inF = new Set(L.map(sk));
      const keepOf = () => (DB.staff || []).filter((x) => x.m && !inF.has(sk(x)));   // добавленные вручную, которых нет в файле, — остаются
      const old = (DB.staff || []).length, n = L.length + keepOf().length;
      // файл другого городка или неполный: справочник уменьшится больше чем вдвое — только после подтверждения
      if (old >= 20 && n < old / 2 && !(await uiDialog({
        title: 'Справочник станет намного меньше', ok: 'Заменить', danger: true,
        body: `<p>Сейчас в справочнике <b>${old}</b> сотрудников, после загрузки «${esc(f.name)}» останется <b>${n}</b>.</p>
          <p class="mu">Если это файл другого городка или неполный — нажмите «Отмена», справочник не изменится.</p>`,
      }))) return toast('Справочник не изменён');
      const keep = keepOf();
      L.push(...keep);
      DB.staff = L;
      const here = L.filter((x) => x.w === CAMP.id).length, other = L.filter((x) => x.w && x.w !== CAMP.id).length;
      const rk = (k) => String(k).replace('|', '-'), lst = (a, m = 5) => a.slice(0, m).map(esc).join('; ') + (a.length > m ? '; …' : '');
      const miss = L.filter((x) => x.k && !DB.rooms[x.k]), missR = [...new Set(miss.map((x) => rk(x.k)))];
      const nE = asgFillEmp(DB.assign, DB.people);                    // закреплениям из ADR — таб. № из справочника
      log('Справочник сотрудников', `${f.name}: ${L.length} (было ${old})${dup ? `, повторов объединено ${dup}` : ''}${conf.length ? `, один таб. № у разных людей: ${conf.length}` : ''}${nE ? `, таб. № подставлен в ${nE} закреплений` : ''}`);
      save(); go(S.page);
      uiDialog({
        title: 'Справочник сотрудников загружен', ok: 'Готово', cancel: '',
        body: `<p>Сотрудников: <b>${L.length}</b> · компаний: <b>${new Set(L.map((x) => x.c)).size}</b> · без таб. №: <b>${L.filter((x) => !x.e).length}</b></p>
          ${keep.length ? `<p>Добавленные вручную сохранены: <b>${keep.length}</b></p>` : ''}
          <p>Закреплены в ${esc(CAMP.title)}: <b>${here}</b> · в других ВГ: <b>${other}</b> · без закрепления: <b>${L.length - here - other}</b></p>
          ${dup || bad.length ? `<p class="mu">${dup ? `Повторы одних и тех же строк объединены: ${dup}.` : ''}${bad.length ? ` Строк без имени пропущено: ${bad.length}.` : ''}</p>` : ''}
          ${conf.length ? `<div class="bkw"><div class="bkw-h">${ico('alert', 'sm')}Один табельный № у разных людей: ${conf.length}</div>
            <div>${lst(conf)}</div>
            <div class="mu">По такому № при заселении подставится первый из них — исправьте номер в исходном файле.</div></div>` : ''}
          ${two.length ? `<p class="mu">Один человек закреплён за двумя комнатами: ${two.length} — ${lst(two.map(([a, b]) => `${[a.n, a.s].filter(Boolean).join(' ')}: ${rk(a.k)} и ${rk(b.k)}`), 3)}.</p>` : ''}
          ${miss.length ? `<p class="mu">Комнат из файла нет в проживании: ${miss.length} (${lst(missR, 6)})${Object.keys(DB.rooms).length ? ' — сверьте файлы ADR и «Закрепления»' : ' — сначала загрузите ADR'}.</p>` : ''}
          <p class="mu">Страница «Сотрудники» теперь показывает всех, включая закреплённых, которые сейчас не проживают.</p>`,
      });
    } catch (e) { console.error(e); toast('Не удалось прочитать файл: ' + e.message); }
  };
  r.readAsArrayBuffer(f);
}

// Справочник — 5000+ человек: искать в нём перебором на каждой строке нельзя (страница «Закрепления»,
// подстановка таб. №). Индекс строится один раз и пересобирается, только когда справочник заменён
// (загрузка файла, изменение вручную, обновление из облака — всегда новый массив).
let STAFF_IX = null;
function staffIx() {
  const A = DB.staff || [];
  if (STAFF_IX && STAFF_IX.A === A && STAFF_IX.n === A.length) return STAFF_IX;
  const byE = new Map(), byN = new Map();
  A.forEach((s) => {
    const e = normEmp(s.e); if (e && !byE.has(e)) byE.set(e, s);
    const k = nmK(s.n + ' ' + s.s); if (k) { if (!byN.has(k)) byN.set(k, []); byN.get(k).push(s); }
  });
  return (STAFF_IX = { A, n: A.length, byE, byN });
}

// сотрудники из справочника + проживающие одним списком: кто где закреплён и где живёт.
// Результат кэшируется до следующего изменения данных (DBV) — страница и поиск не пересчитывают его на каждую букву.
let EMP_C = null;
const EMP_COLL = new Intl.Collator('ru');
function staffRows() {
  const c = EMP_C;
  if (c && c.A === DB.staff && c.P === DB.people && c.L === ACT.L && c.v === DBV) return c.rows;
  const P = DB.people, byE = new Map(), byN = new Map();
  P.forEach((p) => {
    const e = normEmp(p.emp); if (e && !byE.has(e)) byE.set(e, p);
    const k = nmK(nm(p)); if (k) { if (!byN.has(k)) byN.set(k, []); byN.get(k).push(p); }
  });
  const used = new Set(), rows = [];
  (DB.staff || []).forEach((s, si) => {
    let p = s.e ? byE.get(normEmp(s.e)) : null;
    if (p && used.has(p.id)) p = null;
    if (!p) {
      const L = (byN.get(nmK(s.n + ' ' + s.s)) || []).filter((x) => !used.has(x.id) && (!s.e || !x.emp || normEmp(x.emp) === normEmp(s.e)));
      p = L.find((x) => x.key === s.k) || L[0] || null;
    }
    if (p) used.add(p.id);
    rows.push({ s, si, p, name: s.n || p?.name || '', sur: s.s || p?.sur || '', emp: s.e || p?.emp || '', comp: s.c || p?.comp || '' });
  });
  P.forEach((p) => { if (!used.has(p.id)) rows.push({ s: null, si: -1, p, name: p.name, sur: p.sur, emp: p.emp || '', comp: p.comp || '' }); });
  // список активных сотрудников: кого нет ни в справочнике, ни среди проживающих — «без закрепления»;
  // у остальных из него берётся компания, если её не было
  if (ACT.L.length) {
    const X = actIx(), hasE = new Set(), hasN = new Set();
    rows.forEach((r) => {
      const e = normEmp(r.emp); if (e) hasE.add(e); hasN.add(nmK(r.name + ' ' + r.sur));
      if (!r.comp) { const x = (e && X.byE.get(e)) || null; if (x) r.comp = x.comp; }
    });
    X.O.forEach((x) => {
      const e = normEmp(x.emp), k = nmK(x.name + ' ' + x.sur);
      if ((e && hasE.has(e)) || hasN.has(k)) return;
      if (e) hasE.add(e); else hasN.add(k);
      rows.push({ s: null, si: -1, p: null, act: x, name: x.name, sur: x.sur, emp: x.emp, comp: x.comp });
    });
  }
  // закрепление из ADR: по таб. №, иначе по имени (своя комната — в первую очередь)
  const aE = new Map(), aN = new Map();
  (DB.assign || []).forEach((a) => {
    if (isCompanySlot(a)) return;
    const e = normEmp(a.emp); if (e) { if (!aE.has(e)) aE.set(e, []); aE.get(e).push(a); }
    const k = nmK(nm(a)); if (k) { if (!aN.has(k)) aN.set(k, []); aN.get(k).push(a); }
  });
  rows.forEach((r) => {
    const e = normEmp(r.emp), want = r.s?.k || r.p?.key, LE = e ? aE.get(e) || [] : [];
    let a = LE.find((x) => x.key === want) || LE[0] || null;
    if (!a) { const L = (aN.get(nmK(r.name + ' ' + r.sur)) || []).filter((x) => !e || !x.emp || normEmp(x.emp) === e); a = L.find((x) => x.key === want) || (L.length === 1 ? L[0] : null); }
    if (!a && want) { const lk = nmLoose(r.name + ' ' + r.sur), L = (DB.assign || []).filter((x) => x.key === want && !/\d/.test(x.emp || '') && nmLoose(nm(x)) === lk); if (L.length === 1) a = L[0]; }   // Yelik ↔ Elik в той же комнате
    r.a = a || null;
    r.diff = !!(a && r.s?.k && (!r.s.w || r.s.w === CAMP.id) && a.key !== r.s.k);   // в ADR и в файле — разные комнаты
    r.st = staffStatus(r);
  });
  rows.sort((a, b) => !(a.sur || a.name) - !(b.sur || b.name) || EMP_COLL.compare(a.sur || '', b.sur || ''));
  EMP_C = { A: DB.staff, P: DB.people, L: ACT.L, v: DBV, rows };
  return rows;
}
function staffStatus(r) {
  if (r.p) return 'in';
  if (r.act) return 'none';
  if (r.s && r.s.w && r.s.w !== CAMP.id) return 'other';
  if (r.s && /декрет/i.test(r.s.x)) return 'leave';
  return 'out';
}
// данные сотрудника из справочника по таб. № (подстановка при заселении, бронях, закреплениях)
function staffByEmp(emp) {
  const e = normEmp(emp), s = e && staffIx().byE.get(e);
  return s ? { name: s.n, sur: s.s, emp: s.e, comp: s.c, staffKey: s.k } : null;
}
// пометка сотрудника из справочника («декрет» и т. п.) для закрепления: по таб. №, иначе по имени и комнате
function asgStaff(a, NI) {
  const e = normEmp(asgEmp(a, NI));
  return (e && staffIx().byE.get(e)) || staffFor(a) || null;
}
const asgMark = (a, NI) => { const s = asgStaff(a, NI); return s && s.x ? ` <span class="c y" title="Пометка в справочнике сотрудников">${esc(s.x)}</span>` : ''; };
// сотрудник справочника для закрепления / жильца без таб. № (по имени и комнате)
// латиница по-разному: Yelik / Elik, Zhanna / Janna, Aidarbek / Aydarbek — грубый ключ, только для сверки внутри одной комнаты
const nmLoose = (x) => nmK(x).replace(/ye/g, 'e').replace(/yu/g, 'u').replace(/ya/g, 'a').replace(/kh/g, 'h').replace(/zh|dzh|j/g, 'j').replace(/iy|y/g, 'i').replace(/(.)\1+/g, '$1').split(' ').sort().join(' ');
// loose — ещё и разная латиница в той же комнате (только для компании: таб. № по такой сверке не подставляется)
let STK = null;
function staffFor(a, loose) {
  const k = nmK(nm(a));
  if (!k) return null;
  const L = staffIx().byN.get(k) || [];
  const s = L.find((s) => s.k === a.key) || (L.length === 1 ? L[0] : null);
  if (s || !loose || !a.key) return s;
  if (!STK || STK.A !== DB.staff) { const m = new Map(); (DB.staff || []).forEach((x) => { if (x.k) { if (!m.has(x.k)) m.set(x.k, []); m.get(x.k).push(x); } }); STK = { A: DB.staff, m }; }
  const lk = nmLoose(nm(a)), R = (STK.m.get(a.key) || []).filter((x) => nmLoose(x.n + ' ' + x.s) === lk);
  return R.length === 1 ? R[0] : null;
}

// убрать строку списка активных (старая компания и т. п.) — список сам не меняется, строка скрывается во всех местах
async function actHide(k) {
  k = decodeURIComponent(k);
  const x = actIx().O.find((y) => actKey(y) === k);
  if (!x) return;
  if (!(await uiDialog({ title: 'Убрать из списка?', ok: 'Убрать', danger: true,
    body: `<p><b>${esc(x.name + ' ' + x.sur)}</b>${x.emp ? ' · таб. № ' + esc(x.emp) : ''}${x.comp ? ' · ' + esc(x.comp) : ''}</p><p class="mu">Строка из списка активных сотрудников больше не будет показываться и подставлять компанию в закрепления. Справочник и жильцы не меняются.</p>` }))) return;
  DB.actHide = (DB.actHide || []).concat(k);
  log('Список активных', `убрана строка: ${x.name} ${x.sur}${x.comp ? ' (' + x.comp + ')' : ''}`);
  EMP_C = {}; save(); toast('Убрано из списка'); if (S.page === 'employees') listEmp();
}
function actEdit(k, key) {
  k = decodeURIComponent(k); key = decodeURIComponent(key || '');
  const x = actIx().O.find((y) => actKey(y) === k);
  if (!x) return;
  S.actRow = { ...x, k: key || '' }; S.actFix = k;
  staffEdit(-1, null, 1);
}

// ───────── СПИСОК АКТИВНЫХ СОТРУДНИКОВ ─────────
// Отдельно от справочника «Закрепления» и его не меняет: ~20 000 человек всех компаний (с таб. № и без) —
// чтобы найти и заселить любого, даже незакреплённого. В localStorage столько не помещается: на компьютере —
// IndexedDB, в облаке — частями в kv (sync.js → sbAct). Строка: [таб. №, имя, фамилия, компания, департамент, ФИО по-русски]
let ACT = { v: '', at: '', by: '', file: '', n: 0, L: [] }, ACT_IX = null;
const ACT_PART = 2500;
function actIdb(val) {
  return new Promise((res) => {
    try {
      const rq = indexedDB.open(CAMP.demo ? 'demo-adr-act' : 'adr-act', 1);   // демо — своё хранилище: адрес сайта общий с рабочим
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onerror = () => res(null);
      rq.onsuccess = () => {
        const db = rq.result, tx = db.transaction('kv', val ? 'readwrite' : 'readonly'), st = tx.objectStore('kv');
        const r = val ? st.put(val, CAMP.id) : st.get(CAMP.id);
        r.onerror = () => res(null);
        tx.oncomplete = () => { db.close(); res(val ? true : r.result || null); };
        tx.onerror = () => { db.close(); res(null); };
      };
    } catch (e) { res(null); }
  });
}
// строка списка активных: ключ — таб. № или ФИО + компания (по нему строку можно убрать из списка)
const actKey = (x) => (x.emp ? 'e:' + normEmp(x.emp) : 'n:' + nmK(x.name + ' ' + x.sur)) + '|' + String(x.comp || '').toLowerCase();
function actIx() {
  const hid = DB.actHide || [];
  if (ACT_IX && ACT_IX.L === ACT.L && ACT_IX.h === hid.length) return ACT_IX;
  const H = new Set(hid);
  const byE = new Map(), O = ACT.L.map((r) => {
    const x = { emp: r[0] || '', name: r[1] || '', sur: r[2] || '', comp: r[3] || '', dept: r[4] || '', f: r[5] || '' };
    x.p = { name: x.name, sur: x.sur, emp: x.emp, comp: x.comp };              // для поиска и подстановки (департамент городка — свой)
    return x;
  }).filter((x) => !H.size || !H.has(actKey(x)));
  const byN = new Map();
  O.forEach((x) => { const e = normEmp(x.emp); if (e && !byE.has(e)) byE.set(e, x); const k = nmK(x.name + ' ' + x.sur); if (!byN.has(k)) byN.set(k, []); byN.get(k).push(x); });
  return (ACT_IX = { L: ACT.L, h: hid.length, O, byE, byN });
}
const actByEmp = (emp) => { const e = normEmp(emp), x = e && ACT.L.length ? actIx().byE.get(e) : null; return x ? x.p : null; };
async function actSet(o, store) {
  ACT = { v: o.v || '', at: o.at || '', by: o.by || '', file: o.file || '', n: o.L.length, L: o.L };
  ACT_IX = null; EMP_C = null; nsWarm();
  if (store) { await actIdb(ACT); isoFill(); }
  if ($('#eq')) listEmp();
}
// на изоляции без компании или таб. № (их не было в справочнике при импорте ADR) — из справочника и списка активных
function isoFill() {
  if (!canEdit() || !ACT.L.length) return;
  let n = 0;
  DB.people.forEach((p) => {
    if (!p.iso || (p.comp && p.emp)) return;
    const w = isoWho(p);
    if ((!p.comp && w.comp) || (!p.emp && w.emp)) { p.comp = p.comp || w.comp; p.emp = p.emp || w.emp; n++; }
  });
  if (n) { log('Изоляция', `компания и таб. № из списка активных сотрудников: ${n}`); save(); }
}
actIdb().then((o) => { if (o && Array.isArray(o.L) && !ACT.L.length) actSet(o); });
// запасной путь (обрыв realtime): проверка при возврате к окну, не чаще раза в 10 минут
window.addEventListener('focus', () => { if (Date.now() - (actSync.at || 0) > 6e5) actSync(); });
// облако: самый свежий список из трёх городков (вызывает sync.js после входа и когда список изменился)
async function actSync() {
  if (!window.sbAct || !sbAct.ok()) return;
  if (!actSync.at) isoFill();                                              // после входа: роль известна — дозаполнить изоляцию
  if (actSync.busy) { actSync.again = true; return; }                       // пришло новое описание во время загрузки — повторим
  actSync.busy = true; actSync.at = Date.now();
  try {
    const M = (await sbAct.metas()).filter((x) => x.m && x.m.v && x.m.parts > 0).sort((a, b) => String(b.m.at || '').localeCompare(String(a.m.at || '')));
    const b = M[0];
    if (!b || b.m.v === ACT.v || (ACT.at && String(b.m.at || '') < ACT.at)) return;
    const L = [];
    for (let i = 0; i < b.m.parts; i++) { const part = await sbAct.part(b.prefix, i); if (!Array.isArray(part)) return; L.push(...part); }
    if (L.length !== b.m.n) return;                                          // список ещё загружается — дождёмся описания
    await actSet({ ...b.m, L }, true);
  } catch (e) { console.warn('список активных сотрудников:', e); } finally { actSync.busy = false; if (actSync.again) { actSync.again = false; actSync(); } }
}
// файл: лист с заголовками «Табельный», «Name» / «Surname» (или «Имя» / «Фамилия»), «Компания», «Департамент»
function actParse(wb) {
  for (const sn of wb.SheetNames) {
    const R = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' });
    for (let h = 0; h < Math.min(R.length, 15); h++) {
      const H = R[h].map((x) => String(x).trim().toLowerCase()), f = (re) => H.findIndex((x) => re.test(x));
      const c = { e: f(/^табельн|^таб\.?\s*№|^employee|^emp\b/), n: f(/^(first ?)?name$/), s: f(/^(surname|last ?name)$/), nr: f(/^имя$/), sr: f(/^фамилия$/), co: f(/^(компания|company)$/), d: f(/^(департамент|department)$/) };
      if (c.e < 0 || c.co < 0 || (c.n < 0 && c.nr < 0)) continue;
      const L = [];
      R.slice(h + 1).forEach((r) => {
        const g = (i) => (i < 0 ? '' : String(r[i] ?? '').trim().replace(/\s+/g, ' '));
        let n = g(c.n), s = g(c.s);
        const nr = g(c.nr), sr = g(c.sr);
        if (!n && !s) { n = nr; s = sr; }
        if (!n && !s) return;
        const e0 = g(c.e).replace(/\.0$/, ''), e = /^\d+$/.test(e0) && /[1-9]/.test(e0) ? e0 : '';      // «0» — табельного нет
        const fr = (n === nr && s === sr) ? '' : unmix([nr, sr].filter(Boolean).join(' '));
        L.push([e, n, s, g(c.co), g(c.d), fr]);
      });
      return { sheet: sn, L };
    }
  }
  return null;
}
function importAct(f) {
  if (!f || !impOk()) return;
  const rd = new FileReader();
  rd.onload = async (ev) => {
    try {
      const P = actParse(XLSX.read(ev.target.result, { type: 'array' }));
      if (!P || !P.L.length) return uiDialog({
        title: 'Это не список активных сотрудников', ok: 'Понятно', cancel: '',
        body: `<p>${P ? 'В файле нет ни одного сотрудника.' : 'Не найдена строка заголовков: «Табельный», «Name» и «Surname» (или «Имя» и «Фамилия»), «Компания».'}</p><p class="mu">Список не изменён.</p>`,
      });
      // повторы: тот же таб. № — или то же ФИО в той же компании (без таб. №)
      const seen = new Set(), L = [];
      let dup = 0;
      P.L.forEach((x) => { const e = normEmp(x[0]), k = e ? 'e' + e : 'n' + nmK(x[1] + ' ' + x[2]) + '|' + x[3].toLowerCase(); if (seen.has(k)) { dup++; return; } seen.add(k); L.push(x); });
      const old = ACT.L.length;
      if (old >= 100 && L.length < old / 2 && !(await uiDialog({
        title: 'Список станет намного меньше', ok: 'Заменить', danger: true,
        body: `<p>Сейчас в списке <b>${old}</b> сотрудников, в файле «${esc(f.name)}» — <b>${L.length}</b>.</p><p class="mu">Если файл неполный — нажмите «Отмена», список не изменится.</p>`,
      }))) return toast('Список не изменён');
      const meta = { v: String(newId()), n: L.length, parts: Math.ceil(L.length / ACT_PART), at: new Date().toISOString(), by: window.sbEmail || '', file: f.name };
      await actSet({ ...meta, L }, true);
      let cloud = '';
      if (window.sbAct && sbAct.ok()) { try { await sbAct.put(meta, L, ACT_PART); cloud = 'ok'; } catch (e) { console.warn(e); cloud = 'err'; } }
      log('Список активных сотрудников', `${f.name}: ${L.length} (было ${old})${dup ? `, повторов ${dup}` : ''}`);
      save(); go(S.page);
      const X = actIx(), stE = new Set((DB.staff || []).map((x) => normEmp(x.e)).filter(Boolean)), stN = new Set((DB.staff || []).map((x) => nmK(x.n + ' ' + x.s)));
      const inSt = X.O.filter((x) => (x.emp && stE.has(normEmp(x.emp))) || stN.has(nmK(x.name + ' ' + x.sur))).length;
      uiDialog({
        title: 'Список активных сотрудников загружен', ok: 'Готово', cancel: '',
        body: `<p>Сотрудников: <b>${L.length}</b> · компаний: <b>${new Set(L.map((x) => x[3])).size}</b> · с таб. №: <b>${L.filter((x) => x[0]).length}</b></p>
          ${(DB.staff || []).length ? `<p>Есть в справочнике «Закрепления»: <b>${inSt}</b> · без закрепления: <b>${L.length - inSt}</b></p>` : ''}
          ${dup ? `<p class="mu">Повторы пропущены: ${dup}.</p>` : ''}
          <p class="mu">Справочник «Закрепления» не изменён. Теперь любого из списка можно найти при заселении — по таб. № (Enter) и в поиске по ФИО, а на странице «Сотрудники» — фильтр «Без закрепления».</p>
          ${cloud === 'ok' ? '<p class="mu">Список отправлен в облако — другие компьютеры и городки получат его автоматически.</p>' : cloud === 'err' ? `<div class="bkw"><div class="bkw-h">${ico('alert', 'sm')}В облако не отправлен</div><div>Список сохранён только на этом компьютере — загрузите файл ещё раз, когда будет связь.</div></div>` : ''}`,
      });
    } catch (e) { console.error(e); toast('Не удалось прочитать файл: ' + e.message); }
  };
  rd.readAsArrayBuffer(f);
}

// ───────── страница «Сотрудники» ─────────
const EMP_LIM = 200;
function pEmployees() {
  const F = (S.emp = S.emp || { q: '', st: '', co: '', b: '', d: '', s: '', w: '' });
  F.lim = EMP_LIM;
  const has = (DB.staff || []).length, comps = [...new Set(staffRows().map((r) => r.comp).filter(Boolean))].sort(EMP_COLL.compare);
  const sel = (k, html, st = '') => `<select onchange="S.emp.${k}=this.value;S.emp.lim=EMP_LIM;listEmp()"${st}>${html}</select>`;
  const o = (k, L) => L.map(([v, t]) => `<option value="${v}" ${F[k] == v ? 'selected' : ''}>${t}</option>`).join('');
  $('#main').innerHTML = `${has ? '' : `<div class="card acc tight" style="margin-bottom:14px"><div class="row" style="margin:0"><b>Справочник сотрудников не загружен</b><span class="mu">Сейчас видны только проживающие. Загрузите файл «Закрепления» — появятся все закреплённые с таб. № и компанией.</span>${impBtn('Загрузить «Закрепления»', '.xlsx', 'importStaff(this.files[0])', true)}</div></div>`}
  <div id="e-k"></div>
  <div class="bar"><input id="eq" placeholder="ФИО, таб. №, компания…" value="${esc(F.q)}" oninput="empSoon(this.value)" style="width:300px">
  ${sel('st', o('st', [['', 'Все сотрудники'], ['in', 'Проживают'], ['out', 'Закреплены, не проживают'], ['other', 'Живут в другом ВГ'], ['leave', 'Декрет'], ['nos', 'Нет в справочнике'], ['diff', 'Расхождение с ADR']].concat(ACT.L.length ? [['none', 'Без закрепления (список активных)']] : [])))}
  ${sel('co', opts(comps, F.co, 'Все компании'), ' style="max-width:240px"')}
  ${sel('b', opts(BL(), F.b, 'Все блоки'))}
  ${sel('d', opts(depts(), F.d, 'Все департаменты'), ' style="max-width:280px"')}
  ${sel('s', opts(['A', 'B'], F.s, 'Любая вахта'))}
  ${sel('w', o('w', [['', 'Любая смена'], ['day', 'День'], ['night', 'Ночь'], ['-', 'Смена не указана']]))}
  <button class="b p" onclick="staffEdit(-1)" style="margin-left:auto">+ Добавить сотрудника</button></div><div id="res"></div>`;
  listEmp();
}
// поиск запускается, когда человек перестал печатать (а не на каждую букву)
let EMP_T = null;
function empSoon(v) { clearTimeout(EMP_T); EMP_T = setTimeout(() => { S.emp.q = v; S.emp.lim = EMP_LIM; listEmp(); }, 200); }
const empPre = (r) => r.pre || (r.pre = uiPrep(r.name + ' ' + r.sur + ' ' + r.emp + ' ' + r.comp + ' ' + (r.s?.f || r.act?.f || '') + ' ' + (r.s?.x || '')));
function listEmp() {
  if (!$('#res')) return;
  const F = S.emp, q = F.q.trim(), { b, d, s, w, st, co } = F;
  const all = staffRows();
  if (!EMP_C.k) {                                                  // счётчики — один проход, до следующего изменения данных
    const k = (EMP_C.k = { in: 0, out: 0, other: 0, oc: {} });
    all.forEach((r) => { k[r.st] = (k[r.st] || 0) + 1; if (r.st === 'other') k.oc[r.s.w] = (k.oc[r.s.w] || 0) + 1; });
  }
  const K = EMP_C.k;
  $('#e-k').innerHTML = (DB.staff || []).length ? `<div class="kpis">
    <div class="kpi"><div class="l">Сотрудников</div><div class="v">${all.length}</div><div class="s">справочник + проживающие${ACT.L.length ? ' + список активных' : ''}</div></div>
    <div class="kpi g"><div class="l">Проживают</div><div class="v">${K.in}</div></div>
    <div class="kpi a"><div class="l">Закреплены, не проживают</div><div class="v">${K.out}</div></div>
    <div class="kpi"><div class="l">Живут в других ВГ</div><div class="v">${K.other}</div><div class="s">${CAMP_LIST.filter((c) => c.id !== CAMP.id).map((c) => esc(c.title) + ' ' + (K.oc[c.id] || 0)).join(' · ')}</div></div>
    ${K.none ? `<div class="kpi"><div class="l">Без закрепления</div><div class="v">${K.none}</div><div class="s">из списка активных сотрудников</div></div>` : ''}
  </div>` : '';
  const blk = (r) => (r.p ? r.p.key : r.s?.k || '').split('|')[0];
  let L = all.filter((r) => (!st || (st == 'nos' ? !r.s : st == 'diff' ? r.diff : r.st == st)) && (!co || r.comp == co) && (!b || blk(r) == b)
    && (!d || r.p?.dept == d) && (!s || r.p?.shift == s) && (!w || (w == '-' ? !r.p?.wk : r.p?.wk == w)));
  if (q) {                                                         // при поиске — сначала точные совпадения
    const M = [];
    L.forEach((r, i) => { const sc = uiFind(q, empPre(r)); if (sc) M.push([sc, i, r]); });
    L = M.sort((x, y) => y[0] - x[0] || x[1] - y[1]).map((x) => x[2]);
  }
  $('#res').innerHTML = `<h3>Найдено <span class="cnt">${L.length}</span></h3>` + staffTable(L, F.lim);
}
function staffTable(L, limit = EMP_LIM) {
  const ed = window.sbRole !== 'viewer';
  return tw(
    ['ФИО', 'Таб. №', 'Компания', 'Закреплён', 'Проживает', 'Департамент', 'Вахта', 'Рейтинг', 'До выезда'],
    L.slice(0, limit).map((r) => {
      const p = r.p, s = r.s, x = p || { name: r.name, sur: r.sur, emp: r.emp, comp: r.comp }, rt = rOf(x);
      const to = p ? p.key : s?.k && DB.rooms[s.k] ? s.k : '';
      const adr = r.a ? `<button class="c ${r.diff ? 'y' : 'n'} achip" title="${r.diff ? 'В ADR закреплён за другой комнатой — открыть сверку' : 'Закрепление в ADR'}" onclick="event.stopPropagation();asgGoto('${qa(r.emp || (r.name + ' ' + r.sur).trim())}',${r.emp ? 1 : 0})">ADR: ${kd(r.a.key)} · ${esc(r.a.shift)}</button>` : '';
      const asg = (!s ? `<span class="mu">${r.act ? 'нет закрепления' : 'нет в справочнике'}</span>` : s.k ? kd(s.k) : s.w && s.w !== CAMP.id ? `<span class="c a">${esc(campT(s.w))}</span>` : '<span class="mu">—</span>') + (r.a && (r.diff || !s?.k) ? '<div>' + adr + '</div>' : '');
      const live = p ? `<b>${kd(p.key)}</b>${s?.k && s.k !== p.key ? ' <span class="c y" title="живёт не в закреплённой комнате">не своя</span>' : ''}` : '<span class="mu">не проживает</span>';
      const btn = !ed ? '' : s ? `<button class="b g s" title="Изменить в справочнике" onclick="event.stopPropagation();staffEdit(${r.si})">✎</button>`
        : p ? `<button class="b g s" title="Добавить в справочник" onclick="event.stopPropagation();staffEdit(-1,${p.id})">+ в справочник</button>`
        : r.act ? `<button class="b g s" title="Исправить (компанию, ФИО, таб. №) и внести в справочник" onclick="event.stopPropagation();actEdit('${qa(actKey(r.act))}','${r.a ? qa(r.a.key) : ''}')">✎</button>` : '';
      // «убрать из списка» — в конце строки, подальше от ✎
      const hide = ed && !s && !p && r.act ? `<button class="b g s" style="float:right" title="Убрать из списка (например, старая компания)" onclick="event.stopPropagation();actHide('${qa(actKey(r.act))}')">✕</button>` : '';
      return `<tr class="${to ? 'k' : ''}"${to ? ` onclick="openRoom('${to}')"` : ''}><td><b>${esc((r.name + ' ' + r.sur).trim())}</b>${p ? dupIcon(p) : ''} ${btn}<div class="sub">${p ? stayTags(p) : ''}${s?.x ? `<span class="c y">${esc(s.x)}</span>` : ''}${s?.m ? '<span class="c" title="добавлен или изменён вручную">вручную</span>' : ''}${s?.f || r.act?.f ? `<span class="mu">${esc(s?.f || r.act.f)}</span>` : ''}</div></td>
        <td>${esc(r.emp) || '<span class="mu">—</span>'}</td><td>${esc(r.comp)}</td><td>${asg}</td><td>${live}</td><td>${p ? esc(p.dept || '') : r.act?.dept ? `<span class="mu">${esc(r.act.dept)}</span>` : ''}</td><td>${p ? shB(p.shift) : ''}</td><td>${starsLite(rt?.s, rk(x))}</td><td>${p ? chip(p) : ''}${hide}</td></tr>`;
    }).join('') || noRows(9),
    L.length > limit ? `Показаны ${limit} из ${L.length} · <button class="b s" onclick="S.emp.lim+=500;listEmp()">Показать ещё ${Math.min(500, L.length - limit)}</button> — или уточните поиск` : ''
  );
}

// ───────── добавление / изменение сотрудника в справочнике ─────────
// i — номер записи в DB.staff (-1 — новая); pid — проживающий, из которого взять данные («+ в справочник»)
function staffEdit(i, pid, ai) {
  const s = i >= 0 ? (DB.staff || [])[i] : null, p = pid != null ? DB.people.find((x) => x.id == pid) : null;
  const ac = ai != null ? S.actRow : null;              // строка из списка активных: исправить и внести в справочник
  if (!ac) S.actFix = null;
  S.stEd = s;
  const o = s || (ac ? { e: ac.emp || '', n: ac.name || '', s: ac.sur || '', c: ac.comp || '', k: ac.k || '', w: ac.k ? CAMP.id : '', x: '', f: ac.f || '' }
    : { e: p?.emp || '', n: p?.name || '', s: p?.sur || '', c: p?.comp || '', k: p?.key || '', w: p ? CAMP.id : '', x: '' });
  const where = o.w && o.w !== CAMP.id ? o.w : o.k || !s ? 'room' : '';   // новому — сразу поле комнаты
  const comps = [...new Set((DB.staff || []).map((x) => x.c).concat(DB.people.map((x) => x.comp)).filter(Boolean))].sort(EMP_COLL.compare);
  $('#md').innerHTML = `<div class="mh"><div><h2>${s ? 'Изменить сотрудника' : 'Новый сотрудник'}</h2><div class="mu">Справочник «Закрепления» · ${esc(CAMP.title)}</div></div>
    <button class="b g ic x" onclick="closeM()">${ico('x')}</button></div>
  <div class="grid2">
    ${fld('Имя', `<input id="se_n" value="${esc(o.n)}">`)}
    ${fld('Фамилия', `<input id="se_s" value="${esc(o.s)}">`)}
    ${fld('Табельный номер <span class="mu">· у подрядчиков может не быть</span>', `<input id="se_e" value="${esc(o.e)}" inputmode="numeric">`)}
    ${fld('Компания', `<input id="se_c" list="dl-sc" value="${esc(o.c)}"><datalist id="dl-sc">${comps.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`)}
    ${fld('ФИО по-русски <span class="mu">· необязательно</span>', `<input id="se_f" value="${esc(o.f || '')}">`)}
    ${fld('Пометка <span class="mu">· например «декрет»</span>', `<input id="se_x" value="${esc(o.x || '')}">`)}
    ${fld('Закрепление', `<select id="se_w" onchange="$('#se_kf').style.display=this.value=='room'?'':'none'">
      <option value="room" ${where == 'room' ? 'selected' : ''}>Комната в ${esc(CAMP.title)}</option>
      ${CAMP_LIST.filter((c) => c.id !== CAMP.id).map((c) => `<option value="${c.id}" ${where == c.id ? 'selected' : ''}>Живёт в ВГ ${esc(c.title)}</option>`).join('')}
      <option value="" ${where == '' ? 'selected' : ''}>Без закрепления</option></select>`)}
    ${fld('Комната', `<input id="se_k" list="dl-sk" placeholder="например A3-110 · пусто — без закрепления" value="${o.k ? kd(o.k) : ''}"><datalist id="dl-sk">${Object.keys(DB.rooms).map((k) => `<option value="${kd(k)}">`).join('')}</datalist>`, 'se-kf').replace('class="fld se-kf"', `class="fld" id="se_kf"${where == 'room' ? '' : ' style="display:none"'}`)}
  </div>
  <div class="mf">${s ? '<button class="b d" onclick="staffDel()" style="margin-right:auto">Удалить из справочника</button>' : ''}<button class="b" onclick="closeM()">Отмена</button><button class="b p" onclick="staffSave()">${s ? 'Сохранить' : 'Добавить'}</button></div>`;
  $('#ov').classList.add('on');
  setTimeout(() => $('#se_n')?.focus(), 30);
}
// «A3-110», «а3 110», «B1.1-205» → ключ комнаты «A3|110»
function roomKeyOf(t) {
  const m = /^([A-Z]?\d+(?:\.\d+)?[A-Z]?)\s*[-|\s]\s*(\d+)$/.exec(LAT(String(t || '').trim()).toUpperCase());
  return m ? m[1] + '|' + +m[2] : '';
}
function staffFind(old) {
  const A = DB.staff || [];
  let i = old ? A.indexOf(old) : -1;
  if (old && i < 0) i = A.findIndex((x) => x.e === old.e && x.n === old.n && x.s === old.s);   // справочник обновился из облака
  return i;
}
function staffSave() {
  const v = (id) => $('#' + id).value.trim().replace(/\s+/g, ' ');
  const o = { e: v('se_e').replace(/\.0$/, ''), n: v('se_n'), s: v('se_s'), c: compName(v('se_c')), k: '', w: '', x: v('se_x'), m: 1 };
  if (v('se_f')) o.f = v('se_f');
  if (!o.n && !o.s) return toast('Укажите имя или фамилию');
  const w = $('#se_w').value;
  if (w === 'room') {
    o.k = roomKeyOf(v('se_k'));
    if (v('se_k') && !o.k) return toast('Не понял номер комнаты — напишите, например, A3-110');
    o.w = o.k ? CAMP.id : '';                                     // комната не указана — без закрепления
  } else o.w = w;
  const A = DB.staff || [], old = S.stEd, i = staffFind(old);
  if (old && i < 0) return toast('Запись уже изменена или удалена с другого компьютера — откройте её заново');
  const dup = o.e && A.find((x, j) => j !== i && normEmp(x.e) === normEmp(o.e));
  if (dup) return toast(`Таб. № ${o.e} уже есть в справочнике: ${(dup.n + ' ' + dup.s).trim()}`);
  if (!o.e && A.some((x, j) => j !== i && !x.e && nmK(x.n + ' ' + x.s) === nmK(o.n + ' ' + o.s) && x.c === o.c)) return toast('Такой сотрудник этой компании уже есть в справочнике');
  DB.staff = i >= 0 ? A.map((x, j) => (j === i ? o : x)) : [...A, o];   // всегда новый массив: так сбрасываются индексы
  if (i < 0 && S.actFix) { DB.actHide = (DB.actHide || []).concat(S.actFix); S.actFix = null; EMP_C = {}; }   // исправленная строка списка активных больше не нужна
  const nmS = (o.n + ' ' + o.s).trim();
  log(i >= 0 ? 'Справочник: изменён' : 'Справочник: добавлен', `${nmS}${o.e ? ' · таб. № ' + o.e : ''}${o.c ? ' · ' + o.c : ''}${o.k ? ' · ' + kd(o.k) : o.w ? ' · ' + campT(o.w) : ''}`);
  save();
  closeM();
  toast((i >= 0 ? 'Сохранено: ' : 'Добавлен в справочник: ') + nmS + (o.k && !DB.rooms[o.k] ? ` (комнаты ${kd(o.k)} нет в проживании)` : ''));
  go(S.page);
}
async function staffDel() {
  const old = S.stEd, i = staffFind(old);
  closeM();
  if (i < 0) return toast('Запись уже удалена');
  const nmS = (old.n + ' ' + old.s).trim();
  if (!(await uiDialog({ title: 'Удалить из справочника?', body: `<p><b>${esc(nmS)}</b>${old.e ? ' · таб. № ' + esc(old.e) : ''}${old.c ? ' · ' + esc(old.c) : ''}</p><p class="mu">Проживание и рейтинг не меняются — удаляется только запись справочника.</p>`, ok: 'Удалить', danger: true }))) return;
  const j = staffFind(old);
  if (j < 0) return;
  DB.staff = DB.staff.filter((x, k) => k !== j);
  log('Справочник: удалён', nmS + (old.e ? ' · таб. № ' + old.e : ''));
  save();
  toast('Удалён из справочника: ' + nmS);
  go(S.page);
}

// ───────── РЕЙТИНГ ─────────
function pRating() {
  S.rt = S.rt || { q: '', f: '', sort: 'desc', who: 'all' };
  $('#main').innerHTML = `<div id="rt-k"></div>
  <div class="bar"><input id="rq" placeholder="ФИО, таб. №, компания…" value="${esc(S.rt.q)}" oninput="S.rt.q=this.value;listRating()" style="width:300px">
    <select onchange="S.rt.f=this.value;listRating()">${[['', 'Все оценки'], ['good', 'Хорошие (4–5)'], ['mid', 'Средние (3)'], ['bad', 'Проблемные (1–2)'], ['none', 'Без оценки']].map(([v, t]) => `<option value="${v}" ${S.rt.f == v ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <select onchange="S.rt.who=this.value;listRating()">${[['all', 'Проживающие и выехавшие'], ['in', 'Только проживающие'], ['gone', 'Только выехавшие']].map(([v, t]) => `<option value="${v}" ${S.rt.who == v ? 'selected' : ''}>${t}</option>`).join('')}</select>
    <select onchange="S.rt.sort=this.value;listRating()">${[['desc', 'Сначала лучшие'], ['asc', 'Сначала худшие'], ['name', 'По фамилии'], ['upd', 'Недавно оценённые']].map(([v, t]) => `<option value="${v}" ${S.rt.sort == v ? 'selected' : ''}>${t}</option>`).join('')}</select>
  </div>
  <div class="hint-q">${uiTip('Нажмите на звёзды, чтобы поставить оценку. Комментарий — кнопкой справа. Оценка привязана к табельному номеру и сохраняется после выезда: при новом заселении низкий рейтинг будет виден.', 'Как работает рейтинг')}</div>
  <div id="res"></div>`;
  listRating();
}
function listRating() {
  const R = rts(), seen = new Set(), rows = [];
  DB.people.forEach((p) => {
    const k = rk(p);
    if (seen.has(k)) return;
    seen.add(k);
    rows.push({ k, p, r: R[k] || null, live: true });
  });
  Object.entries(R).forEach(([k, r]) => { if (!seen.has(k)) rows.push({ k, p: r, r, live: false }); });
  const rated = rows.filter((x) => x.r?.s);
  const avg = rated.length ? rated.reduce((s, x) => s + x.r.s, 0) / rated.length : 0;
  $('#rt-k').innerHTML = `<div class="kpis">
    <div class="kpi"><div class="l">Оценено</div><div class="v">${rated.length}</div><div class="s">из ${rows.length} человек</div></div>
    <div class="kpi a"><div class="l">Средняя оценка</div><div class="v">${avg ? avg.toFixed(1) : '—'}</div><div class="s">${stars(Math.round(avg))}</div></div>
    <div class="kpi g"><div class="l">Хорошие (4–5)</div><div class="v">${rated.filter((x) => x.r.s >= 4).length}</div></div>
    <div class="kpi r"><div class="l">Проблемные (1–2)</div><div class="v">${rated.filter((x) => x.r.s <= 2).length}</div></div>
  </div>`;
  const q = S.rt.q.trim().toLowerCase(), f = S.rt.f;
  const L = rows.filter((x) => {
    const s = x.r?.s || 0;
    if (S.rt.who == 'in' && !x.live) return false;
    if (S.rt.who == 'gone' && x.live) return false;
    if (f == 'good' && s < 4) return false;
    if (f == 'mid' && s != 3) return false;
    if (f == 'bad' && !(s && s <= 2)) return false;
    if (f == 'none' && s) return false;
    return !q || (nm(x.p) + ' ' + (x.p.emp || '') + ' ' + (x.p.comp || '') + ' ' + (x.p.dept || '')).toLowerCase().includes(q);
  });
  const by = { desc: (a, b) => (b.r?.s || 0) - (a.r?.s || 0), asc: (a, b) => (a.r?.s || 9) - (b.r?.s || 9), upd: (a, b) => (b.r?.upd || '').localeCompare(a.r?.upd || ''), name: () => 0 }[S.rt.sort];
  L.sort((a, b) => by(a, b) || (a.p.sur || '').localeCompare(b.p.sur || '', 'ru'));
  $('#res').innerHTML = `<h3>Список <span class="cnt">${L.length}</span></h3>` + tw(
    ['ФИО', 'Таб. №', 'Компания', 'Комната', 'Оценка', 'Комментарий', ['Обновлено', ''], ''],
    L.slice(0, 500).map((x) => `<tr${x.live ? ` class="k" onclick="openRoom('${x.p.key}')"` : ''}>
      <td><b>${esc(nm(x.p))}</b><div class="sub">${esc(x.p.dept || '')}</div></td><td>${esc(x.p.emp) || '<span class="mu">—</span>'}</td><td>${esc(x.p.comp)}</td>
      <td>${x.live ? kd(x.p.key) : '<span class="c n">выехал</span>'}</td>
      <td style="white-space:nowrap">${stars(x.r?.s, x.k)}${x.r?.s ? `<span class="rt-n">${x.r.s}</span>` : ''}</td>
      <td><div class="rt-note" title="${esc(x.r?.note || '')}">${esc(x.r?.note || '')}</div></td>
      <td class="mu">${x.r?.upd ? fd(x.r.upd) : ''}</td>
      <td class="act"><button class="b s" onclick="event.stopPropagation();rateNote('${qa(x.k)}')">${ico('edit', 'sm')}Комментарий</button></td></tr>`).join('') || noRows(8, 'Нет жильцов по этому фильтру'),
    L.length > 500 ? `Показаны первые 500 из ${L.length}` : ''
  );
}

// ───────── ДЕПАРТАМЕНТЫ ─────────
// Справочник департаментов. Разные написания одного департамента сайт объединяет сам (deptNorm) — при импорте и
// при открытии сайта. Здесь: фильтр «Не используются», отметка галочками, «Удалить» и «Объединить в…».
// Удалённые и объединённые названия запоминаются (DB.deptRules): повторный импорт ADR их не вернёт.
const DS = { f: 'all', q: '', sel: new Set() };
function deptStat() {
  const R = {}, P = {};
  Object.values(DB.rooms).forEach((r) => { if (r.dept) R[r.dept] = (R[r.dept] || 0) + 1; });
  DB.people.forEach((p) => { if (p.dept) P[p.dept] = (P[p.dept] || 0) + 1; });
  const all = deptList([...depts(), ...Object.keys(R), ...Object.keys(P)]).sort((a, b) => a.localeCompare(b, 'ru'));
  return { R, P, all };
}
function pDepts() {
  const { R, P, all } = deptStat(), q = DS.q.trim().toLowerCase();
  const unused = all.filter((d) => !R[d] && !P[d]);
  DS.sel = new Set([...DS.sel].filter((d) => all.includes(d)));
  const L = (DS.f === 'unused' ? unused : all).filter((d) => !q || d.toLowerCase().includes(q));
  const n = DS.sel.size, ed = canEdit();
  $('#main').innerHTML =
    `<div class="bar edit"><input id="nd" placeholder="Название нового департамента" style="width:320px" onkeydown="if(event.key==='Enter')addDept()">
    <button class="b p" onclick="addDept()">${ico('plus', 'sm')}Добавить</button><span class="sp"></span>
    <span class="mu">Всего: <b>${all.length}</b> ${uiTip('Разные написания одного департамента («Admin» и «ADMIN», «MMA» латиницей и «ММА» кириллицей, с запятыми и без) сайт объединяет сам — при импорте ADR и при открытии сайта. Пометки о сроках и о комнате («до 15», «12,12», «до завтра», «1 ключ») переносятся в комментарий жильца или комнаты — в выгрузке ADR они остаются на месте. Удалённые и объединённые здесь названия повторный импорт не вернёт.')}</span></div>
    <div class="bar dt-bar">${[['all', 'Все', all.length], ['unused', 'Не используются', unused.length]].map(([k, t, c]) => `<button class="pill ${DS.f === k ? 'on' : ''}" onclick="DS.f='${k}';pDepts()">${t}<span class="n">${c}</span></button>`).join('')}
      <input placeholder="Найти…" value="${esc(DS.q)}" oninput="DS.q=this.value;clearTimeout(window.dqT);window.dqT=setTimeout(()=>{pDepts();const x=document.querySelector('.dt-bar input');if(x){x.focus();x.setSelectionRange(x.value.length,x.value.length)}},250)" style="width:200px;margin-left:auto">
    </div>
    ${ed && n ? `<div class="bar dsel float"><span>Отмечено: <b>${n}</b></span>
      <button class="b" onclick="deptMergeAsk()">Объединить в…</button>
      <button class="b d" onclick="deptDelSel()">${ico('x', 'sm')}Удалить</button>
      <button class="b g" onclick="DS.sel.clear();pDepts()">Снять отметки</button></div>` : ''}` +
    tw([[ed ? `<input type="checkbox" title="Отметить все в списке" ${L.length && L.every((d) => DS.sel.has(d)) ? 'checked' : ''} onchange="deptSelAll(this.checked)">` : '', 'ck'], 'Департамент', ['Комнат', 'num'], ['Людей', 'num'], ''],
      L.map((d) => { const a = qa(d); return `<tr><td class="ck">${ed ? `<input type="checkbox" ${DS.sel.has(d) ? 'checked' : ''} onchange="deptSel(decodeURIComponent('${a}'),this.checked)">` : ''}</td><td><b>${esc(d)}</b></td><td class="num">${R[d] || 0}</td><td class="num">${P[d] || 0}</td>
      <td class="act"><button class="b s ro-ok" onclick="S.dashDept=decodeURIComponent('${a}');go('dashboard')" title="Показать на дашборде">Комнаты</button><button class="b s ic" title="Переименовать или объединить с другим" onclick="renameDept(decodeURIComponent('${a}'))">${ico('edit', 'sm')}</button><button class="b s d ic" title="Удалить" onclick="delDept(decodeURIComponent('${a}'))">${ico('x', 'sm')}</button></td></tr>`; }).join('') ||
        noRows(5, DS.f === 'unused' ? 'Все департаменты используются' : q ? 'Ничего не найдено' : 'Департаментов пока нет'));
}
function deptSel(d, on) { if (on) DS.sel.add(d); else DS.sel.delete(d); pDepts(); }
function deptSelAll(on) {
  const { R, P, all } = deptStat(), q = DS.q.trim().toLowerCase();
  (DS.f === 'unused' ? all.filter((d) => !R[d] && !P[d]) : all).filter((d) => !q || d.toLowerCase().includes(q)).forEach((d) => (on ? DS.sel.add(d) : DS.sel.delete(d)));
  pDepts();
}
function addDept() {
  const v = unmix($('#nd').value).replace(/\s+/g, ' ').trim();
  if (!v) return;
  const k = deptKey(v), R0 = deptRules();
  if (depts().some((d) => deptKey(d) === k)) return toast('Такой департамент уже есть: ' + depts().find((d) => deptKey(d) === k));
  DB.deptRules = { map: { ...(R0.map || {}) }, del: (R0.del || []).filter((x) => x !== k) };   // был удалён — снова разрешён
  if ((R0.map || {})[k]) delete DB.deptRules.map[k];
  DB.depts.push(v); log('Департамент', 'добавлен: ' + v); save(); toast('Добавлен'); pDepts();
}
// заменить департаменты L на «to» у комнат, жильцов, броней; запомнить правило
function deptApply(L, to) {
  const k = (d) => deptKey(d), keys = new Set(L.map(k)), R0 = deptRules(), map = { ...(R0.map || {}) };
  let del = new Set(R0.del || []), nr = 0, np = 0;
  if (to) { keys.forEach((x) => (map[x] = to)); map[k(to)] = to; del.delete(k(to)); }
  else keys.forEach((x) => { del.add(x); delete map[x]; });
  Object.values(DB.rooms).forEach((r) => { if (r.dept && keys.has(k(r.dept)) && r.dept !== to) { r.dept = to; nr++; } });
  DB.people.forEach((p) => { if (p.dept && keys.has(k(p.dept)) && p.dept !== to) { p.dept = to; np++; } });
  (DB.book || []).forEach((b) => { if (b.dept && keys.has(k(b.dept)) && b.dept !== to) b.dept = to; });
  DB.deptRules = { map, del: [...del] };
  DB.depts = deptList([...(DB.depts || []).filter((d) => !keys.has(k(d))), ...(to ? [to] : [])]);
  return { nr, np };
}
function delDept(d) { if (typeof d === "number") d = depts()[d]; DS.sel = new Set([d]); return deptDelSel(); }
async function deptDelSel() {
  const L = [...DS.sel];
  if (!L.length) return;
  const { R, P } = deptStat(), rc = L.reduce((s, d) => s + (R[d] || 0), 0), pc = L.reduce((s, d) => s + (P[d] || 0), 0);
  const ok = await uiDialog({
    title: L.length === 1 ? `Удалить «${esc(L[0])}»?` : `Удалить департаменты: ${L.length}?`,
    body: `${L.length > 1 ? `<p>${L.slice(0, 12).map(esc).join(', ')}${L.length > 12 ? ` и ещё ${L.length - 12}` : ''}</p>` : ''}
      ${rc || pc ? `<p>Указан у комнат: <b>${rc}</b>, людей: <b>${pc}</b> — у них департамент будет очищен.</p>` : '<p>Нигде не используется.</p>'}
      <p class="mu">Повторный импорт ADR это название не вернёт.</p>`,
    ok: 'Удалить', cancel: 'Отмена', danger: true,
  });
  if (!ok) return;
  deptApply(L, '');
  log('Департамент', `удалён${L.length > 1 ? 'ы' : ''}: ${L.join(', ')}` + (rc || pc ? ` (комнат: ${rc}, людей: ${pc})` : ''));
  DS.sel.clear(); save(); go('depts');
}
async function deptMergeAsk() {
  const L = [...DS.sel];
  if (!L.length) return;
  const { R, P } = deptStat(), best = L.slice().sort((a, b) => (R[b] || 0) + (P[b] || 0) - (R[a] || 0) - (P[a] || 0))[0];
  const ok = await uiDialog({
    title: 'Объединить в один департамент',
    body: `<p>Выбрано: ${L.map((d) => `<b>${esc(d)}</b> <span class="mu">(${R[d] || 0} комн., ${P[d] || 0} чел.)</span>`).join(', ')}.</p>
      <label class="fld"><span>Оставить название</span><input id="dm-to" list="dl-dm" value="${esc(best)}"></label>
      <datalist id="dl-dm">${[...new Set([...L, ...depts()])].map((d) => `<option value="${esc(d)}">`).join('')}</datalist>
      <p class="mu">Можно выбрать одно из отмеченных или написать новое. У всех комнат и людей департамент заменится на него; повторный импорт ADR будет сразу ставить это название.</p>`,
    ok: 'Объединить', cancel: 'Отмена',
  });
  if (!ok) return;
  deptMerge(L, ($('#dm-to') || {}).value || best);
}
function deptMerge(L, to0) {
  const to = unmix(String(to0 || '')).replace(/\s+/g, ' ').trim();
  if (!to) return toast('Укажите название');
  const { nr, np } = deptApply(L, to);
  log('Департамент', `объединены в «${to}»: ${L.filter((d) => d !== to).join(', ')} (комнат: ${nr}, людей: ${np})`);
  DS.sel.clear(); save(); go('depts');
  toast(`Объединено в «${to}»`);
}
async function renameDept(d) {
  if (typeof d === 'number') d = depts()[d];
  const v = unmix(prompt('Новое название (можно ввести существующее — департаменты объединятся):', d) || '').replace(/\s+/g, ' ').trim();
  if (!v || v === d) return;
  const ex = deptStat().all.find((x) => x !== d && deptKey(x) === deptKey(v)) || deptStat().all.find((x) => x !== d && x.toLowerCase() === v.toLowerCase());
  if (ex && !(await uiDialog({ title: 'Такой департамент уже есть', body: `<p>«${esc(ex)}» уже есть. Объединить «${esc(d)}» с ним?</p>`, ok: 'Объединить', cancel: 'Отмена' }))) return;
  if (ex) return deptMerge([d, ex], ex);
  const { nr, np } = deptApply([d], v);
  log('Департамент', `${d} → ${v} (комнат: ${nr}, людей: ${np})`); save(); go('depts');
}

// ───────── БРОНИ ─────────
const bk = () => DB.book || (DB.book = []);
const bOver = (b, f, t) => b.from <= t && b.to >= f;
function freeAt(key, f, t) {
  // свободных мест в комнате на период [f,t]
  const res = DB.people.filter(
    (p) => p.key == key && (!p.out || p.out >= f)
  ).length;
  const bs = bk().filter((b) => b.key == key && bOver(b, f, t)).length;
  return 2 - res - bs - uiBlk(DB.rooms[key]);
}
// брони комнаты, пересекающиеся с периодом [f,t]
const bookIn = (key, f, t) => bk().filter((b) => b.key == key && bOver(b, f, t)).sort((a, b) => a.from.localeCompare(b.from));
const fdy = (s) => (s ? s.split('-').reverse().join('.') : '—');
// предупреждение в форме заселения: какие брони уже есть на эту комнату
function bookWarn(key) {
  const t = today();
  return uiBookBox(DB, bk().filter((b) => b.key == key && b.to >= t).sort((a, b) => a.from.localeCompare(b.from)), freeAt(key, t, t) < 1);
}
function fromChip(b) {
  const d = diff(b.from);
  return d < 0
    ? `<span class="c r">опоздал ${-d}д</span>`
    : d == 0
    ? '<span class="c y">заезд сегодня</span>'
    : `<span class="c g">через ${d} дн.</span>`;
}
// компании для выбора: справочник Enclosement, жильцы, брони, справочник сотрудников
const coNames = () => [...new Set([...(DB.companies || []), ...DB.people.map((p) => p.comp), ...bk().map((b) => b.comp), ...(DB.staff || []).map((x) => x.c)]
  .map((c) => String(c || '').trim()).filter((c) => c && c.length < 80))].sort((a, b) => a.localeCompare(b, 'ru'));
const coDatalist = () => `<datalist id="co-l">${coNames().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`;
// брони на компанию: в каждой комнате — n мест (или все свободные на эти даты); комнаты без мест — в skip
function bookCoMake(keys, o, n) {
  const made = [], skip = [];
  keys.forEach((k) => {
    const fr = Math.max(0, freeAt(k, o.from, o.to)), q = n ? Math.min(n, fr) : fr;
    if (!q) return void skip.push(k);
    for (let i = 0; i < q; i++) made.push({ id: newId(), key: k, name: o.comp, sur: '', emp: '', comp: o.comp, dept: o.dept || DB.rooms[k]?.dept || '', shift: o.shift || '', from: o.from, to: o.to, co: true, by: me(), at: new Date().toISOString() });
    if (q < (n || 0)) skip.push(k);
  });
  return { made, skip };
}
function addBook(key) {
  // режим «На человека», но имени нет, а компания указана — это бронь на компанию (одно место)
  const coOnly = !S.bkCo && !$('#bn').value.trim() && !$('#bu').value.trim() && $('#bc').value.trim();
  if (S.bkCo || coOnly) {                       // бронь на компанию: без имени
    const o = { comp: $('#bc').value.trim(), dept: $('#bd').value.trim(), shift: $('#bs').value, from: $('#bf').value, to: $('#bt').value };
    if (!o.comp) return toast('Выберите компанию');
    if (!o.from || !o.to || o.to < o.from) return toast('Проверьте даты');
    const { made } = bookCoMake([key], o, coOnly ? 1 : +$('#bq').value || 1);
    if (!made.length) return toast(`В комнате ${kd(key)} на эти даты нет свободных мест`);
    bk().push(...made);
    log('Бронь', `${o.comp} (компания) → ${key}, мест: ${made.length}, ${o.from} — ${o.to}`);
    refresh();
    return toast(`Бронь на компанию: ${made.length} ${made.length === 1 ? 'место' : 'места'}` + (!coOnly && made.length < (+$('#bq')?.value || 1) ? ' — больше свободных мест нет' : ''));
  }
  const b = {
    id: newId(),
    key,
    name: $('#bn').value.trim(),
    sur: $('#bu').value.trim(),
    emp: $('#be').value.trim(),
    comp: $('#bc').value.trim(),
    dept: $('#bd').value.trim(),
    shift: $('#bs').value,
    from: $('#bf').value,
    to: $('#bt').value,
  };
  if (!b.name && !b.sur) return toast('Укажите имя');
  if (!b.from || !b.to || b.to < b.from) return toast('Проверьте даты');
  if (freeAt(key, b.from, b.to) < 1) {
    const R_ = DB.people.filter((p) => p.key == key && (!p.out || p.out >= b.from)), L = bookIn(key, b.from, b.to);
    return uiDialog({
      title: 'Нет мест на эти даты',
      body: `<p>В комнате <b>${key.replace('|', '-')}</b> с ${fdy(b.from)} по ${fdy(b.to)} все места заняты.</p>` +
        (R_.length ? `<div class="bkw bad"><div class="bkw-h">${ico('users', 'sm')}Живут (${R_.length})</div>${R_.map((p) => `<div class="bkw-i"><b>${esc(nm(p))}</b> <span class="mu">· выезд ${fdy(p.out)}</span></div>`).join('')}</div>` : '') +
        uiBookBox(DB, L, true, 'Брони'),
      ok: 'Понятно', cancel: '',
    });
  }
  b.by = me(); b.at = new Date().toISOString();
  bk().push(b);
  log('Бронь', `${nm(b)} → ${key}, ${b.from} — ${b.to}`);
  refresh();
  toast('Бронь создана');
}
function delBook(id) {
  DB.book = bk().filter((b) => b.id != id);
  refresh();
}
async function fillBook() {
  const emp = $('#be').value.trim();
  if (!emp) return;
  let p = findByEmp(emp);
  // нет в этом городке — среди жильцов других городков, как при заселении
  if (!p && window.sbCamp && sbCamp.ok()) {
    try { await uiXPeople(); } catch (er) {}
    p = (XC.L || []).find((x) => normEmp(x.emp) === normEmp(emp)) || null;
    if (!$('#bn')) return;
  }
  if (!p) return toast('Табельный № не найден — найдите по ФИО или заполните вручную');
  $('#bn').value = p.name || ''; $('#bu').value = p.sur || ''; $('#bc').value = p.comp || '';
  if (p.dept) $('#bd').value = p.dept;
  if (p.shift) $('#bs').value = p.shift;
  const rt = rOf(p);
  toast('Данные подставлены: ' + nm(p) + (rt && rt.s <= 2 ? ` · ⚠ рейтинг ${rt.s}/5` : ''));
  $('#bf').focus();
}

// заселение по брони: сначала окно подтверждения с выбором рейтинга
function checkInBook(id) {
  const b = bk().find((x) => x.id == id);
  if (!b) return;
  if (DB.people.filter((p) => p.key == b.key).length >= 2)
    return toast('Сейчас нет места — сначала выселите соседа');
  if (uiBlkFull(DB, b.key, b)) return toast(blkNo(b.key));
  S.bkRoom = S.open; // вернуться в карточку комнаты
  S.open = null;
  $('#md').innerHTML = `<div class="mh"><div><h2>Заселение по брони</h2><div class="mu">${esc(nm(b))}${b.emp ? ' · таб. № ' + esc(b.emp) : ''} → комната ${kd(b.key)} · до ${fd(b.to)}</div></div>
    <button class="b g ic x" onclick="checkInBookClose()">${ico('x')}</button></div>
    ${b.co ? `<div class="mu" style="margin-bottom:8px">Бронь на компанию — укажите, кто из её сотрудников заселяется.</div>
    <div class="row"><input id="bk-n" placeholder="Имя"><input id="bk-s" placeholder="Фамилия"><input id="bk-e" placeholder="Таб. №" style="max-width:110px"></div>` : ''}
    ${stayField('bk-st', b, DB)}
    ${rtField('bk-rt', rOf(b))}
    <div class="mf"><button class="b" onclick="checkInBookClose()">Отмена</button><button class="b p" onclick="checkInBookGo(${b.id})">${ico('check', 'sm')}Заселить</button></div>`;
  $('#ov').classList.add('on');
}
function checkInBookClose(done) {
  const k = S.bkRoom;
  S.bkRoom = null;
  closeM();
  if (k && DB.rooms[k]) openRoom(k, done ? 'res' : undefined);
}
async function checkInBookGo(id) {
  const b = bk().find((x) => x.id == id);
  if (!b) return checkInBookClose();
  if (DB.people.filter((p) => p.key == b.key).length >= 2) return toast('Сейчас нет места — сначала выселите соседа');
  if (uiBlkFull(DB, b.key, b)) return toast(blkNo(b.key));
  if (!(await uiRoomStOk(DB, b.key, nm(b)))) return;
  if (!bk().some((x) => x.id == id) || DB.people.filter((p) => p.key == b.key).length >= 2) return toast('Бронь или места изменились — откройте ещё раз');
  const p = { id: newId(), key: b.key, name: b.name, sur: b.sur, emp: b.emp, comp: b.comp, dept: b.dept, shift: b.shift, in: today(), out: b.to };
  if (b.co) {                                  // бронь на компанию: заселяется её сотрудник
    const v = (k) => ($('#' + k)?.value || '').trim();
    if (!v('bk-n') || !v('bk-s')) return toast('Укажите имя и фамилию сотрудника');
    Object.assign(p, { name: v('bk-n'), sur: v('bk-s'), emp: v('bk-e').replace(/\s+/g, '') });
  }
  const lv = uiLives(DB, p);                    // уже проживает — второй раз не заселяем
  if (lv) return uiDialog({ title: 'Уже проживает', ok: 'Понятно', cancel: '', body: `<p><b>${esc(nm(lv))}</b>${lv.emp ? ' · таб. № ' + esc(lv.emp) : ''} уже живёт в комнате <b>${kd(lv.key)}</b>. Чтобы перенести его сюда — «Переселить» в его карточке; бронь останется.</p>` });
  staySet(DB, p, stayRead('bk-st'));
  p.at = new Date().toISOString();
  DB.people.push(p);
  blkUsed(p.key, p);
  DB.book = bk().filter((x) => x.id != id);
  log('Заселение по брони', `${nm(p)}${b.co ? ' (' + nm(b) + ')' : ''} → ${b.key}, до ${b.to}`);
  const v = rtRead('bk-rt');
  if (rtSet(DB, p, v)) log('Рейтинг', `${nm(p)}: ${v.s}/5 (при заселении)`);
  save();
  go(S.page);
  checkInBookClose(true);
  toast('Заселён' + (v.s ? ` · оценка ${v.s}/5` : ''));
  uiXMove(p);
}
// Брони: на человека — строкой; на компанию (места без ФИО) — одна строка на компанию с числом комнат и мест,
// нажатие открывает окно с её комнатами. Галочки и массовая отмена — и в списке, и в окне компании.
const BS = { q: '', f: 'all', sel: new Set(), co: '', msel: new Set() };
const bkLate = (b) => diff(b.from) <= -2;                  // заезд прошёл 2+ дня назад, а бронь всё ещё висит
const bkCoK = (b) => String(b.comp || '').trim().toLowerCase() || '—';
const bkWord = (n, w1, w2, w5) => { const m = n % 100, k = n % 10; return m > 10 && m < 20 ? w5 : k === 1 ? w1 : k > 1 && k < 5 ? w2 : w5; };
// строки списка: группы компаний и личные брони, по дате заезда; поиск — по ФИО, компании, комнате
function bkRows() {
  const q = BS.q.trim(), G = new Map(), out = [];
  [...bk()].filter((b) => BS.f !== 'late' || bkLate(b)).sort((a, b) => a.from.localeCompare(b.from)).forEach((b) => {
    if (!b.co) { if (!q || uiFind(q, nm(b) + ' ' + (b.emp || '') + ' ' + (b.comp || '') + ' ' + kd(b.key) + ' ' + (b.dept || ''))) out.push({ b }); return; }
    const k = bkCoK(b);
    if (!G.has(k)) { const g = { k, comp: (b.comp || '').trim() || 'Без компании', L: [] }; G.set(k, g); out.push({ g }); }
    G.get(k).L.push(b);
  });
  return out.filter((r) => !r.g || !q || uiFind(q, r.g.comp + ' ' + r.g.L.map((b) => kd(b.key) + ' ' + (b.dept || '')).join(' ')));
}
const bkIds = (rows) => rows.flatMap((r) => (r.g ? r.g.L : [r.b]).map((b) => +b.id));
function bkSel(id, on) { if (on) BS.sel.add(+id); else BS.sel.delete(+id); pBook(); }
function bkSelG(k, on) { bk().filter((b) => b.co && bkCoK(b) === k).forEach((b) => (on ? BS.sel.add(+b.id) : BS.sel.delete(+b.id))); pBook(); }
function bkSelAll(on) { bkIds(bkRows()).forEach((id) => (on ? BS.sel.add(id) : BS.sel.delete(id))); pBook(); }
// отменить брони по списку id: окно подтверждения с компаниями и комнатами, запись в истории
async function bkCancel(ids) {
  const L = bk().filter((b) => ids.has(+b.id));
  if (!L.length) return false;
  const co = {};
  L.forEach((b) => { const c = b.co ? (b.comp || '').trim() || 'без компании' : nm(b); co[c] = (co[c] || 0) + 1; });
  const cs = Object.entries(co).sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} — ${n}`);
  const rooms = [...new Set(L.map((b) => kd(b.key)))];
  const ok = await uiDialog({ title: `Отменить брони: ${L.length} ${bkWord(L.length, 'место', 'места', 'мест')} в ${rooms.length} ${bkWord(rooms.length, 'комнате', 'комнатах', 'комнатах')}?`, danger: true, ok: 'Отменить брони', cancel: 'Не отменять',
    body: `<p>${cs.slice(0, 15).map(esc).join('<br>')}${cs.length > 15 ? '<br>…' : ''}</p><p class="mu">Комнаты: ${esc(rooms.slice(0, 40).join(', '))}${rooms.length > 40 ? '…' : ''}</p>` });
  if (!ok) return false;
  DB.book = bk().filter((b) => !ids.has(+b.id));
  ids.forEach((id) => BS.sel.delete(id));
  log('Отмена брони', `${L.length} шт.: ${cs.join(', ')}`);
  save();
  toast('Отменено броней: ' + L.length);
  return true;
}
async function bkDelSel() { if (await bkCancel(new Set(BS.sel))) pBook(); }
function pBook() {
  const all = bk(), R = bkRows(), ids = bkIds(R), ed = canEdit();
  BS.sel = new Set([...BS.sel].filter((id) => all.some((b) => +b.id === id)));
  const late = all.filter(bkLate).length;
  const n = BS.sel.size, ck = (on, h) => (ed ? `<input type="checkbox" ${on ? 'checked' : ''} onchange="${h}">` : '');
  $('#main').innerHTML =
    `<details class="card edit bk-new"${S.bkForm ? ' open' : ''} ontoggle="S.bkForm=this.open"><summary class="b p">${ico('plus', 'sm')}Бронь на компанию</summary><h4>${ico('cal', 'sm')}Забронировать комнаты за компанией ${uiTip('Одна комната или несколько: «101-127» — все комнаты с 101 по 127, через запятую — «101-110, 115». В каждой комнате бронируются свободные на эти даты места (все или по одному). Бронь на одного человека — в карточке комнаты, вкладка «Брони».')}</h4>
    <div class="grid3">${fld('Блок', `<select id="mb-b">${opts(BL(), S.blk)}</select>`)}${fld('Комнаты', '<input id="mb-r" placeholder="101 или 101-127">')}
      ${fld('Компания', `<input id="mb-c" list="co-l" autocomplete="off">${coDatalist()}`)}
      ${fld('Мест в комнате', '<select id="mb-q"><option value="0">Все свободные</option><option value="1">1</option></select>')}
      ${fld('Вахта', `<select id="mb-s">${opts(['A', 'B'], '', 'Не указана')}</select>`)}${fld('Департамент', `<input id="mb-d" list="mb-dl" placeholder="как у комнаты"><datalist id="mb-dl">${depts().map((d) => `<option value="${esc(d)}">`).join('')}</datalist>`)}
      ${fld('С', `<input id="mb-f" type="date" value="${today()}">`)}${fld('По', `<input id="mb-t" type="date" value="${addDays(today(), 15)}">`)}</div>
    <div class="mf"><button class="b p" onclick="bookMany()">${ico('cal', 'sm')}Забронировать</button></div></details>` +
    `<div class="hint-q">${uiTip('Бронь на одного человека или на компанию в одной комнате — в карточке комнаты (вкладка «Брони»). Брони за компанией собраны в одну строку — нажмите на неё, чтобы увидеть комнаты.', 'Бронь одной комнаты')}</div>` +
    `<div class="bar dt-bar">${[['all', 'Все', all.length], ['late', 'Просроченные', late]].map(([k, t, c]) => `<button class="pill ro-ok ${BS.f === k ? 'on' : ''}${k === 'late' && c ? ' late' : ''}" onclick="BS.f='${k}';pBook()" title="${k === 'late' ? 'Дата заезда прошла 2 и более дней назад, а по брони никто не заселился' : ''}">${t}<span class="n">${c}</span></button>`).join('')}
      ${BS.q.trim() ? `<span class="mu">найдено <b>${ids.length}</b></span>` : ''}
      <input id="bk-q" class="ro-ok" placeholder="Найти: ФИО, компания, комната…" value="${esc(BS.q)}" oninput="BS.q=this.value;clearTimeout(window.bqT);window.bqT=setTimeout(()=>{pBook();const x=$('#bk-q');if(x){x.focus();x.setSelectionRange(x.value.length,x.value.length)}},250)" style="width:260px;margin-left:auto"></div>
    ${ed && n ? `<div class="bar dsel float"><span>Отмечено: <b>${n}</b></span>
      <button class="b d" onclick="bkDelSel()">${ico('x', 'sm')}Отменить брони</button>
      <button class="b g" onclick="BS.sel.clear();pBook()">Снять отметки</button></div>` : ''}` +
    tw([[ed ? `<input type="checkbox" title="Отметить все в списке" ${ids.length && ids.every((id) => BS.sel.has(id)) ? 'checked' : ''} onchange="bkSelAll(this.checked)">` : '', 'ck'], 'ФИО / компания', 'Таб. №', 'Комната', 'Вахта', 'Период', 'Заезд', ''],
      R.map(({ b, g }) => {
        if (g) {
          const rooms = [...new Set(g.L.map((x) => x.key))], gi = g.L.map((x) => +x.id), on = gi.every((id) => BS.sel.has(id)), part = !on && gi.some((id) => BS.sel.has(id));
          const f = g.L.reduce((m, x) => (x.from < m ? x.from : m), g.L[0].from), t = g.L.reduce((m, x) => (x.to > m ? x.to : m), g.L[0].to);
          const a = qa(g.k);
          return `<tr class="k bk-g${on ? ' sel' : ''}" onclick="bkCo(decodeURIComponent('${a}'))" title="Открыть комнаты компании"><td class="ck" onclick="event.stopPropagation()">${ck(on, `bkSelG(decodeURIComponent('${a}'),this.checked)`)}${part ? '<span class="mu" title="Отмечена часть комнат">◐</span>' : ''}</td>
            <td><b>${esc(g.comp)}</b><div class="sub">бронь на компанию</div></td><td><span class="mu">—</span></td>
            <td><b>${rooms.length}</b> ${bkWord(rooms.length, 'комната', 'комнаты', 'комнат')} · ${g.L.length} ${bkWord(g.L.length, 'место', 'места', 'мест')}</td><td></td>
            <td>${fd(f)} → ${fd(t)}</td><td>${fromChip({ from: f })}${g.L.some(bkLate) && BS.f !== 'late' ? ` <span class="c r" title="Есть места, по которым никто не заехал 2+ дня">просрочено: ${g.L.filter(bkLate).length}</span>` : ''}</td><td class="act"><button class="b s ro-ok" onclick="event.stopPropagation();bkCo(decodeURIComponent('${a}'))">Комнаты ${ico('right', 'sm')}</button></td></tr>`;
        }
        return `<tr class="k${BS.sel.has(+b.id) ? ' sel' : ''}" onclick="openRoom('${b.key}','book')"><td class="ck" onclick="event.stopPropagation()">${ck(BS.sel.has(+b.id), `bkSel(${b.id},this.checked)`)}</td><td><b>${esc(nm(b))}</b><div class="sub">${esc(b.comp || '')}</div></td><td>${esc(b.emp) || '<span class="mu">—</span>'}</td>
        <td>${kd(b.key)}</td><td>${shB(b.shift)}</td><td>${fd(b.from)} → ${fd(b.to)}</td><td>${fromChip(b)}</td>
        <td class="act"><button class="b s p" onclick="event.stopPropagation();checkInBook(${b.id})">Заселить</button><button class="b s d ic" title="Удалить" onclick="event.stopPropagation();if(confirm('Удалить бронь?'))delBook(${b.id})">${ico('x', 'sm')}</button></td></tr>`;
      }).join('') || noRows(8, BS.q.trim() ? 'Ничего не найдено' : BS.f === 'late' ? 'Просроченных броней нет' : 'Броней нет'));
}
// окно брони компании: комнаты с местами и датами; отметка комнат, отмена отмеченных, переход в комнату
function bkCo(k, keep) {
  const L = bk().filter((b) => b.co && bkCoK(b) === k);
  if (!L.length) { closeM(); return pBook(); }
  if (BS.co !== k || !keep) { BS.co = k; BS.msel = new Set(); }
  const R = {}, ed = canEdit();
  L.forEach((b) => (R[b.key] ||= []).push(b));
  const keys = Object.keys(R).sort((a, b) => kd(a).localeCompare(kd(b), 'ru', { numeric: true }));
  BS.msel = new Set([...BS.msel].filter((x) => R[x]));
  const n = BS.msel.size, places = keys.filter((x) => BS.msel.has(x)).reduce((s, x) => s + R[x].length, 0);
  const a = qa(k), comp = (L[0].comp || '').trim() || 'Без компании';
  const per = (x) => { const f = [...new Set(x.map((b) => fd(b.from) + ' → ' + fd(b.to)))]; return f.join(', '); };
  $('#md').innerHTML = `<div class="mh"><div><h2>${esc(comp)}</h2><div class="mu">Бронь на компанию: ${keys.length} ${bkWord(keys.length, 'комната', 'комнаты', 'комнат')} · ${L.length} ${bkWord(L.length, 'место', 'места', 'мест')}</div></div>
    <button class="b g ic x" onclick="closeM()">${ico('x')}</button></div>
    ${ed ? `<div class="bar dsel" style="margin:0 0 10px"><span class="mu">${n ? `Отмечено комнат: <b>${n}</b> (${places} ${bkWord(places, 'место', 'места', 'мест')})` : 'Отметьте комнаты — или действия применятся ко всем'}</span>
      <button class="b" onclick="bkCoDates()">${ico('cal', 'sm')}Изменить даты</button>
      <button class="b" onclick="bkCoList()">${ico('users', 'sm')}Заселить по списку</button>
      <button class="b d" ${n ? '' : 'disabled'} onclick="bkCoDel()">${ico('x', 'sm')}Отменить бронь</button>
      ${n ? `<button class="b g" onclick="BS.msel.clear();bkCo(BS.co,1)">Снять отметки</button>` : ''}</div>` : ''}
    <div class="bk-co-l">${tw([[ed ? `<input type="checkbox" title="Отметить все комнаты" ${n === keys.length ? 'checked' : ''} onchange="bkCoSelAll(this.checked)">` : '', 'ck'], 'Комната', 'Мест', 'Период', 'Заезд', ''],
      keys.map((x) => `<tr class="${BS.msel.has(x) ? 'sel' : ''}"><td class="ck">${ed ? `<input type="checkbox" ${BS.msel.has(x) ? 'checked' : ''} onchange="bkCoSel('${x}',this.checked)">` : ''}</td>
        <td><b>${kd(x)}</b>${R[x][0].dept ? `<div class="sub">${esc(R[x][0].dept)}</div>` : ''}</td><td>${R[x].length}</td><td>${per(R[x])}</td><td>${fromChip(R[x][0])}</td>
        <td class="act"><button class="b s ro-ok" onclick="closeM();openRoom('${x}','book')">Открыть ${ico('right', 'sm')}</button></td></tr>`).join(''))}</div>
    <div class="mf"><button class="b" onclick="closeM()">Закрыть</button></div>`;
  $('#ov').classList.add('on');
}
function bkCoSel(x, on) { if (on) BS.msel.add(x); else BS.msel.delete(x); bkCo(BS.co, 1); }
function bkCoSelAll(on) { BS.msel = new Set(on ? bk().filter((b) => b.co && bkCoK(b) === BS.co).map((b) => b.key) : []); bkCo(BS.co, 1); }
// брони компании, с которыми работаем: отмеченные комнаты, а если ничего не отмечено — все
const bkCoWork = () => { const L = bk().filter((b) => b.co && bkCoK(b) === BS.co); return BS.msel.size ? L.filter((b) => BS.msel.has(b.key)) : L; };
// изменить даты: свободные места проверяются без учёта самих меняемых броней
async function bkCoDates() {
  const L = bkCoWork();
  if (!L.length) return;
  const f0 = L.reduce((m, b) => (b.from < m ? b.from : m), L[0].from), t0 = L.reduce((m, b) => (b.to > m ? b.to : m), L[0].to);
  const rooms = [...new Set(L.map((b) => b.key))];
  const ok = await uiDialog({ title: `Изменить даты: ${rooms.length} ${bkWord(rooms.length, 'комната', 'комнаты', 'комнат')}, ${L.length} ${bkWord(L.length, 'место', 'места', 'мест')}`, ok: 'Изменить',
    body: `<div class="grid2">${fld('С', `<input type="date" id="bkd-f" value="${f0}">`)}${fld('По', `<input type="date" id="bkd-t" value="${t0}">`)}</div><p class="mu" style="margin-top:8px">Сайт проверит, что в каждой комнате на новые даты хватает свободных мест.</p>` });
  if (!ok) return;
  const f = uiDialog.vals['bkd-f'], t = uiDialog.vals['bkd-t'];
  if (!f || !t || t < f) return toast('Проверьте даты');
  const ex = new Set(L.map((b) => +b.id)), bad = [];
  rooms.forEach((k) => {
    const need = L.filter((b) => b.key === k).length;
    const res = DB.people.filter((p) => p.key == k && (!p.out || p.out >= f)).length;
    const bs = bk().filter((b) => b.key == k && !ex.has(+b.id) && bOver(b, f, t)).length;
    if (2 - res - bs < need) bad.push(k);
  });
  let go2 = L;
  if (bad.length) {
    go2 = L.filter((b) => !bad.includes(b.key));
    const ok2 = await uiDialog({ title: 'Не везде хватает мест', ok: go2.length ? `Изменить в остальных (${go2.length})` : 'Понятно', cancel: go2.length ? 'Не менять' : '',
      body: `<p>На ${fdy(f)} — ${fdy(t)} в этих комнатах уже живут или забронировали другие:</p><p><b>${esc(bad.map(kd).join(', '))}</b></p>` });
    if (!ok2 || !go2.length) return;
  }
  go2.forEach((b) => { b.from = f; b.to = t; });
  log('Бронь: даты', `${(L[0].comp || '').trim()} — ${go2.length} мест в ${new Set(go2.map((b) => b.key)).size} комн.: ${f} — ${t}`);
  save(); if (S.page === 'book') pBook(); bkCo(BS.co, 1);
  toast(`Даты изменены: ${go2.length} ${bkWord(go2.length, 'место', 'места', 'мест')}`);
}
// строка списка → человек: таб. № (цифры) и ФИО «Фамилия Имя Отчество»; по таб. № данные берутся из справочника
function bkParse(line) {
  const parts = line.split(/[\t;,]+|\s{2,}/).map((x) => x.trim()).filter(Boolean);
  let emp = '', words = [];
  (parts.length > 1 ? parts : line.split(/\s+/)).forEach((x) => { if (!emp && /^\d{3,}$/.test(x.replace(/\s/g, ''))) emp = x.replace(/\s/g, ''); else words.push(...x.split(/\s+/)); });
  words = words.filter((w) => !/^\d+[.)]?$/.test(w));            // номер строки «1.» — не часть имени
  const f = (emp && findByEmp(emp)) || (words.length > 1 && findByName(words.join(' ')));
  if (f && (f.name || f.sur)) return { emp: emp || f.emp || '', name: f.name || '', sur: f.sur || '', dept: f.dept || '', found: true };
  if (!words.length) return null;
  return { emp, sur: words[0], name: words.slice(1).join(' '), dept: '' };
}
const bkLive = (x) => DB.people.find((p) => (normEmp(x.emp) && normEmp(p.emp) === normEmp(x.emp)) || (!normEmp(x.emp) && uiXSame(p, x)));
async function bkCoList() {
  const L = bkCoWork().sort((a, b) => kd(a.key).localeCompare(kd(b.key), 'ru', { numeric: true }) || a.from.localeCompare(b.from));
  if (!L.length) return;
  const ok = await uiDialog({ title: 'Заселить по списку', ok: 'Дальше',
    body: `<p class="mu">Вставьте список из Excel: по человеку в строке — таб. № и/или ФИО (Фамилия Имя). Люди займут свободные места брони${BS.msel.size ? ' в отмеченных комнатах' : ''} по порядку комнат.</p>
      <textarea id="bkl-t" rows="10" style="width:100%;margin-top:8px;font:inherit" placeholder="12345 Иванов Иван&#10;Петров Пётр"></textarea>` });
  if (!ok) return;
  const txt = (uiDialog.vals['bkl-t'] || '').trim();
  const P = txt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map(bkParse).filter(Boolean);
  if (!P.length) return toast('Список пуст');
  const cnt = {}, plan = [], skip = [], here = [];
  const slots = L.filter((b) => !uiRoomSt(DB.rooms[b.key]));
  const notReady = [...new Set(L.filter((b) => uiRoomSt(DB.rooms[b.key])).map((b) => kd(b.key)))];
  let i = 0;
  P.forEach((x) => {
    const lv = bkLive(x);
    if (lv) return void here.push(`${nm(x)} — уже живёт в ${kd(lv.key)}`);
    while (i < slots.length && (cnt[slots[i].key] ?? (cnt[slots[i].key] = DB.people.filter((p) => p.key === slots[i].key).length + uiBlk(DB.rooms[slots[i].key]))) >= 2) i++;
    if (i >= slots.length) return void skip.push(nm(x));
    const b = slots[i++]; cnt[b.key]++;
    plan.push({ x, b });
  });
  if (!plan.length) return uiDialog({ title: 'Некого заселить', ok: 'Понятно', cancel: '', body: `<p>${[...here, ...skip.map((s) => s + ' — нет свободного места')].map(esc).join('<br>')}</p>` });
  const ok2 = await uiDialog({ title: `Заселить ${plan.length} ${bkWord(plan.length, 'человека', 'человек', 'человек')}?`, ok: 'Заселить',
    body: `<div class="tw" style="max-height:45vh;overflow:auto"><table><thead><tr><th>Кто</th><th>Таб. №</th><th>Комната</th><th>До</th></tr></thead><tbody>${plan.map(({ x, b }) => `<tr><td>${esc(nm(x))}${x.found ? '' : x.emp ? ' <span class="c y" title="Таб. № нет в справочнике — ФИО из списка">не в справочнике</span>' : ''}</td><td>${esc(x.emp) || '—'}</td><td>${kd(b.key)}</td><td>${fd(b.to)}</td></tr>`).join('')}</tbody></table></div>` +
      (here.length ? `<p class="mu" style="margin-top:8px">Пропущены — уже живут здесь: ${esc(here.join('; '))}</p>` : '') +
      (skip.length ? `<div class="bkw bad"><div class="bkw-h">${ico('alert', 'sm')}Не хватило мест (${skip.length})</div><div class="bkw-i">${esc(skip.join(', '))}</div></div>` : '') +
      (notReady.length ? `<p class="mu">Не готовы к заселению, пропущены: ${esc(notReady.join(', '))}</p>` : '') });
  if (!ok2) return;
  const made = [], at = new Date().toISOString();
  plan.forEach(({ x, b }) => {
    const p = { id: newId(), key: b.key, name: x.name, sur: x.sur, emp: x.emp, comp: b.comp, dept: x.dept || b.dept || '', shift: b.shift || '', in: today(), out: b.to, at };
    const pr = profGet(DB, p); if (pr?.rot) p.rot = pr.rot; if (pr?.wk) p.wk = pr.wk;
    DB.people.push(p); made.push(p);
  });
  const used = new Set(plan.map(({ b }) => +b.id));
  DB.book = bk().filter((b) => !used.has(+b.id));
  log('Заселение по брони (списком)', `${(L[0].comp || '').trim()}: ${made.length} чел. — ${made.map((p) => nm(p) + ' → ' + kd(p.key)).join(', ')}`);
  save(); BS.msel.clear();
  if (S.page === 'book') pBook(); bkCo(BS.co, 1);
  toast(`Заселено: ${made.length}`);
  for (const p of made) await uiXMove(p);                     // кто ещё числится в другом городке — сообщение туда
}
async function bkCoDel() {
  const ids = new Set(bk().filter((b) => b.co && bkCoK(b) === BS.co && BS.msel.has(b.key)).map((b) => +b.id));
  if (!(await bkCancel(ids))) return;
  BS.msel.clear();
  if (S.page === 'book') pBook();
  bkCo(BS.co, 1);
}

async function bookMany() {
  const b = $('#mb-b').value, { keys, miss, bad } = roomsOf(b, $('#mb-r').value), n = +$('#mb-q').value;
  const o = { comp: $('#mb-c').value.trim(), dept: $('#mb-d').value.trim(), shift: $('#mb-s').value, from: $('#mb-f').value, to: $('#mb-t').value };
  if (bad.length) return toast('Не понял: ' + bad.join(', ') + '. Пример: 101-127, 130');
  if (!keys.length) return toast(miss.length ? `В блоке ${b} нет комнат ${miss.join(', ')}` : 'Укажите комнаты, например 101-127');
  if (!o.comp) return toast('Выберите компанию');
  if (!o.from || !o.to || o.to < o.from) return toast('Проверьте даты');
  const { made, skip } = bookCoMake(keys, o, n), rooms = [...new Set(made.map((x) => x.key))];
  if (!made.length) return uiDialog({ title: 'Свободных мест нет', body: `<p>В комнатах ${esc(roomsTxt(keys))} блока ${esc(b)} с ${fdy(o.from)} по ${fdy(o.to)} свободных мест нет.</p>`, ok: 'Понятно', cancel: '' });
  const ok = await uiDialog({
    title: `Забронировать ${made.length} ${made.length === 1 ? 'место' : 'мест'} за «${esc(o.comp)}»?`, ok: 'Забронировать',
    body: `<p>Блок <b>${esc(b)}</b>, комнаты: ${esc(roomsTxt(rooms))} · с ${fdy(o.from)} по ${fdy(o.to)}.</p>` +
      (skip.length ? `<div class="bkw bad"><div class="bkw-h">${ico('alert', 'sm')}Нет ${n ? 'нужного числа ' : ''}свободных мест на эти даты (${skip.length})</div><div class="bkw-i">${esc(roomsTxt(skip))}</div></div>` : '') +
      (miss.length ? `<p class="mu">Нет в блоке: ${miss.join(', ')}.</p>` : ''),
  });
  if (!ok) return;
  bk().push(...made);
  log('Бронь', `${o.comp} (компания) → ${b}: ${roomsTxt(rooms)}, мест: ${made.length}, ${o.from} — ${o.to}`);
  save(); pBook();
  toast(`Забронировано мест: ${made.length} в ${rooms.length} комн.`);
}

// ───────── ЗАКРЕПЛЕНИЯ ─────────
function pAssign() {
  S.aq = S.aq || ''; S.ae = S.ae || ''; S.af = S.af || { s: '', b: '', d: '', st: '' }; S.alim = 300;
  $('#main').innerHTML = `<div class="cards2 edit">
  <div class="card"><h4>${ico('link', 'sm')}Закрепить за человеком</h4><div class="mu">Введите табельный номер и нажмите Enter — имя подставится само. Нет таб. № — найдите по ФИО.</div>
    ${nameFinder('pa')}
    <div class="grid3">
      ${fld('Таб. №', `<input id="pe" placeholder="Enter — найти" onkeydown="if(event.key==='Enter')fillAsg('p')">`)}
      ${fld('Имя', '<input id="pn">')}${fld('Фамилия', '<input id="pu">')}
      ${fld('Блок', `<select id="pb">${opts(BL())}</select>`)}${fld('Комната', '<input id="pr" placeholder="Например, 101">')}${fld('Вахта', `<select id="ps">${opts(['A', 'B'])}</select>`)}
    </div><div class="mf"><button class="b p" onclick="gPers()">Закрепить</button></div></div>
  <div class="card"><h4>${ico('tag', 'sm')}Закрепить комнату за департаментом</h4><div class="mu">Одна комната или несколько: «101-127» — все комнаты с 101 по 127, через запятую — «101-110, 115, 201-227».</div>
    <div class="grid3">
      ${fld('Блок', `<select id="gb">${opts(BL())}</select>`)}${fld('Комнаты', '<input id="gr" placeholder="101 или 101-127">')}
      ${fld('Департамент', `<input id="gd" list="dl2"><datalist id="dl2">${depts().map((d) => `<option value="${esc(d)}">`).join('')}</datalist>`)}
    </div><div class="mf"><button class="b p" onclick="gDept()">Закрепить</button></div></div>
  </div>
  <div id="a-chk"></div>
  <h3>Найти закрепление</h3>
  <div class="bar">
    <div class="srch" style="margin:0;flex:0 1 220px">${ico('search', 'sm')}<input id="ae2" placeholder="Табельный номер" value="${esc(S.ae)}" oninput="S.ae=this.value;S.alim=300;listA()" inputmode="numeric"></div>
    <input id="aq" placeholder="Имя, комната, вахта…" value="${esc(S.aq)}" oninput="S.aq=this.value;S.alim=300;listA()" style="width:240px">
    ${aSel('s', opts(['A', 'B'], S.af.s, 'Любая вахта'))}
    ${aSel('b', opts(BL(), S.af.b, 'Все блоки'))}
    ${aSel('d', opts(depts(), S.af.d, 'Все департаменты'), ' style="max-width:240px"')}
    ${aSel('st', ASG_ST.map(([v, t]) => `<option value="${v}" ${S.af.st == v ? 'selected' : ''}>${t}</option>`).join(''))}
  </div>
  <div id="emp-hit"></div><div id="res"></div>`;
  asgChkDraw();
  listA();
}
// комнаты блока по записи «101-127, 130, 201-205»: { keys — есть в блоке, miss — таких номеров в блоке нет, bad — непонятные части }
function roomsOf(b, txt) {
  const keys = [], miss = [], bad = [], seen = new Set();
  String(txt || '').replace(/\s*[-–—]\s*/g, '-').split(/[,;\s]+/).filter(Boolean).forEach((part) => {
    const m = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(part);
    if (!m) return void bad.push(part);
    const a = +m[1], z = m[2] != null ? +m[2] : a;
    if (z < a || z - a > 500) return void bad.push(part);
    for (let n = a; n <= z; n++) {
      const k = b + '|' + n;
      if (seen.has(k)) continue;
      seen.add(k);
      if (DB.rooms[k]) keys.push(k); else if (m[2] == null) miss.push(n);   // в диапазоне пропуски номеров — не ошибка
    }
  });
  return { keys, miss, bad };
}
const roomsTxt = (L) => L.map((k) => DB.rooms[k]?.n ?? k.split('|')[1]).join(', ');
// закрепить за департаментом одну комнату или диапазон («101-127, 130»)
async function gDept() {
  const b = $('#gb').value, d = $('#gd').value.trim(), { keys, miss, bad } = roomsOf(b, $('#gr').value);
  if (bad.length) return toast('Не понял: ' + bad.join(', ') + '. Пример: 101-127, 130');
  if (!keys.length) return toast(miss.length ? `В блоке ${b} нет комнат ${miss.join(', ')}` : 'Укажите комнату или диапазон, например 101-127');
  const other = keys.filter((k) => DB.rooms[k].dept && DB.rooms[k].dept !== d);
  if (keys.length > 1 || other.length) {
    const ok = await uiDialog({
      title: `Закрепить ${keys.length} ${keys.length === 1 ? 'комнату' : 'комнат'} за департаментом?`, ok: 'Закрепить',
      body: `<p>Блок <b>${esc(b)}</b>: ${esc(roomsTxt(keys))} → <b>${esc(d || 'без департамента')}</b>.</p>` +
        (other.length ? `<div class="bkw bad"><div class="bkw-h">${ico('alert', 'sm')}Уже за другим департаментом — будут перезаписаны (${other.length})</div>${other.map((k) => `<div class="bkw-i"><b>${kd(k)}</b> <span class="mu">· ${esc(DB.rooms[k].dept)}</span></div>`).join('')}</div>` : '') +
        (miss.length ? `<p class="mu">Нет в блоке: ${miss.join(', ')} — пропущены.</p>` : ''),
    });
    if (!ok) return;
  }
  keys.forEach((k) => (DB.rooms[k].dept = d));
  log('Закрепление', keys.length === 1 ? `${keys[0]} → ${d}` : `${b}: ${roomsTxt(keys)} → ${d} (${keys.length} комнат)`);
  save();
  toast(`Готово: ${keys.length === 1 ? kd(keys[0]) : keys.length + ' комнат'} → ${d || 'без департамента'}` + (miss.length ? `. Нет в блоке: ${miss.join(', ')}` : ''));
}
function gPers() {
  const k = $('#pb').value + '|' + $('#pr').value.trim();
  if (!DB.rooms[k]) return toast('Комната не найдена');
  const a = {
    id: newId(),
    key: k,
    shift: $('#ps').value,
    name: $('#pn').value.trim(),
    sur: $('#pu').value.trim(),
    emp: $('#pe').value.trim(),
  };
  if (!a.name && !a.sur) return toast('Укажите имя или найдите по табельному №');
  if (!a.emp) delete a.emp;
  DB.assign.push(a);
  log('Закрепление', `${nm(a)} → ${k} (${a.shift})`);
  save();
  toast('Готово');
  ['pe', 'pn', 'pu', 'pr'].forEach((id) => ($('#' + id).value = ''));
  listA();
}
// ───────── страница «Закрепления»: фильтры, где живёт сейчас, перенос, сверка с файлом «Закрепления» ─────────
const aSel = (k, html, st = '') => `<select onchange="S.af.${k}=this.value;S.alim=300;listA()"${st}>${html}</select>`;
const ASG_ST = [['', 'Любой статус'], ['own', 'Живёт в своей комнате'], ['other', 'Живёт в другой комнате'], ['none', 'Не проживает'], ['noemp', 'Нет таб. №'], ['dup', 'Дубли'], ['over', 'Сверх мест в комнате']];
// где сейчас живёт закреплённый: по таб. №, иначе по имени (своя комната — в первую очередь)
function asgLiveIx() {
  const byE = new Map(), byN = new Map();
  DB.people.forEach((p) => {
    const e = normEmp(p.emp); if (e && !byE.has(e)) byE.set(e, p);
    const k = nmK(nm(p)); if (k) { if (!byN.has(k)) byN.set(k, []); byN.get(k).push(p); }
  });
  return (a) => {
    const e = normEmp(a.emp);
    let p = e ? byE.get(e) : null;
    if (!p) {
      const L = (byN.get(nmK(nm(a))) || []).filter((x) => !e || !x.emp || normEmp(x.emp) === e);
      p = L.find((x) => x.key === a.key) || (L.length && !isCompanySlot(a) ? L[0] : null);
    }
    return p || null;
  };
}
// закрепления по текущим фильтрам страницы (список на экране и выгрузка в Excel)
function asgRows() {
  const q = S.aq.trim().toLowerCase(), e = normEmp(S.ae), F = S.af, cnt = {}, cap = {};
  DB.assign.forEach((a) => {
    const c = a.shift + nm(a).toLowerCase();
    cnt[c] = (cnt[c] || 0) + 1;
    if (!isCompanySlot(a)) cap[a.key + '|' + a.shift] = (cap[a.key + '|' + a.shift] || 0) + 1;
  });
  const NI = nameIdx(), live = asgLiveIx();
  const st = (a, p) => (p ? (p.key === a.key ? 'own' : 'other') : 'none');
  const L = DB.assign
    .map((a) => { const p = live(a); return { a, emp: asgEmp(a, NI), p, s: st(a, p), dup: cnt[a.shift + nm(a).toLowerCase()] > 1, over: cap[a.key + '|' + a.shift] > 2 }; })
    .filter(({ a, emp, s, dup, over }) =>
      (!e || normEmp(emp).includes(e)) &&
      (!F.s || a.shift == F.s) && (!F.b || a.key.split('|')[0] == F.b) && (!F.d || DB.rooms[a.key]?.dept == F.d) &&
      (!F.st || (F.st == 'noemp' ? !emp : F.st == 'dup' ? dup : F.st == 'over' ? over : s == F.st)) &&
      (!q || (nm(a) + ' ' + a.key + ' ' + kd(a.key) + ' ' + a.shift + ' ' + emp).toLowerCase().includes(q)));
  return { L, cnt, e };
}
function listA() {
  if (!$('#res')) return;
  const { L, cnt, e } = asgRows();
  // карточка найденного по табельному: где живёт сейчас и что за ним закреплено
  let hit = '';
  if (e) {
    const p = DB.people.find((x) => normEmp(x.emp) === e) || bk().find((x) => normEmp(x.emp) === e);
    const mine = L.filter((x) => normEmp(x.emp) === e);
    if (p) {
      const lv = DB.people.includes(p);
      hit = `<div class="card acc tight"><div class="row" style="margin:0"><b>${esc(nm(p))}</b><span class="mu">таб. № ${esc(p.emp)}${p.comp ? ' · ' + esc(p.comp) : ''}${p.dept ? ' · ' + esc(p.dept) : ''}</span>
        <span class="c ${lv ? 'g' : 'a'}">${lv ? 'живёт в ' + kd(p.key) : 'бронь в ' + kd(p.key)}</span>
        ${mine.length ? mine.map((x) => `<span class="c a">${ico('link', 'sm')}закреплён ${kd(x.a.key)} · ${x.a.shift}</span>`).join('') : '<span class="c n">закрепления нет</span>'}
        ${!mine.length && lv ? `<button class="b s p" style="margin-left:auto" onclick="asgHere(${p.id})">Закрепить за текущей комнатой</button>` : ''}</div></div>`;
    } else if (!mine.length) hit = '<div class="card tight mu">По этому табельному номеру никого не найдено</div>';
  }
  $('#emp-hit').innerHTML = hit;
  const ed = canEdit(), lim = S.alim || 300, NI = nameIdx();
  $('#res').innerHTML =
    `<h3>Закреплений <span class="cnt">${L.length}</span>${L.length ? ` <button class="b s ro-ok" style="margin-left:8px" onclick="asgXlsx()" title="Список по текущим фильтрам: блок, комната, вахта, ФИО, таб. №, компания, департамент">${ico('down', 'sm')}Скачать Excel</button>` : ''}${Object.values(cnt).some((c) => c > 1) ? ` <button class="c y" style="border:0;cursor:pointer" onclick="S.af.st='dup';pAssign()" title="Показать дубли">есть дубли</button>` : ''}</h3>` +
    tw(['Вахта', 'ФИО', 'Таб. №', 'Компания', 'Комната', 'Департамент комнаты', 'Сейчас живёт', ''],
      L.slice(0, lim).map(({ a, emp, p, s, dup, over }) => `<tr class="k" onclick="openRoom('${a.key}','assign')"><td>${shB(a.shift)}</td><td><b>${esc(nm(a))}</b>${asgMark(a, NI)}</td>
        <td>${emp ? esc(emp) + (a.emp ? '' : ' <span class="sub" title="Найден по имени у проживающего или в справочнике">(по имени)</span>') : '<span class="mu">—</span>'}</td>
        <td>${esc(asgComp(a)) || '<span class="mu">—</span>'}</td>
        <td>${kd(a.key)}${over ? ` <span class="c r" title="На вахту ${a.shift} в комнате закреплено больше двух человек">сверх мест</span>` : ''}</td><td>${esc(DB.rooms[a.key]?.dept)}</td>
        <td>${s == 'own' ? '<span class="c g">живёт</span>' : s == 'other' ? `<b>${kd(p.key)}</b> <span class="c y" title="Живёт не в закреплённой комнате">не своя</span>` : '<span class="mu">не проживает</span>'}${dup ? ' <span class="c y">дубль</span>' : ''}</td>
        <td class="act">${ed ? `<button class="b s g" title="Перенести в другую комнату или вахту" onclick="event.stopPropagation();asgMove(${a.id})">✎</button> <button class="b s d ic" title="Снять закрепление" onclick="event.stopPropagation();delA(${a.id})">${ico('x', 'sm')}</button>` : ''}</td></tr>`).join('') || noRows(8),
      L.length > lim ? `Показаны ${lim} из ${L.length} · <button class="b s" onclick="S.alim+=500;listA()">Показать ещё ${Math.min(500, L.length - lim)}</button> — или уточните фильтр` : '');
}
// ───────── ВЫГРУЗКА ЗАКРЕПЛЕНИЙ В EXCEL ─────────
// По текущим фильтрам. Лист «Закрепления»: блок, комната, вахта, ФИО, таб. №, компания, департамент, где живёт;
// лист «По блокам»: сколько закреплений и у скольких есть таб. №
async function asgXlsx() {
  try { await uiNeedExcelJS(); } catch (e) { return alert('Excel: ' + e.message); }
  const { L } = asgRows(), ord = BL(), bi = (b) => { const i = ord.indexOf(b); return i < 0 ? 999 : i; };
  const R = L.map((x) => { const [b, n] = x.a.key.split('|'); return { ...x, b, n, comp: asgComp(x.a), dept: DB.rooms[x.a.key]?.dept || '' }; })
    .sort((x, y) => bi(x.b) - bi(y.b) || x.b.localeCompare(y.b) || (parseInt(x.n, 10) || 0) - (parseInt(y.n, 10) || 0) || x.n.localeCompare(y.n) || String(x.a.shift).localeCompare(String(y.a.shift)) || nm(x.a).localeCompare(nm(y.a), 'ru'));
  const wb = new ExcelJS.Workbook(), F = 'Arial', NAVY = 'FF1F3A5F', SOFT = 'FFF3F6FA', LINE = 'FFD9DEE7', W = 'FFFFFFFF';
  const box = (c = LINE) => ({ top: { style: 'thin', color: { argb: c } }, bottom: { style: 'thin', color: { argb: c } }, left: { style: 'thin', color: { argb: c } }, right: { style: 'thin', color: { argb: c } } });
  const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
  const head = (row) => row.eachCell((c) => { c.font = { name: F, bold: true, color: { argb: W } }; c.fill = fill(NAVY); c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }; c.border = box(NAVY); });
  const now = new Date().toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const flt = [S.af.b && 'блок ' + S.af.b, S.af.s && 'вахта ' + S.af.s, S.af.d && 'департамент ' + S.af.d, S.af.st && (ASG_ST.find(([v]) => v == S.af.st) || [])[1], S.aq.trim() && '«' + S.aq.trim() + '»', S.ae.trim() && 'таб. № ' + S.ae.trim()].filter(Boolean);
  const ws = wb.addWorksheet('Закрепления', { views: [{ state: 'frozen', ySplit: 4 }], pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } }, headerFooter: { oddFooter: '&LЗакрепления · ' + (CAMP.title || '') + '&RСтр. &P из &N' } });
  ws.columns = [6, 8, 10, 8, 34, 14, 30, 30, 22].map((width) => ({ width }));
  ws.mergeCells('A1:I1'); Object.assign(ws.getCell('A1'), { value: 'Закрепления — ' + (CAMP.title || CAMP.name || ''), font: { name: F, size: 16, bold: true, color: { argb: NAVY } } });
  ws.getRow(1).height = 26;
  const withE = R.filter((x) => x.emp).length;
  ws.mergeCells('A2:I2'); Object.assign(ws.getCell('A2'), { value: `Всего: ${R.length} · с таб. №: ${withE} · без таб. №: ${R.length - withE}${flt.length ? ' · фильтр: ' + flt.join(', ') : ''} · выгружено ${now}`, font: { name: F, size: 10, color: { argb: 'FF5B6B80' } } });
  const hr = ws.getRow(4); hr.values = ['№', 'Блок', 'Комната', 'Вахта', 'ФИО', 'Таб. №', 'Компания', 'Департамент', 'Сейчас живёт']; hr.height = 24; head(hr);
  let prevB = null;
  R.forEach((x, i) => {
    const live = x.s === 'own' ? 'живёт здесь' : x.s === 'other' ? 'живёт в ' + kd(x.p.key) : 'не проживает';
    const r = ws.addRow([i + 1, x.b, x.n, x.a.shift || '', nm(x.a), x.emp || '—', x.comp || '—', x.dept || '—', live]);
    r.height = 18;
    const newB = prevB !== null && prevB !== x.b; prevB = x.b;
    r.eachCell({ includeEmpty: true }, (c, k) => {
      c.font = { name: F, size: 10, bold: k === 5 || (k === 6 && !!x.emp), color: { argb: (k === 6 && !x.emp) || ((k === 7 || k === 8) && c.value === '—') ? 'FFA0A8B5' : k === 9 && x.s === 'other' ? 'FFB26A00' : k === 9 && x.s === 'own' ? 'FF1E7B3C' : 'FF1B2430' } };
      c.alignment = { vertical: 'middle', horizontal: k <= 4 || k === 6 ? 'center' : 'left', wrapText: k === 7 || k === 8 };
      c.border = box(); if (newB) c.border.top = { style: 'medium', color: { argb: NAVY } };
      if (i % 2) c.fill = fill(SOFT);
    });
    if (x.emp) ws.getCell(r.number, 6).numFmt = '@';
  });
  ws.autoFilter = { from: 'A4', to: { row: 4 + R.length, column: 9 } };
  // по блокам
  const s = wb.addWorksheet('По блокам', { views: [{ state: 'frozen', ySplit: 3 }] });
  s.columns = [14, 14, 16, 14, 16].map((width) => ({ width }));
  s.mergeCells('A1:E1'); Object.assign(s.getCell('A1'), { value: 'Закрепления по блокам', font: { name: F, size: 15, bold: true, color: { argb: NAVY } } });
  const sh = s.getRow(3); sh.values = ['Блок', 'Закреплений', 'Комнат с закреплением', 'С таб. №', 'Без таб. №']; sh.height = 30; head(sh);
  const G = new Map();
  R.forEach((x) => { const g = G.get(x.b) || { n: 0, rooms: new Set(), e: 0 }; g.n++; g.rooms.add(x.n); if (x.emp) g.e++; G.set(x.b, g); });
  const put = (vals, bold) => { const r = s.addRow(vals); r.eachCell({ includeEmpty: true }, (c, k) => { c.font = { name: F, size: 10, bold: bold || k === 1 }; c.border = box(); c.alignment = { horizontal: k === 1 ? 'left' : 'center' }; if (bold) c.fill = fill(SOFT); }); };
  [...G].forEach(([b, g]) => put([b, g.n, g.rooms.size, g.e, g.n - g.e]));
  put(['Итого', R.length, [...G.values()].reduce((m, g) => m + g.rooms.size, 0), withE, R.length - withE], true);
  const name = `Закрепления_${CAMP.name || CAMP.id}_${today()}${S.af.b ? '_' + S.af.b : ''}.xlsx`;
  uiSaveFile(await wb.xlsx.writeBuffer(), name);
  toast('Скачано: ' + name);
}
// перенести закрепление: другая комната и/или вахта
function asgMove(id) {
  const a = DB.assign.find((x) => x.id == id);
  if (!a) return;
  const [b, n] = a.key.split('|');
  $('#md').innerHTML = `<div class="mh"><div><h2>Перенести закрепление</h2><div class="mu">${esc(nm(a))}${a.emp ? ' · таб. № ' + esc(a.emp) : ''} · сейчас ${kd(a.key)}, вахта ${esc(a.shift)}</div></div>
    <button class="b g ic x" onclick="closeM()">${ico('x')}</button></div>
  <div class="grid3">${fld('Блок', `<select id="mv_b">${opts(BL(), b)}</select>`)}${fld('Комната', `<input id="mv_r" value="${esc(n)}">`)}${fld('Вахта', `<select id="mv_s">${opts(['A', 'B'], a.shift)}</select>`)}</div>
  <div class="mf"><button class="b" onclick="closeM()">Отмена</button><button class="b p" onclick="asgMoveGo(${a.id})">Перенести</button></div>`;
  $('#ov').classList.add('on');
  setTimeout(() => $('#mv_r')?.focus(), 30);
}
function asgMoveGo(id) {
  const a = DB.assign.find((x) => x.id == id);
  if (!a) { closeM(); return toast('Закрепление уже изменено с другого компьютера'); }
  const k = $('#mv_b').value + '|' + $('#mv_r').value.trim(), sh = $('#mv_s').value;
  if (!DB.rooms[k]) return toast('Комната не найдена');
  if (k === a.key && sh === a.shift) return closeM();
  const n = DB.assign.filter((x) => x !== a && x.key === k && x.shift === sh && !isCompanySlot(x)).length;
  if (n >= 2 && !confirm(`В ${kd(k)} на вахту ${sh} уже закреплены ${n}. Всё равно перенести?`)) return;
  const was = kd(a.key) + ' (' + a.shift + ')';
  a.key = k; a.shift = sh;
  log('Закрепление перенесено', `${nm(a)}: ${was} → ${kd(k)} (${sh})`);
  closeM(); refresh(); toast('Перенесено в ' + kd(k));
}

// сверка закреплений ADR и справочника «Закрепления»
const ACHK = [['room', 'Разные комнаты в ADR и файле'], ['two', 'Закреплён в двух комнатах'], ['miss', 'Есть в файле, нет в ADR'], ['noroom', 'Комнаты нет в ADR'], ['over', 'Сверх мест в комнате']];
let ACHK_C = null;
function asgChk() {
  const A = DB.assign || [], R = DB.rooms, aE = new Map(), aN = new Map();
  const put = (m, k, a) => { if (!m.has(k)) m.set(k, []); m.get(k).push(a); };
  A.forEach((a) => { if (isCompanySlot(a)) return; const e = normEmp(a.emp); if (e) put(aE, e, a); const k = nmK(nm(a)); if (k) put(aN, k, a); });
  const asgOf = (s) => { const e = normEmp(s.e); let L = e ? aE.get(e) || [] : []; if (!L.length) L = (aN.get(nmK(s.n + ' ' + s.s)) || []).filter((a) => !e || !a.emp || normEmp(a.emp) === e); return L; };
  const room = [], miss = [], noroom = [], two = [], over = [];
  (DB.staff || []).forEach((s) => {
    if (!s.k || (s.w && s.w !== CAMP.id)) return;
    if (!R[s.k]) return void noroom.push({ s });
    const L = asgOf(s);
    if (!L.length) miss.push({ s });
    else if (!L.some((a) => a.key === s.k)) room.push({ s, a: L[0] });
  });
  // один человек — в двух и более комнатах (у одноимённых с разными таб. № — это разные люди)
  aN.forEach((L) => { if (L.length > 1 && new Set(L.map((a) => a.key)).size > 1 && new Set(L.map((a) => normEmp(a.emp)).filter(Boolean)).size <= 1) two.push(L); });
  const cap = {};
  A.forEach((a) => { if (!isCompanySlot(a)) (cap[a.key + '|' + a.shift] = cap[a.key + '|' + a.shift] || []).push(a); });
  Object.values(cap).forEach((L) => { if (L.length > 2) over.push(L); });
  return { room, miss, noroom, two, over };
}
const stNm = (s) => (s.n + ' ' + s.s).trim();
function asgChkDraw() {
  const el = $('#a-chk');
  if (!el) return;
  const C = (ACHK_C = asgChk()), tot = ACHK.reduce((n, [k]) => n + C[k].length, 0), has = (DB.staff || []).length;
  if (!tot) { el.innerHTML = has ? `<div class="card tight mu" style="margin-bottom:14px">${ico('check', 'sm')} Закрепления ADR и файла «Закрепления» совпадают</div>` : ''; return; }
  if (S.ac && !C[S.ac]?.length) S.ac = '';
  const t = S.ac || '';
  el.innerHTML = `<div class="card tight achk"><div class="row" style="margin:0"><b>${ico('alert', 'sm')} Сверка закреплений</b><span class="mu">ADR ↔ файл «Закрепления»${has ? '' : ' · файл не загружен — проверены только закрепления ADR'}</span></div>
    <div class="row achk-t">${ACHK.filter(([k]) => C[k].length).map(([k, n]) => `<button class="b s${t === k ? ' p' : ''}" onclick="S.ac=S.ac==='${k}'?'':'${k}';S.acl=30;asgChkDraw()">${n} <b>${C[k].length}</b></button>`).join('')}</div>
    ${t ? asgChkList(t, C[t]) : ''}</div>`;
}
function asgChkList(t, L) {
  const lim = S.acl || 30, ed = canEdit(), sb = (s) => `${s.e ? ' <span class="mu">· таб. № ' + esc(s.e) + '</span>' : ''}${s.c ? ' <span class="mu">· ' + esc(s.c) + '</span>' : ''}`;
  const row = (x, i) => {
    if (t === 'room') return `<tr><td><b>${esc(stNm(x.s))}</b>${sb(x.s)}</td><td>ADR: <b>${kd(x.a.key)}</b> · ${esc(x.a.shift)}</td><td>файл: <b>${kd(x.s.k)}</b></td>
      <td class="act">${ed ? `<button class="b s" onclick="asgUseAdr(${i})" title="Исправить справочник: комната как в ADR">Как в ADR</button> <button class="b s" onclick="asgUseFile(${i})" title="Перенести закрепление ADR в комнату из файла">Как в файле</button>` : ''}</td></tr>`;
    if (t === 'two') return `<tr><td><b>${esc(nm(x[0]))}</b>${x.find((a) => a.emp) ? ' <span class="mu">· таб. № ' + esc(x.find((a) => a.emp).emp) + '</span>' : ''}</td>
      <td colspan="3">${x.map((a) => `<span class="achk-k">${kd(a.key)} · ${esc(a.shift)}${ed ? ` <button class="b s" onclick="asgKeep(${i},${a.id})" title="Оставить это закрепление, остальные снять">оставить</button>` : ''}</span>`).join(' ')}</td></tr>`;
    if (t === 'miss') {
      const p = DB.people.find((y) => y.key === x.s.k && ((x.s.e && normEmp(y.emp) === normEmp(x.s.e)) || nmK(nm(y)) === nmK(stNm(x.s))));
      return `<tr><td><b>${esc(stNm(x.s))}</b>${sb(x.s)}</td><td>файл: <b>${kd(x.s.k)}</b></td><td>${p ? '<span class="c g">живёт там</span>' : '<span class="mu">не проживает</span>'}</td>
      <td class="act">${ed ? `Закрепить: ${['A', 'B'].map((s) => `<button class="b s${p && p.shift === s ? ' p' : ''}" onclick="asgAdd(${i},'${s}')">вахта ${s}</button>`).join(' ')}` : ''}</td></tr>`;
    }
    if (t === 'noroom') return `<tr><td><b>${esc(stNm(x.s))}</b>${sb(x.s)}</td><td>файл: <b>${kd(x.s.k)}</b></td><td class="mu">такой комнаты нет в ADR</td>
      <td class="act">${ed ? `<button class="b s" onclick="staffEdit(${staffFind(x.s)})">✎ Исправить</button>` : ''}</td></tr>`;
    return `<tr class="k" onclick="openRoom('${x[0].key}','assign')"><td><b>${kd(x[0].key)}</b> · вахта ${esc(x[0].shift)}</td><td colspan="2">${x.map((a) => esc(nm(a))).join(', ')}</td><td class="mu">закреплено ${x.length} при 2 местах</td></tr>`;
  };
  return `<div class="tw achk-l"><table><tbody>${L.slice(0, lim).map(row).join('')}</tbody></table>${L.length > lim ? `<div class="more">Показаны ${lim} из ${L.length} · <button class="b s" onclick="S.acl+=100;asgChkDraw()">Показать ещё</button></div>` : ''}</div>`;
}
const achk = (t, i) => (ACHK_C && ACHK_C[t] && ACHK_C[t][i]) || null;
const achkGone = () => toast('Данные уже изменились (возможно, с другого компьютера) — список обновлён');
// исправить справочник: комната — как в ADR
function asgUseAdr(i) {
  const r = achk('room', i), j = r ? staffFind(r.s) : -1, a = r && DB.assign.find((x) => x.id == r.a.id);
  if (j < 0 || !a) return achkGone(), asgChkDraw();
  DB.staff = DB.staff.map((x, k) => (k === j ? { ...x, k: a.key, w: CAMP.id, m: 1 } : x));
  log('Справочник: изменён', `${stNm(r.s)}: закрепление ${kd(r.s.k)} → ${kd(a.key)} (как в ADR)`);
  refresh(); toast('Справочник исправлен: ' + kd(a.key));
}
// перенести закрепление ADR в комнату из файла
function asgUseFile(i) {
  const r = achk('room', i), a = r && DB.assign.find((x) => x.id == r.a.id);
  if (!a || !DB.rooms[r.s.k]) return achkGone(), asgChkDraw();
  const was = kd(a.key);
  a.key = r.s.k;
  if (!a.emp && r.s.e) a.emp = r.s.e;
  log('Закрепление перенесено', `${nm(a)}: ${was} → ${kd(a.key)} (как в файле «Закрепления»)`);
  refresh(); toast('Закрепление перенесено в ' + kd(a.key));
}
// закреплён в нескольких комнатах — оставить одно
function asgKeep(i, aid) {
  const L = achk('two', i), keep = DB.assign.find((x) => x.id == aid);
  if (!L || !keep) return achkGone(), asgChkDraw();
  const ids = new Set(L.map((a) => a.id).filter((id) => id != aid)), gone = DB.assign.filter((x) => ids.has(x.id));
  DB.assign = DB.assign.filter((x) => !ids.has(x.id));
  log('Закрепление снято', `${nm(keep)}: оставлено ${kd(keep.key)} (${keep.shift}), снято ${gone.map((a) => kd(a.key) + ' (' + a.shift + ')').join(', ')}`);
  refresh(); toast('Оставлено ' + kd(keep.key));
}
// закрепить по файлу «Закрепления»
function asgAdd(i, sh) {
  const r = achk('miss', i);
  if (!r || !DB.rooms[r.s.k]) return achkGone(), asgChkDraw();
  const a = { id: newId(), key: r.s.k, shift: sh, name: r.s.n, sur: r.s.s };
  if (r.s.e) a.emp = r.s.e;
  DB.assign.push(a);
  log('Закрепление', `${nm(a)} → ${a.key} (${sh}) — по файлу «Закрепления»`);
  refresh(); toast('Закреплён: ' + kd(a.key) + ', вахта ' + sh);
}
// со страницы «Сотрудники» — к закреплению человека
function asgGoto(v, byEmp) {
  v = decodeURIComponent(v);
  S.af = { s: '', b: '', d: '', st: '' };
  if (byEmp) { S.ae = v; S.aq = ''; } else { S.aq = v; S.ae = ''; }
  go('assign');
}
// закрепить проживающего за комнатой, где он живёт
function asgHere(id) {
  const p = DB.people.find((x) => x.id == id);
  if (!p) return;
  const a = { id: newId(), key: p.key, shift: p.shift || 'A', name: p.name, sur: p.sur };
  if (p.emp) a.emp = p.emp;
  DB.assign.push(a);
  log('Закрепление', `${nm(a)} → ${p.key} (${a.shift})`);
  save(); toast('Закреплён за ' + kd(p.key)); listA();
}

// ───────── ВЫЕЗДЫ ─────────
// две вкладки: «Выезды» — проживающие по дате выезда, «Заезды» — ожидаемые по ротации (дата выезда + дни отдыха)
function pOut() {
  const R = rotPlan().filter((r) => r.n >= -7 && r.n <= 30);
  const tab = S.outTab === 'in' ? 'in' : 'out';
  const bar = `<div class="bar dt-bar">${[['out', 'Выезды', DB.people.length], ['in', 'Заезды', R.length]].map(([k, t, n]) => `<button class="pill ${tab === k ? 'on' : ''}" onclick="S.outTab='${k}';pOut()">${t}${n ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div>`;
  if (tab === 'in') {
    $('#main').innerHTML = bar + `<div class="mu" style="margin:0 0 12px">Ожидаемый заезд = дата выезда + дни отдыха по ротации. Показаны ближайшие 30 дней и опоздавшие до 7 дней.</div>` +
      tw(['ФИО', 'Таб. №', 'Компания', 'Ротация', 'Выехал', 'Ожидается'], R.map((r) => `<tr><td><b>${esc(nm(r))}</b>${r.dept ? `<div class="sub">${esc(r.dept)}</div>` : ''}</td><td>${esc(r.emp) || '<span class="mu">—</span>'}</td><td>${esc(r.comp)}</td><td>${esc(r.rot)}</td><td>${fd(r.left)}</td><td>${rotChip(r)}</td></tr>`).join('') || noRows(6, 'Никого: ротация известна только у тех, кому её выбрали при заселении'));
    return;
  }
  const L = [...DB.people].sort((a, b) => (a.out || '9').localeCompare(b.out || '9'));
  $('#main').innerHTML = bar + tw(['ФИО', 'Комната', 'Вахта', 'Дата выезда', 'Осталось', 'Продлить'],
    L.slice(0, 500).map((p) => `<tr><td class="k" onclick="openRoom('${p.key}')"><b>${esc(nm(p))}</b><div class="sub">${esc(p.comp || '')}</div></td><td>${kd(p.key)}</td><td>${shB(p.shift)}</td>
      <td><input type="date" value="${p.out}" onchange="setOut(${p.id},this.value)" style="height:32px"></td><td>${chip(p)}</td>
      <td style="white-space:nowrap">${[1, 3, 7].map((n) => `<button class="b s" onclick="ext(${p.id},${n})">+${n}</button>`).join(' ')}</td></tr>`).join('') || noRows(6, 'Никто не проживает'),
    L.length > 500 ? `Показаны первые 500 из ${L.length}` : '');
}

// ───────── ДАННЫЕ ─────────
// ───────── ДАННЫЕ ─────────
// вкладки: импорт файлов · отчёт и копии (с дублями) · пользователи · история
const DT = [['files', 'Импорт файлов'], ['out', 'Отчёт и копии'], ['users', 'Пользователи'], ['hist', 'История']];
function pData() {
  const ed = canEdit(), tabs = DT.filter(([k]) => ed || (k !== 'files' && k !== 'users'));
  if (!tabs.some(([k]) => k === S.dt)) S.dt = ed ? 'files' : 'hist';
  const dup = dupFind();
  const bar = `<div class="bar dt-bar">${tabs.map(([k, t]) => `<button class="pill ${S.dt === k ? 'on' : ''}" onclick="S.dt='${k}';pData()">${t}${k === 'out' && dup.total + dup.twice.length ? `<span class="n">${dup.total + dup.twice.length}</span>` : ''}</button>`).join('')}</div>`;
  const P = DB.people || [], R = Object.keys(DB.rooms || {}).length;
  const body = {
    files: `<div class="cards2">
  <div class="card edit"><h4>${ico('file', 'sm')}Импорт из Excel (ADR) ${uiTip('Читает листы блоков (A1…C4): комнаты, проживающих, «Вахта А / Вахта В», департаменты. Заменяет данные проживания — перед заменой покажет, сколько сейчас и сколько в файле, и скачает резервную копию.')}</h4>
    <div class="mu">${R ? `Сейчас: <b>${R}</b> комнат, <b>${P.length}</b> проживающих.` : 'Данных пока нет.'}</div>
    ${impBtn('Выбрать файл .xlsx', '.xlsx', 'importXlsx(this.files[0])', true)}</div>
  <div class="card edit"><h4>${ico('users', 'sm')}Справочник сотрудников ${uiTip('Файл «Закрепления»: все закреплённые сотрудники с таб. № и компанией (лист = компания). Нужен для страницы «Сотрудники» и подстановки данных по таб. № при заселении.')}</h4>
    <div class="mu">${(DB.staff || []).length ? `Сейчас: <b>${DB.staff.length}</b> сотрудников.` : 'Не загружен.'}</div>
    ${impBtn('Выбрать файл .xlsx', '.xlsx', 'importStaff(this.files[0])', true)}</div>
  <div class="card edit"><h4>${ico('users', 'sm')}Список активных сотрудников ${uiTip('Все активные сотрудники всех компаний (Табельный, Name, Surname, Компания, Департамент). Отдельно от «Закреплений» и их не меняет: по нему находится любой сотрудник — по таб. № и в поиске по ФИО при заселении, а на странице «Сотрудники» видны и незакреплённые. Достаточно загрузить в одном городке — остальные получат его из облака.')}</h4>
    <div class="mu">${ACT.L.length ? `Сейчас: <b>${ACT.L.length}</b> сотрудников${ACT.at ? ' · ' + fdt(ACT.at) : ''}.` : 'Не загружен.'}</div>
    ${impBtn('Выбрать файл .xlsx', '.xlsx', 'importAct(this.files[0])')}</div>
  <div class="card edit"><h4>${ico('file', 'sm')}Даты выезда из WFM ${uiTip('Ставит даты выезда всем найденным проживающим (по таб. № и ФИО). Подходит и общий файл на все 3 городка — берутся строки этого городка. JSON берётся из DevTools: Network → Copy response.')}</h4>
    <div class="mu">Файл JSON из WFM.</div>
    ${impBtn('Выбрать файл .json', '.json', 'importWfmJson(this.files[0])')}</div>
  <div class="card edit"><h4>${ico('users', 'sm')}People On Board ${uiTip('Выгрузка жильцов из системы заявок (People_On_Board_List.xlsx), можно общий файл на 3 городка — берутся строки этого городка. Ставит даты заезда и выезда; комнату из POB (закреплённую) сверяет с закреплениями ADR; показывает, кого нет в ADR и кого нет в POB; заезды сегодня и позже — бронями.')}</h4>
    <div class="mu">Файл People_On_Board_List.xlsx.</div>
    ${impBtn('Выбрать файл .xlsx', '.xlsx', 'importPob(this.files[0])')}</div>
  </div>`,
    out: `<div class="cards2">
  <div class="card"><h4>${ico('down', 'sm')}Отчёт в Excel (формат ADR) ${uiTip('Весь лагерь в формате ADR. Чтобы выгрузить один департамент или компанию — выберите их на дашборде.')}</h4>
    <div class="mu">Весь лагерь.</div>
    <button class="b p ro-ok" onclick="report()">${ico('down', 'sm')}Скачать отчёт</button></div>
  <div class="card"><h4>${ico('db', 'sm')}Резервная копия ${uiTip('Полная копия базы в файле JSON. Восстановление из файла заменит текущие данные; история изменений при этом сохраняется.')}</h4>
    <div class="mu">Копия всей базы в JSON.</div>
    <div class="row" style="margin-bottom:0"><button class="b ro-ok" onclick="backup()">${ico('down', 'sm')}Скачать копию</button>
    ${impBtn('Восстановить из файла', '.json', 'restore(this.files[0])')}</div></div>
  <div class="card edit${dup.total || dup.twice.length ? ' acc' : ''}"><h4>${ico('users', 'sm')}Дубли ${uiTip('Один человек в двух разных комнатах (по таб. №, без номера — по ФИО) — показывается отдельно, вы выбираете, где оставить. Одинаковые записи: проживающий — та же комната и ФИО; закрепление — комната, ФИО и вахта; бронь — комната, ФИО и даты; Enclosement — день, направление и таб. №. Из каждой группы остаётся одна запись, пустые поля дополняются из удаляемых.')}</h4>
    <div class="mu">${dup.total ? `Найдено повторов: <b>${dup.total}</b> — проживающие ${dup.people.length}, закрепления ${dup.assign.length}, брони ${dup.book.length}, Enclosement ${dup.enc.length}.` : dup.twice.length ? '' : 'Повторов не найдено.'}</div>
    ${dup.twice.length ? `<div class="c r" style="margin-top:6px;white-space:normal">Один человек живёт в двух комнатах: <b>${dup.twice.length}</b> — выберите, где оставить.</div>` : ''}
    ${dup.total || dup.twice.length ? `<div class="row" style="margin:8px 0 0;gap:6px"><button class="b" onclick="S.dupOpen=!S.dupOpen;pData()">${S.dupOpen ? 'Скрыть' : 'Показать, где и кто'}</button>${dup.total ? '<button class="b p" onclick="dupClean()">Убрать дубли</button>' : ''}</div>${S.dupOpen ? dupList(dup) : ''}` : ''}</div>
  <div class="card edit"><h4>${ico('search', 'sm')}Сверка ФИО ${uiTip('ФИО проживающих, закреплений и броней сверяются со списком активных сотрудников (если он не загружен — со справочником): человек находится по таб. № или по ФИО с опечаткой в одном слове. Если в ADR написано иначе — можно исправить. Даты выезда из WFM тоже предлагают исправить ФИО по WFM.')}</h4>
    <div class="mu">${ACT.L.length ? `Эталон: список активных сотрудников (${ACT.L.length}).` : (DB.staff || []).length ? 'Эталон: справочник сотрудников (список активных не загружен).' : 'Сначала загрузите список активных сотрудников или справочник.'}</div>
    <button class="b" onclick="fioCheck()">${ico('search', 'sm')}Сверить ФИО</button></div>
  </div>`,
    users: `<div class="cards2">${usersCard()}</div>`,
    hist: histCard(),
  }[S.dt];
  $('#main').innerHTML = bar + body;
  if (S.dt === 'hist') histDraw();
}
// ───────── ИСТОРИЯ ИЗМЕНЕНИЙ ─────────
// Всё, что меняется на сайте: кто (имя из «Пользователи и доступ»), когда, что. Записи с этого компьютера и
// из облака; старше последних 2000 — кнопкой «Показать ещё» (догружаются из облака).
const HS = { q: '', u: '', from: '', to: '', n: 100, more: [], off: 0, end: false, busy: false };
function histAll() {
  const m = new Map();
  [...uiHistNow(DB), ...HS.more].forEach((h) => { if (h && h.id && !m.has(h.id) && !uiHistHidden(h)) m.set(h.id, h); });
  return [...m.values()].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}
const histT = (at) => { const d = new Date(at); return !at || isNaN(d) ? '—' : d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
const histDay = (at) => { const d = new Date(at); return isNaN(d) ? '' : iso(d); };
function histList() {
  const q = HS.q.trim().toLowerCase();
  return histAll().filter((h) => (!HS.u || (h.u || '') === HS.u) && (!HS.from || histDay(h.at) >= HS.from) && (!HS.to || histDay(h.at) <= HS.to) &&
    (!q || [h.a, h.d, userName(h.u || ''), h.u].join(' ').toLowerCase().includes(q)));
}
function histCard() {
  const U = [...new Set([...Object.keys(DB.roles || {}), ...histAll().map((h) => h.u || '')])].sort((a, b) => userName(a).localeCompare(userName(b)));
  return `<h3>История изменений ${uiTip(`Всё, что меняется на сайте: заселение, выселение, переселение, брони, закрепления, Enclosement, импорт файлов, справочники, доступ, комментарии. «Кто» — имя аккаунта из списка «Пользователи и доступ». На ${HIST_LIM} событиях сайт предложит скачать архив в Excel и начать историю заново.`)}</h3>
  <div class="row hist-f">${fld('Поиск', `<input id="h-q" placeholder="ФИО, комната, действие…" value="${esc(HS.q)}" oninput="HS.q=this.value;HS.n=100;histDraw()">`)}
    ${fld('Кто', `<select onchange="HS.u=this.value;HS.n=100;histDraw()"><option value="">Все</option>${U.map((e) => `<option value="${esc(e)}" ${HS.u === e ? 'selected' : ''}>${esc(e ? userName(e) : 'Без автора (раньше)')}</option>`).join('')}</select>`)}
    ${fld('С', `<input type="date" value="${HS.from}" onchange="HS.from=this.value;HS.n=100;histDraw()">`, 'sm')}
    ${fld('По', `<input type="date" value="${HS.to}" onchange="HS.to=this.value;HS.n=100;histDraw()">`, 'sm')}
    ${uiAdmOnly() ? '' : `<button class="b" style="align-self:flex-end" onclick="histXlsx()">${ico('down', 'sm')}Скачать в Excel</button>`}</div>
  ${(() => { const n = uiHistNow(DB).length, c = DB.histCut; return `<div class="mu" style="margin:-4px 0 10px">Событий: <b>${n}</b> из ${HIST_LIM}.${c && c.at ? ` Прошлый архив: ${histT(c.when || c.at)}${c.by ? ', ' + esc(userName(c.by)) : ''} (${c.n} событий).` : ''}${n && canEdit() && !uiAdmOnly() ? ` <a href="#" onclick="uiHistArchive();return false">Скачать архив и начать заново</a>` : ''}${uiAdmOnly() ? ' Скачать и очистить историю может только администратор.' : ''}</div>`; })()}
  <div id="hist-l"></div>`;
}
function histWho(u) {
  if (!u) return '<span class="mu">—</span>';
  const n = userName(u);
  return n !== u ? `<b>${esc(n)}</b><div class="mu">${esc(u)}</div>` : `<b>${esc(u)}</b>`;
}
function histDraw() {
  const el = $('#hist-l');
  if (!el) return;
  const L = histList(), shown = L.slice(0, HS.n), cloud = window.sbHistCloud && sbHistCloud();
  const more = L.length > HS.n ? `<button class="b" onclick="HS.n+=200;histDraw()">Показать ещё (${L.length - HS.n})</button>`
    : cloud && !HS.end ? `<button class="b" ${HS.busy ? 'disabled' : ''} onclick="histOlder()">${HS.busy ? 'Загрузка…' : 'Показать более ранние'}</button>` : '';
  el.innerHTML = shown.length ? tw(['Когда', 'Кто', 'Действие', 'Подробности'], shown.map((h) => `<tr><td class="nw">${histT(h.at)}</td><td>${histWho(h.u)}</td><td><b>${esc(h.a)}</b>${uiUndoCan(h) ? `<div><button class="b s undo" onclick="uiUndo('${h.id}')" title="Вернуть данные к состоянию до этого действия (${UNDO_MIN} минут после действия)">${ico('undo', 'sm')}Отменить</button></div>` : ''}</td><td class="hist-d">${esc(h.d)}</td></tr>`).join(''),
    `<span class="mu">Показано ${shown.length} из ${L.length}</span> ${more}`) : `<div class="mu" style="margin:10px 0">${HS.q || HS.u || HS.from || HS.to ? 'Ничего не найдено' : 'Пусто'}</div>${more}`;
}
async function histOlder() {
  if (HS.busy) return;
  HS.busy = true; histDraw();
  try {
    if (!HS.off) HS.off = Math.max(0, uiHistFix(DB).length - 100);
    const R = await sbHistMore(HS.off, 500);
    if (!R || R.length < 500 || R.some(uiHistHidden)) HS.end = true;   // дошли до архивных — раньше не грузим
    HS.off += 500; HS.more = HS.more.concat(R || []); HS.n += 500;
  } catch (e) { toast('Не удалось загрузить историю: ' + (e.message || e)); }
  HS.busy = false; histDraw();
}
function histXlsx() {
  const L = histList();
  if (!L.length) return toast('Нет записей');
  uiHistXlsx(L, 'История изменений', `History_${CAMP.name || CAMP.id}_${today()}.xlsx`);
}
// ───────── ДУБЛИ ─────────
// одинаковые записи: проживающий — та же комната и ФИО; закрепление — комната, ФИО и вахта;
// бронь — комната, ФИО и даты; Enclosement — день, направление и таб. № (или ФИО)
const DUP_KEYS = {
  people: (p) => p.key + '|' + nm(p).toLowerCase(),
  assign: (a) => a.key + '|' + nm(a).toLowerCase() + '|' + (a.shift || ''),
  book: (b) => b.key + '|' + nm(b).toLowerCase() + '|' + b.from + '|' + b.to,
  enc: (e) => e.type + '|' + e.date + '|' + (e.emp ? 'e' + e.emp : nm(e).toLowerCase().split(/\s+/).sort().join(' ')),
};
// место за компанией («ТОО Ostara Group» на две койки) — не дубль
const isCompanySlot = (x) => /["«»]|(^|\s)(т[оo]{2}|too|llc|ооо|ltd|ао|ao|ип|group|groups)(\s|$)/i.test(nm(x));
function dupFind() {
  const r = { total: 0 };
  for (const t in DUP_KEYS) {
    const seen = new Map(); r[t] = [];
    (DB[t] || []).forEach((x) => { if ((t === 'enc' && x.del) || (t !== 'enc' && isCompanySlot(x))) return; const k = DUP_KEYS[t](x); if (seen.has(k)) r[t].push([seen.get(k), x]); else seen.set(k, x); });
    r.total += r[t].length;
  }
  r.twice = dupTwice();
  return r;
}
// один человек проживает в двух разных комнатах (по таб. №, без номера — по ФИО). Сам не удаляется: выбирают, где оставить
function dupTwice() {
  const byE = new Map(), byN = new Map(), out = [];
  (DB.people || []).forEach((p) => {
    if (p.gone || isCompanySlot(p)) return;
    const e = uiEmpN(p.emp), k = uiNmK(p);
    let q = e ? byE.get(e) : null;
    if (!q && k) q = (byN.get(k) || []).find((x) => !e || !uiEmpN(x.emp));
    if (q && q.key !== p.key) out.push([q, p]);
    if (e && !byE.has(e)) byE.set(e, p);
    if (k) { if (!byN.has(k)) byN.set(k, []); byN.get(k).push(p); }
  });
  return out;
}
function dupKeep(keepId, dropId) {
  const k = DB.people.find((x) => x.id == keepId), x = DB.people.find((p) => p.id == dropId);
  if (!k || !x) return toast('Записи изменились — обновите страницу');
  for (const f in x) if ((k[f] === '' || k[f] == null) && x[f] !== '' && x[f] != null && f !== 'key' && f !== 'id') k[f] = x[f];
  DB.people = DB.people.filter((p) => p !== x);
  uiThirdFix(DB, x.key);
  log('Дубль проживания', `${nm(k)}: оставлен в ${kd(k.key)}, запись в ${kd(x.key)} удалена`);
  save(); toast(`${nm(k)} — оставлен в ${kd(k.key)}`); go(S.page);
}
// список дублей: где (комната / день Enclosement) и кто; комната открывается нажатием
const DUP_T = { people: 'Проживающие', assign: 'Закрепления', book: 'Брони', enc: 'Enclosement' };
function dupList(d) {
  const who = (x) => `<b>${esc(nm(x) || '(без имени)')}</b>${x.emp ? ' · таб. ' + esc(x.emp) : ''}${x.comp ? ' · ' + esc(x.comp) : ''}`;
  const room = (k) => (k && DB.rooms[k] ? `<a href="#" onclick="openRoom(decodeURIComponent('${encodeURIComponent(k)}'));return false">комн. ${esc(kd(k))}</a>` : k ? `комн. ${esc(kd(k))} <span class="mu">(нет в ADR)</span>` : '');
  const info = (t, x) => t === 'people' ? `${esc(x.in ? fd(x.in) : '?')} → ${esc(x.out ? fd(x.out) : '?')}`
    : t === 'assign' ? 'вахта ' + esc(x.shift || '—')
    : t === 'book' ? `${esc(x.from ? fd(x.from) : '?')} → ${esc(x.to ? fd(x.to) : '?')}`
    : `${x.type === 'in' ? 'прибытие' : 'отправление'} ${esc(x.date ? fd(x.date) : '')}${x.time ? ' ' + esc(x.time) : ''}`;
  const where = (t, x) => (t === 'enc' ? `<span>Enclosement${x.key ? ' · ' + room(x.key) : ''}</span>` : room(x.key));
  const tw = (d.twice || []).length ? `<div class="dup-g"><div class="mu">Один человек в двух комнатах: ${d.twice.length}</div>
    ${d.twice.map(([a, b]) => `<div class="dup-i"><div>${who(a)}</div>
      <div class="mu">${room(a.key)} (${info('people', a)}) и ${room(b.key)} (${info('people', b)})</div>
      ${canEdit() ? `<div class="row" style="margin:6px 0 0;gap:6px"><button class="b s" onclick="dupKeep(${a.id},${b.id})">Оставить в ${esc(kd(a.key))}</button><button class="b s" onclick="dupKeep(${b.id},${a.id})">Оставить в ${esc(kd(b.key))}</button></div>` : ''}</div>`).join('')}</div>` : '';
  return `<div class="dup-l">${tw}${Object.keys(DUP_T).filter((t) => d[t].length).map((t) => `<div class="dup-g"><div class="mu">${DUP_T[t]}: ${d[t].length}</div>
    ${d[t].map(([a, b]) => `<div class="dup-i"><div>${where(t, a)} · ${who(a)}</div>
      <div class="mu">остаётся: ${info(t, a)} · удаляется повтор: ${info(t, b)}${b.key !== a.key ? ' · ' + where(t, b) : ''}</div></div>`).join('')}</div>`).join('')}</div>`;
}
async function dupClean() {
  const d = dupFind();
  if (!d.total) return toast('Дублей нет');
  if (!(await uiDialog({ title: 'Убрать дубли', body: `<p>Будет удалено повторов: <b>${d.total}</b>. Перед этим скачается резервная копия.</p>`, ok: 'Убрать', danger: true }))) return;
  backup();
  const drop = new Set();
  for (const t in DUP_KEYS) d[t].forEach(([keep, x]) => {
    // в Enclosement оставляем отмеченную («приехал/уехал») запись
    if (t === 'enc' && x.done && !keep.done) { [keep, x] = [x, keep]; }
    for (const f in x) if ((keep[f] === '' || keep[f] == null) && x[f] !== '' && x[f] != null) keep[f] = x[f];
    drop.add(x);
  });
  for (const t in DUP_KEYS) DB[t] = (DB[t] || []).filter((x) => !drop.has(x));
  log('Дубли', `удалено ${drop.size}`);
  save(); toast('Удалено повторов: ' + drop.size); go(S.page);
}
function backup() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(DB)], { type: 'application/json' })
  );
  a.download = CAMP.id + '_backup_' + today() + '.json';
  a.click();
}
function restore(f) {
  if (!f || !impOk()) return;
  const r = new FileReader();
  r.onload = (e) => {
    try {
      const H = DB.hist;                           // история продолжается: события из копии добавляются, восстановление тоже записывается
      DB = Object.assign(
        { rooms: {}, people: [], assign: [], hist: [], nid: 1, book: [] },
        JSON.parse(e.target.result)
      );
      const BH = DB.hist; DB.hist = H; uiHistMerge(DB, BH);   // события из копии добавляются к текущим
      log('Восстановление из резервной копии', `${f.name}: ${Object.keys(DB.rooms || {}).length} комнат, ${(DB.people || []).length} проживающих`);
      save();
      go('board');
      toast('Восстановлено');
    } catch (x) {
      alert('Неверный файл');
    }
  };
  r.readAsText(f);
}

// ───────── ПОИСК МЕСТ / ОВЕРТАЙМ ─────────
function pSearch() {
  S.qOt = S.qOt || '';
  $('#main').innerHTML = `<div class="card warn edit"><h4>${ico('clock', 'sm')}Овертайм — продлить проживание</h4>
    <div class="mu">Найдите сотрудника по ФИО (латиницей или кириллицей, можно с опечаткой), таб. № или комнате, выберите дату и, если нужно, другую свободную комнату. Комнату не выбрали — остаётся в своей.</div>
    <div class="srch" style="margin:0;max-width:420px">${ico('search', 'sm')}<input type="text" placeholder="ФИО, таб. № или комната" value="${esc(S.qOt)}" oninput="S.qOt=this.value;S.otSel=null;otDraw()"></div>
    <div id="ot-person-result"></div></div>
  <h3>Свободные места</h3>
  <div class="bar">${fld('С даты', `<input type="date" id="sf" value="${today()}" onchange="runSearch()">`, 'sm')}
    ${fld('Департамент', `<select id="sd" onchange="runSearch()">${opts(depts(), '', 'Любой')}</select>`)}
    ${fld('Блок', `<select id="sb" onchange="runSearch()">${opts(BL(), '', 'Все блоки')}</select>`, 'sm')}
    <label class="mu" style="display:inline-flex;gap:8px;align-items:center;align-self:flex-end;height:38px;cursor:pointer"><input type="checkbox" id="sw" onchange="runSearch()"> Только пустые комнаты</label>
  </div>
  <div class="hint-q">${uiTip('Комнаты, где к выбранной дате есть свободное место. Комнаты выбранного департамента — первыми.', 'Что показано')}</div><div id="res"></div>`;
  runSearch();
}

// ───────── ОВЕРТАЙМ ─────────
// Умный поиск (латиница / кириллица, опечатки, порядок слов, таб. №, комната), у выбранного — дата продления
// и комната на овертайм: не выбрана — остаётся в своей; выбрана — переселяется в свободную на эти даты комнату.
function otDraw() {
  const q = (S.qOt || '').trim(), el = $('#ot-person-result');
  if (!el) return;
  if (!q) { el.innerHTML = ''; return; }
  const L = DB.people.map((p) => [p, uiFind(q, nm(p) + ' ' + (p.emp || '') + ' ' + kd(p.key) + ' ' + (p.comp || ''))]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 30).map((x) => x[0]);
  if (!L.length) { el.innerHTML = '<div class="mu" style="margin-top:12px">Сотрудник не найден</div>'; return; }
  if (L.length === 1) S.otSel = L[0].id;
  const sel = L.find((p) => p.id == S.otSel);
  el.innerHTML = `<div class="lst" style="margin:14px 0 0">${L.map((p) => `<div class="it k${sel === p ? ' on' : ''}" onclick="S.otSel=${p.id};otDraw()"><b>${esc(nm(p))}</b><span class="mu">таб. № ${esc(p.emp) || '—'}</span><span>${kd(p.key)}</span>
      <span class="mu">выезд ${fd(p.out)}</span>${chip(p)}<span style="margin-left:auto"></span>${sel === p ? '' : '<button class="b s">Выбрать</button>'}</div>${sel === p ? otPanel(p) : ''}`).join('')}</div>`;
  if (sel) otRooms(sel.id);
}
const otBase = (p) => (p.out && diff(p.out) >= 0 ? p.out : today());
function otPanel(p) {
  const to = S.otTo && S.otTo > otBase(p) && S.otFor == p.id ? S.otTo : addDays(otBase(p), 1);
  return `<div class="card ot-p" onclick="event.stopPropagation()" style="margin:6px 0 10px">
    <div class="grid3">${fld('Продлить до', `<input id="ot-to" type="date" value="${to}" min="${addDays(otBase(p), 1)}" onchange="S.otTo=this.value;S.otFor=${p.id};otRooms(${p.id})">`)}
      <div class="fld"><span>Быстро</span><div class="row" style="margin:0;gap:4px">${[1, 3, 7, 14].map((n) => `<button class="b s" onclick="S.otTo='${addDays(otBase(p), n)}';S.otFor=${p.id};otDraw()">+${n} дн.</button>`).join('')}</div></div>
      ${fld('Комната на овертайм', `<select id="ot-room"></select>`)}</div>
    <div class="mf"><button class="b p" onclick="otGo(${p.id})">${ico('clock', 'sm')}Продлить</button></div></div>`;
}
// свободные на период овертайма комнаты (сегодня — новая дата выезда): сначала своего департамента
function otRooms(id) {
  const p = DB.people.find((x) => x.id == id), sel = $('#ot-room');
  if (!p || !sel) return;
  const to = $('#ot-to').value || addDays(otBase(p), 1), t0 = today(), dep = p.dept || DB.rooms[p.key]?.dept || '';
  const I = idx(DB.people);                          // в комнате уже двое (даже если у кого-то выезд прошёл) — не предлагаем
  const L = Object.values(DB.rooms).filter((r) => r.key !== p.key && !uiRoomSt(r) && (I[r.key] || []).length + uiBlk(r) < (uiSingle(r) ? 1 : 2) && freeAt(r.key, t0, to) >= (uiSingle(r) ? 2 : 1))
    .map((r) => ({ r, m: dep && r.dept === dep ? 0 : 1, fr: freeAt(r.key, t0, to) }))
    .sort((a, b) => a.m - b.m || a.r.b.localeCompare(b.r.b, 0, { numeric: true }) || a.r.n - b.r.n).slice(0, 300);
  sel.innerHTML = `<option value="">Остаётся в своей — ${kd(p.key)}</option>` + L.map((x) => `<option value="${x.r.key}">${kd(x.r.key)} · ${x.fr === 2 ? '2 места' : '1 место'}${x.r.dept ? ' · ' + esc(x.r.dept) : ''}</option>`).join('');
}
async function otGo(id) {
  const p = DB.people.find((x) => x.id == id);
  if (!p) return;
  const to = $('#ot-to').value, k = $('#ot-room').value, n0 = p.out;
  if (!to || to <= otBase(p)) return toast(`Укажите дату позже ${p.out && diff(p.out) >= 0 ? 'текущей даты выезда ' + fd(p.out) : 'сегодняшней'}`);
  if (k) {
    if (DB.people.filter((x) => x.key == k).length >= 2 || freeAt(k, today(), to) < 1) return toast('В комнате ' + kd(k) + ' уже нет мест — выберите другую');
    const ok = await uiDialog({ title: 'Овертайм с переселением?', ok: 'Продлить и переселить',
      body: `<p><b>${esc(nm(p))}</b>: выезд ${fdy(to)}, переселение <b>${kd(p.key)} → ${kd(k)}</b>.</p>` });
    if (!ok) return;
    const from = p.key;
    uiRoomLeft(DB, p, from, 'mv', k);
    p.key = k; p.mvFrom = from; p.mvAt = new Date().toISOString(); delete p.third; uiThirdFix(DB, from);
    p.out = to;
    log('Овертайм', `${nm(p)} до ${to}, переселён ${kd(from)} → ${kd(k)}${n0 ? ' (было до ' + n0 + ')' : ''}`);
  } else {
    p.out = to;
    log('Овертайм', `${nm(p)} до ${to} в своей комнате ${kd(p.key)}${n0 ? ' (было до ' + n0 + ')' : ''}`);
  }
  S.otTo = ''; S.otSel = null;
  refresh();
  toast(`Продлено до ${fd(to)}` + (k ? ' · комната ' + kd(k) : '') + (!k && bk().some((b) => b.key == p.key && bOver(b, today(), to)) ? ' · ⚠ пересекается с бронью' : ''));
}
function runSearch() {
  otDraw();

  const f = $('#sf').value || today(),
    d = $('#sd').value,
    b = $('#sb').value,
    full = $('#sw').checked,
    I = idx(DB.people),
    A = idx(DB.assign),
    L = [];
  let nsN = 0;
  Object.values(DB.rooms).forEach((r) => {
    if (b && r.b != b) return;
    if (uiRoomSt(r)) return void nsN++;           // уборка / ремонт — не предлагаем
    const res = I[r.key] || [],
      // занимает место: без даты выезда, выезжает не раньше выбранной даты или уже просрочил выезд, но ещё не выселен
      busy = res.filter((p) => !p.out || p.out >= f || p.out < today()),
      fr = 2 - busy.length - uiBlk(r) - bk().filter((x) => x.key === r.key && x.from <= f && x.to >= f).length;
    if (fr < (full || uiSingle(r) ? 2 : 1)) return;                   // одноместная — только пустая
    L.push({ r, fr, res, as: A[r.key] || [], m: d && r.dept == d ? 0 : d && !r.dept ? 1 : 2 });
  });
  L.sort((x, y) => x.m - y.m || y.fr - x.fr || x.r.b.localeCompare(y.r.b, 0, { numeric: true }) || x.r.n - y.r.n);

  $('#res').innerHTML =
    `<h3>Свободных комнат <span class="cnt">${L.length}</span></h3>` +
    (nsN ? `<div class="mu" style="margin:-6px 0 10px">Не показаны комнаты на уборке или ремонте: ${nsN}.</div>` : '') +
    tw(['Комната', 'Мест', 'Департамент', 'Сейчас живут'],
      L.slice(0, 150).map((x) => `<tr class="k" onclick="openRoom('${x.r.key}')"><td><b>${x.r.b}-${x.r.n}</b></td>
        <td><span class="c ${x.fr == 2 ? 'g' : 'y'}">${uiSingle(x.r) ? 'одноместная' : x.fr == 2 ? '2 места' : '1 место'}</span></td>
        <td>${x.m == 0 ? `<span class="c g">${esc(x.r.dept)}</span>` : esc(x.r.dept) || '<span class="mu">—</span>'}</td>
        <td>${x.res.map((p) => esc(nm(p)) + (p.out ? ` <span class="mu">до ${fd(p.out)}</span>` : '')).join('<br>') || '<span class="mu">—</span>'}</td></tr>`).join('') || noRows(4, 'Свободных мест нет'),
      L.length > 150 ? `Показаны первые 150 из ${L.length}` : '');
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeM();
});

['nav', '#tabs'].forEach((sel) => {
  const el = $(sel);
  if (!el) return;
  el.addEventListener(
    'wheel',
    (e) => {
      if (el.scrollWidth <= el.clientWidth) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY || e.deltaX;
    },
    { passive: false }
  );
});

// Соседняя вкладка (Enclosement) присылает изменения по одной записи через sync.js — всю базу не перечитываем:
// копия в памяти браузера может быть старее, и свежие правки пропали бы. Без sync.js — по-старому.
window.addEventListener('storage', (e) => {
  if (e.key === CAMP.ls && !window.sbLive && e.newValue) { Object.assign(DB, JSON.parse(e.newValue)); DBV++; go(S.page); }
});

// ───────── РЕДАКТИРОВАНИЕ СОТРУДНИКА ─────────
function editPerson(id) {
  const p = DB.people.find((x) => x.id == id);
  if (!p) return;
  $('#md').innerHTML = `<div class="mh"><div><h2>Редактировать сотрудника</h2><div class="mu">${esc(nm(p))} · комната ${kd(p.key)}</div></div>
    <button class="b g ic x" onclick="closeM()">${ico('x')}</button></div>
  <div class="grid2">
    ${fld('Имя', `<input id="ep_name" value="${esc(p.name)}">`)}
    ${fld('Фамилия', `<input id="ep_sur" value="${esc(p.sur)}">`)}
    ${fld('Табельный номер', `<input id="ep_emp" value="${esc(p.emp)}">`)}
    ${fld('Компания', `<input id="ep_comp" value="${esc(p.comp)}">`)}
    ${fld('Департамент', `<input id="ep_dept" list="dl-edit" value="${esc(p.dept)}"><datalist id="dl-edit">${depts().map((d) => `<option value="${esc(d)}">`).join('')}</datalist>`)}
    ${fld('Вахта', `<select id="ep_shift">${opts(['A', 'B'], p.shift, 'Не указана')}</select>`)}
    ${fld('Дата заезда', `<input type="date" id="ep_in" value="${p.in}">`)}
    ${fld('Дата выезда', `<input type="date" id="ep_out" value="${p.out}">`)}
    ${fld('Комментарий', `<input id="ep_cmt" value="${esc(p.cmt || '')}" placeholder="Например: обучение">`)}
    ${fld('Изоляция', `<select id="ep_iso">${[['', 'Нет — живёт в комнате'], ['med', 'Медпункт'], ['turan', 'Туран'], ['permanent', 'Перманент'], ['kerege', 'Кереге']].map(([v, t]) => `<option value="${v}" ${(p.iso || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <label class="mu" style="display:flex;gap:6px;align-items:center;margin-top:6px"><input type="checkbox" id="ep_isok" ${p.isoKey ? 'checked' : ''}>ключи от комнаты не сдал</label>`)}
  </div>
  ${stayField('ep-st', p, DB, { id: 'ep_out', from: p.in || today() })}
  <div class="mf"><button class="b" onclick="closeM();openRoom('${p.key}')">Отмена</button><button class="b p" onclick="savePerson(${p.id})">Сохранить изменения</button></div>`;
  $('#ov').classList.add('on');
}

function savePerson(id) {
  const p = DB.people.find((x) => x.id == id);
  if (!p) return;

  p.name = $('#ep_name').value.trim();
  p.sur = $('#ep_sur').value.trim();
  p.emp = $('#ep_emp').value.trim();
  p.comp = $('#ep_comp').value.trim();
  p.dept = $('#ep_dept').value.trim();
  p.shift = $('#ep_shift').value;
  p.in = $('#ep_in').value;
  p.out = $('#ep_out').value;
  p.cmt = $('#ep_cmt').value.trim();
  if (!p.cmt) delete p.cmt;
  isoSet(p, $('#ep_iso').value, $('#ep_isok').checked);
  staySet(DB, p, stayRead('ep-st'));

  log('Редактирование', `${nm(p)} обновлен`);
  save();
  const k = p.key, wasOpen = !!S.open;
  closeM();
  toast('Данные сохранены');
  go(S.page);
  if (wasOpen) openRoom(k);
}
// метка «на изоляции»: pl — '' (нет), med, turan, permanent, kerege; key — ключи от комнаты не сдал.
// isoRaw — как писать в колонке компании при выгрузке ADR («изоляция Туран ключ»)
function isoSet(p, pl, key) {
  if (!pl) { delete p.iso; delete p.isoKey; delete p.isoRaw; return; }
  const same = p.iso === pl && !!p.isoKey === !!key;
  p.iso = pl;
  if (key) p.isoKey = true; else delete p.isoKey;
  if (!same || !p.isoRaw) p.isoRaw = ['изоляция', pl === 'med' ? '' : UI_ISO_PL[pl], key ? 'ключ' : ''].filter(Boolean).join(' ');
}
// вернулся с изоляции: метка снимается, человек снова живёт в своей комнате (место за ним и так держалось)
async function isoBack(id) {
  const p = DB.people.find((x) => x.id == id);
  if (!p || !p.iso) return;
  if (!canEdit()) return toast('Режим просмотра: изменять данные нельзя');
  const was = uiIsoTxt(p);
  isoSet(p, '', false);
  log('Изоляция', `${nm(p)} вернулся в ${kd(p.key)} (было: ${was})`);
  save();
  const k = p.key, wasOpen = !!S.open;
  closeM(); go(S.page);
  if (wasOpen) openRoom(k);
  toast(`${nm(p)}: метка изоляции снята`);
}
// ───────── ИМПОРТ WFM (JSON): даты выезда всем проживающим ─────────
// Каждого проживающего ищем в WFM: 1) по таб. № (свой или из справочника сотрудников);
// 2) по ФИО — кириллица = латиница, порядок слов любой («Maira, Uteuova» = «Uteuova Maira»),
//    лишнее слово (отчество, второе имя) не мешает, опечатки — см. ниже.
// Общий файл на все городки (поле camp): сначала строки своего городка, строки других — только запасной вариант.
// Одна строка WFM достаётся только одному человеку; при равных вариантах с разными датами — не угадываем, а показываем.
const WFM_CAMP = { turan: 5, permanent: 2, kerege: 4 };              // код городка в WFM
const wfmEmp = (e) => { const s = normEmp(e); return /^0*$/.test(s) ? '' : s; };   // «000000» — табельного нет
const wfmWords = (s) => String(s || '').split(/[\s,.;:()\-\/'"«»]+/).map(uiNrm).filter((w) => w.length > 1);
const wfmDate = (d) => { const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(String(d || '').trim()); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : /^\d{4}-\d\d-\d\d/.test(d) ? String(d).slice(0, 10) : ''; };
// похоже на человека (а не заметку «Нужен полный ремонт.» или компанию в поле имени)
const wfmIsPerson = (p) => !!(String(p.name || '').trim() && String(p.sur || '').trim()) && wfmWords(p.name + ' ' + p.sur).length >= 2 && !/^(too|тоо|ао|ao|llc|ип)(?![a-zа-яёәғқңөұүһі\d])|[.!?]$/i.test((p.name + ' ' + p.sur).trim());   // \b после кириллицы не работает
// слово ↔ слово: 2 — одинаковые, 1 — опечатка (1 буква у слов от 5 букв, 2 — от 8), 0 — разные
function wfmWordEq(a, b) {
  if (a === b) return 2;
  const n = Math.min(a.length, b.length), lim = n >= 8 ? 2 : n >= 5 ? 1 : 0;
  return lim && uiLev(a, b, lim) <= lim ? 1 : 0;
}
// ФИО ↔ ФИО: каждое слово более короткого ФИО (минимум 2 слова) нашлось в другом. sc 0 — не тот человек; ex — точных слов.
function wfmNameScore(A, B) {
  const [S, L] = A.length <= B.length ? [A, B] : [B, A];
  if (S.length < 2) return { sc: 0, ex: 0 };
  const used = new Set();
  let sc = 0, ex = 0;
  for (const w of S) {
    let best = 0, bj = -1;
    L.forEach((x, j) => { if (!used.has(j)) { const e = wfmWordEq(w, x); if (e > best) { best = e; bj = j; } } });
    if (!best) return { sc: 0, ex: 0 };
    used.add(bj); sc += best; if (best === 2) ex++;
  }
  return { sc: sc * 10 - (L.length - S.length), ex, n: S.length };   // точные слова лучше, лишние слова — чуть хуже
}
// how: emp — по таб. №; name — ФИО совпало; typo — опечатка в одном слове при точном другом; fuzzy — только похоже
function wfmMatch(rows, people) {
  const R = rows.map((r, i) => ({ i, r, e: wfmEmp(r.emp), W: wfmWords(r.fio), out: wfmDate(r.out), start: wfmDate(r.start) }));
  const byE = new Map(), byP = new Map();
  R.forEach((x) => {
    if (x.e) { if (!byE.has(x.e)) byE.set(x.e, []); byE.get(x.e).push(x); }
    new Set(x.W.map((w) => w.slice(0, 2))).forEach((k) => { if (!byP.has(k)) byP.set(k, []); byP.get(k).push(x); });
  });
  const used = new Set(), hit = new Map(), amb = [];
  // 1. по табельному
  people.forEach((p) => {
    const e = wfmEmp(p.emp) || wfmEmp(staffFor(p)?.e);
    const x = e && (byE.get(e) || []).find((y) => !used.has(y.i));
    if (x) { used.add(x.i); hit.set(p.id, { x, how: 'emp' }); }
  });
  // 2. по ФИО: все пары «человек — строка», лучшие совпадения забирают строку первыми
  const pairs = [];
  people.forEach((p) => {
    if (hit.has(p.id) || !wfmIsPerson(p)) return;
    const W = wfmWords(p.name + ' ' + p.sur), pe = wfmEmp(p.emp) || wfmEmp(staffFor(p)?.e), seen = new Set(), C = [];   // таб. № из ADR или справочника
    new Set(W.map((w) => w.slice(0, 2))).forEach((k) => (byP.get(k) || []).forEach((x) => {
      if (seen.has(x.i) || used.has(x.i)) return;
      seen.add(x.i);
      if (pe && x.e && pe !== x.e) return;                       // у обоих есть таб. №, и он разный — другой человек
      const m = wfmNameScore(W, x.W);
      if (m.sc > 0) C.push({ p, x, sc: m.sc, how: m.ex === m.n ? 'name' : m.ex >= 1 && m.n - m.ex === 1 ? 'typo' : 'fuzzy' });
    }));
    C.sort((a, b) => b.sc - a.sc);
    if (C[1] && C[1].sc === C[0].sc && C[1].x.out !== C[0].x.out) { amb.push({ p, L: C.filter((c) => c.sc === C[0].sc).map((c) => c.x) }); return; }
    if (C[0]) pairs.push(C[0], ...C.slice(1, 4));
  });
  pairs.sort((a, b) => b.sc - a.sc);
  pairs.forEach((c) => { if (hit.has(c.p.id) || used.has(c.x.i)) return; used.add(c.x.i); hit.set(c.p.id, { x: c.x, how: c.how }); });
  return { hit, amb: amb.filter((a) => !hit.has(a.p.id)), rows: R, used };
}
function importWfmJson(file) {
  if (!file) return;
  if (!impOk()) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      let text = ev.target.result;
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
      const json = JSON.parse(text), rows = Array.isArray(json) ? json : json.data || [];
      if (!rows.length) return toast('В файле WFM нет записей');
      // общий файл на все городки: свои строки — основные, чужие — запасные
      const code = WFM_CAMP[CAMP.id], multi = code && rows.some((r) => r.camp != null);
      const own = multi ? rows.filter((r) => r.camp == code) : rows, rest = multi ? rows.filter((r) => r.camp != code) : [];
      const campOf = (c) => CAMP_LIST.find((x) => WFM_CAMP[x.id] == c)?.title || 'городок ' + c;
      const persons = DB.people.filter(wfmIsPerson), junk = DB.people.length - persons.length;
      const A = wfmMatch(own, persons);
      const left = persons.filter((p) => !A.hit.has(p.id));
      const B = rest.length ? wfmMatch(rest, left) : { hit: new Map(), amb: [] };
      let chg = 0, same = 0, noDate = 0, inSet = 0;
      // применить строку WFM к проживающему: дата выезда; дата заезда, табельный и компания — только если их не было
      const apply = (p, x) => {
        if (!x.out) { noDate++; return; }
        if (p.out !== x.out) { p.out = x.out; chg++; } else same++;
        if (!p.in && x.start) { p.in = x.start; inSet++; }
        if (!p.emp && x.e) p.emp = String(x.r.emp).trim();
        if (!p.comp && x.r.comp) p.comp = x.e ? 'KAL' : String(x.r.comp).trim();
      };
      const P = (id) => DB.people.find((y) => y.id === id);
      const ask = [], typo = [], away = [];                            // ask — на подтверждение
      A.hit.forEach(({ x, how }, id) => { const p = P(id); if (how === 'fuzzy') ask.push({ p, x }); else { apply(p, x); if (how === 'typo') typo.push({ p, x }); } });
      B.hit.forEach(({ x, how }, id) => { const p = P(id); if (how === 'emp') { apply(p, x); away.push({ p, x }); } else ask.push({ p, x, away: true }); });
      const found = new Set([...A.hit.keys(), ...B.hit.keys()].filter((id) => !ask.some((a) => a.p.id === id)));
      const miss = persons.filter((p) => !found.has(p.id) && !ask.some((a) => a.p === p));
      const amb = [...A.amb, ...B.amb].filter((a) => !found.has(a.p.id));
      const cnt = (h) => [...A.hit.values()].filter((v) => v.how === h).length;
      // ФИО написано не как в WFM (человек найден по таб. № или по ФИО с опечаткой) — предложить исправить
      const fixL = [];
      const fixAdd = (p, x, how) => {
        if (!fioBad(p, x.r.fio) || (how === 'emp' && !wfmNameScore(wfmWords(nm(p)), x.W).sc)) return;
        const fx = fioFix(p, x.r.fio);
        if (fx.name + ' ' + fx.sur !== p.name + ' ' + p.sur) fixL.push({ p, t: 'people', ref: x.r.fio, emp: x.e ? String(x.r.emp).trim() : '', how, fx });
      };
      A.hit.forEach(({ x, how }, id) => how !== 'fuzzy' && fixAdd(P(id), x, how));
      B.hit.forEach(({ x, how }, id) => how === 'emp' && fixAdd(P(id), x, how));
      const FIX = (window.WFM_FIX = new Set(fixL.map((_, i) => i))), more = ask.length || fixL.length;
      log('Импорт WFM', `${file.name}: найдено ${found.size} из ${persons.length}, даты изменены ${chg}`);
      save(); go(S.page);
      const who = (p) => `<b>${esc(nm(p))}</b> <span class="mu">${kd(p.key)}${p.emp ? ' · таб. № ' + esc(p.emp) : ''}${p.comp ? ' · ' + esc(p.comp) : ''}</span>`;
      const wf = (x) => `${esc(x.r.fio)}${x.e ? ' · ' + esc(x.r.emp) : ''}${multi && x.r.camp != code ? ' · <span class="c a">' + esc(campOf(x.r.camp)) + '</span>' : ''} · <b>${uiFdy(x.out)}</b>`;
      const box = (t, L) => L.length ? `<div class="bkw"><div class="bkw-h">${t}</div><div class="bkw-i" style="max-height:220px;overflow:auto">${L.join('<br>')}</div></div>` : '';
      const SEL = (window.WFM_SEL = new Set());
      const ok = await uiDialog({
        title: 'WFM: даты выезда', ok: more ? 'Применить отмеченные' : 'Готово', cancel: more ? 'Закрыть' : '',
        body: `<p>Проживающих найдено: <b>${found.size}</b> из <b>${persons.length}</b> (по таб. № — ${cnt('emp')}, по ФИО — ${cnt('name') + cnt('typo')}${away.length ? `, в WFM другого городка — ${away.length}` : ''}).</p>
          <p>Дата выезда изменена: <b>${chg}</b> · уже была верной: ${same}${inSet ? ` · дата заезда заполнена: ${inSet}` : ''}${noDate ? ` · в WFM без даты: ${noDate}` : ''}</p>
          <p class="mu">${multi ? `Файл на все городки: строк ${esc(CAMP.title)} — ${own.length}, других городков — ${rest.length}.` : `Строк в WFM: ${rows.length}, из них не проживают здесь: ${rows.length - A.used.size}.`}${junk ? ` Записей без ФИО в ADR (заметки, компании) пропущено: ${junk}.` : ''}</p>
          ${fioBox(fixL, 'WFM_FIX', 'WFM')}
          ${box(`Похожие ФИО — отметьте, кому поставить дату: ${ask.length}`, ask.map((f, i) => `<label style="display:flex;gap:8px;align-items:baseline;cursor:pointer"><input type="checkbox" onchange="WFM_SEL[this.checked?'add':'delete'](${i})"><span>${who(f.p)} ↔ ${wf(f.x)}</span></label>`))}
          ${box(`${ico('alert', 'sm')}Не найдены в WFM — ${miss.length}`, miss.sort((a, b) => a.key.localeCompare(b.key)).map(who))}
          ${box('Несколько подходящих строк с разными датами — дата не тронута, проверьте вручную', amb.map((a) => who(a.p) + '<br>&nbsp;&nbsp;↔ ' + a.L.map(wf).join(' / ')))}
          ${box('Опечатка в имени или фамилии — дата поставлена, проверьте', typo.map((f) => who(f.p) + ' ↔ ' + wf(f.x)))}
          ${box('В WFM числятся в другом городке (совпал таб. №) — дата поставлена', away.map((f) => who(f.p) + ' ↔ ' + wf(f.x)))}`,
      });
      if (ok && (SEL.size || FIX.size)) {
        chg = same = noDate = inSet = 0;
        ask.forEach((f, i) => SEL.has(i) && apply(f.p, f.x));
        if (SEL.size) log('Импорт WFM', `подтверждено похожих: ${SEL.size}, даты изменены ${chg}`);
        const d = fixL.filter((_, i) => FIX.has(i)).map(fioApply);
        if (d.length) log('Сверка ФИО', `исправлено по WFM: ${d.length} — ${d.slice(0, 30).join('; ')}${d.length > 30 ? '…' : ''}`);
        save(); go(S.page);
        toast(`Применено: ${SEL.size + d.length}`);
      }
    } catch (err) { console.error(err); alert('Ошибка WFM: ' + err.message); }
  };
  reader.readAsText(file, 'UTF-8');
}

// ───────── СВЕРКА ФИО: ADR ↔ список активных сотрудников / WFM ─────────
// В ADR имена пишут вручную — бывают опечатки («Ахметов» / «Ахмедов»). Человек находится в эталоне по таб. № или
// по похожему ФИО (как в импорте WFM), и если написание другое — предлагаем исправить. Импорт ADR не меняется:
// исправленное попадёт в отчёт ADR. Порядок слов, регистр, «ё» и знаки не важны; отчество, которого нет в ADR, — тоже.
const fioW = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').split(/[\s,.;:()"«»]+/).filter(Boolean);
const fioCyr = (s) => /[а-яёәғқңөұүһі]/i.test(s);
function fioBad(p, ref) {
  const a = nm(p);
  if (!ref || !a || fioCyr(a) !== fioCyr(ref)) return false;           // кириллица ↔ латиница — не опечатка
  const A = fioW(a), B = fioW(ref), [S, L] = A.length <= B.length ? [A, B] : [B, A], pool = L.slice();
  return !S.every((w) => { const i = pool.indexOf(w); if (i < 0) return false; pool.splice(i, 1); return true; });
}
// исправленное ФИО: каждое слово записи заменяется соответствующим словом эталона; порядок слов и разбивка
// на имя / фамилию — как были в записи
function fioFix(p, ref) {
  const R = String(ref).replace(/[,;]+/g, ' ').trim().split(/\s+/), used = new Set();
  const W = [...String(p.name || '').trim().split(/\s+/).filter(Boolean).map((w) => ({ w, f: 'name' })), ...String(p.sur || '').trim().split(/\s+/).filter(Boolean).map((w) => ({ w, f: 'sur' }))];
  W.forEach((x) => { const j = R.findIndex((r, i) => !used.has(i) && fioW(r)[0] === fioW(x.w)[0]); if (j >= 0) { used.add(j); x.r = R[j]; } });
  W.forEach((x) => {
    if (x.r) return;
    const a = uiNrm(fioW(x.w)[0] || '');
    let best = 0, bj = -1;
    R.forEach((r, i) => { if (!used.has(i)) { const e = wfmWordEq(a, uiNrm(fioW(r)[0] || '')); if (e > best) { best = e; bj = i; } } });
    if (bj >= 0) { used.add(bj); x.r = R[bj]; }
  });
  const j = (f) => W.filter((x) => x.f === f).map((x) => x.r || x.w).join(' ');
  return { name: j('name'), sur: j('sur') };
}
// найти расхождения: rows — эталон [{emp, fio, alt}] (alt — то же ФИО другой азбукой); recs — [{p, t}] записи базы
function fioScan(rows, recs) {
  const persons = recs.filter((r) => wfmIsPerson(r.p)), T = new Map(persons.map((r) => [r.p.id, r.t]));
  const M = wfmMatch(rows, persons.map((r) => r.p)), out = [];
  M.hit.forEach(({ x, how }, id) => {
    if (how === 'fuzzy') return;                                             // только похоже — не трогаем
    const p = persons.find((r) => r.p.id === id).p, cyr = fioCyr(nm(p));
    const ref = [x.r.fio, x.r.alt].find((s) => s && fioCyr(s) === cyr);
    if (!ref || !fioBad(p, ref)) return;
    if (how === 'emp' && !wfmNameScore(wfmWords(nm(p)), wfmWords(ref)).sc) return;   // таб. № тот, а ФИО совсем другое — не угадываем
    const fx = fioFix(p, ref);
    if (fx.name + ' ' + fx.sur !== p.name + ' ' + p.sur) out.push({ p, t: T.get(id), ref, emp: x.e ? String(x.r.emp).trim() : '', how, fx });
  });
  return out.sort((a, b) => nm(a.p).localeCompare(nm(b.p), 'ru'));
}
const FIO_T = { people: 'проживающий', assign: 'закрепление', book: 'бронь' };
const fioRecs = () => [...DB.people.map((p) => ({ p, t: 'people' })), ...(DB.assign || []).map((p) => ({ p, t: 'assign' })), ...(DB.book || []).filter((b) => b.name).map((p) => ({ p, t: 'book' }))];
// применить исправление: рейтинг без таб. № хранится по ФИО — переносим на новое написание
function fioApply(f) {
  const p = f.p, k0 = rk(p), was = nm(p);
  p.name = f.fx.name; p.sur = f.fx.sur;
  if (f.t === 'people' && !p.emp && f.emp) p.emp = f.emp;
  const k1 = rk(p), R = rts();
  if (k0 !== k1 && R[k0] && !R[k1]) { R[k1] = R[k0]; delete R[k0]; }
  return `${was} → ${nm(p)}`;
}
function fioBox(L, set, src) {
  const row = (f, i) => `<label style="display:flex;gap:8px;align-items:baseline;cursor:pointer"><input type="checkbox" checked onchange="${set}[this.checked?'add':'delete'](${i})"><span><s class="mu">${esc(nm(f.p))}</s> → <b>${esc(f.fx.name + ' ' + f.fx.sur)}</b> <span class="mu">${FIO_T[f.t]}${f.p.key ? ' ' + kd(f.p.key) : ''} · ${f.how === 'emp' ? 'по таб. № ' + esc(f.emp) : 'по ФИО'}</span></span></label>`;
  return L.length ? `<div class="bkw"><div class="bkw-h">${ico('alert', 'sm')}ФИО написано не как в ${src} — ${L.length}. Отмеченные будут исправлены</div><div class="bkw-i" style="max-height:260px;overflow:auto">${L.map(row).join('')}</div></div>` : '';
}
async function fioCheck() {
  if (!canEdit()) return toast('Режим просмотра: изменять данные нельзя');
  const act = ACT.L.length > 0;
  if (!act && !(DB.staff || []).length) return toast('Загрузите список активных сотрудников или справочник — сверять не с чем');
  const rows = act ? actIx().O.map((x) => ({ emp: x.emp, fio: (x.name + ' ' + x.sur).trim(), alt: x.f }))
    : DB.staff.map((s) => ({ emp: s.e, fio: ((s.n || '') + ' ' + (s.s || '')).trim() }));
  const src = act ? 'списке активных сотрудников' : 'справочнике сотрудников';
  // проживающий и его закрепление — один человек: сверяем каждый вид записей отдельно (строка эталона достаётся одному)
  const R = fioRecs(), L = ['people', 'assign', 'book'].flatMap((t) => fioScan(rows, R.filter((r) => r.t === t))), SEL = (window.FIO_SEL = new Set(L.map((_, i) => i)));
  const ok = await uiDialog({
    title: 'Сверка ФИО', ok: L.length ? 'Исправить отмеченные' : 'Готово', cancel: L.length ? 'Закрыть' : '',
    body: L.length ? `<p>Сверено ${act ? 'со списком активных сотрудников' : 'со справочником сотрудников'}: проживающие, закрепления и брони. Совпадение — по таб. № или по ФИО с опечаткой в одном слове.</p>${fioBox(L, 'FIO_SEL', src)}<p class="mu">Исправленные ФИО попадут в отчёт ADR — выгрузите его, чтобы и в файле ADR было так же.</p>`
      : `<p>${ico('check', 'sm')}Все найденные в ${src} ФИО написаны так же.</p>`,
  });
  if (!ok || !SEL.size) return;
  const d = L.filter((_, i) => SEL.has(i)).map(fioApply);
  log('Сверка ФИО', `исправлено по ${act ? 'списку активных' : 'справочнику'}: ${d.length} — ${d.slice(0, 30).join('; ')}${d.length > 30 ? '…' : ''}`);
  save(); go(S.page);
  toast(`Исправлено ФИО: ${d.length}`);
}


// ───────── ДОСТУП, КОММЕНТАРИИ, СООБЩЕНИЯ ─────────
// Роль приходит из sync.js (window.sbRole): «viewer» — только просмотр, но комментарии и сообщения доступны.
const canEdit = () => window.sbRole !== 'viewer';
const me = () => window.sbEmail || 'local';
const userName = (e) => (DB.roles || {})[e]?.name || (e === 'local' ? 'Этот компьютер' : e);
const fdt = (s) => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); };
// в режиме просмотра данные лагеря не сохраняются: возвращаем как было
function roRevert() {
  if (window.sbRevert) { if (sbRevert()) { toast('Режим просмотра: изменять данные нельзя'); setTimeout(() => go(S.page)); } return; }
  let old = {};
  try { old = JSON.parse(localStorage.getItem(CAMP.ls) || '{}'); } catch (e) {}
  const keep = { comments: DB.comments, msgs: DB.msgs };
  const changed = ['rooms', 'people', 'assign', 'book', 'enc', 'depts', 'companies', 'rating', 'roles', 'prof', 'staff'].some((k) => JSON.stringify(DB[k] ?? null) !== JSON.stringify(old[k] ?? null));
  Object.assign(DB, old, keep);
  if (changed) { toast('Режим просмотра: изменять данные нельзя'); setTimeout(() => go(S.page)); }
}
// сохранить комментарии и сообщения (разрешено всем)
function saveSoc() {
  try { localStorage.setItem(CAMP.ls, JSON.stringify(DB)); } catch (e) {}
  if (window.sbPush) sbPush();
  if (window.sbEmail && window.sbSocial === false) toast('Внимание: в базе нет таблиц комментариев/сообщений — сохранено только на этом компьютере');
}

// ── комментарии к комнатам ──
const cms = () => DB.comments || (DB.comments = []);
const cmOpen = (key) => cms().filter((c) => c.key === key && !c.done).length;
function cmItem(c, withRoom) {
  return `<div class="it${c.done ? ' dn' : ''}"><div style="flex:1;min-width:0">
    <div class="row" style="margin:0 0 4px;gap:8px">${withRoom ? `<a href="#" onclick="openRoom('${c.key}','cm');return false"><b>${kd(c.key)}</b></a>` : ''}<b>${esc(userName(c.by))}</b><span class="mu">${fdt(c.at)}</span>${c.done ? '<span class="c g">решено</span>' : '<span class="c y">открыт</span>'}</div>
    <div class="cm-t">${esc(c.text)}</div></div>
    ${canEdit() ? `<button class="b s" onclick="cmDone(${c.id})">${c.done ? 'Открыть снова' : ico('check', 'sm') + 'Решено'}</button>` : ''}
    ${c.by === me() || canEdit() ? `<button class="b s g ic ro-ok" title="Удалить" onclick="cmDel(${c.id})">${ico('x', 'sm')}</button>` : ''}</div>`;
}
function roomTabCm(r, key) {
  const L = cms().filter((c) => c.key === key).sort((a, b) => b.at.localeCompare(a.at));
  return (L.length ? `<div class="lst">${L.map((c) => cmItem(c)).join('')}</div>` : '<div class="mu" style="margin-bottom:14px">Комментариев нет</div>') +
    `<div class="sec-t" style="margin:18px 0 10px">Новый комментарий</div>
    <textarea id="cm-t" rows="3" style="width:100%" placeholder="Например: не работает кондиционер, нужна уборка…"></textarea>
    <div class="mf" style="margin-top:12px"><button class="b p ro-ok" onclick="cmAdd('${key}')">${ico('send', 'sm')}Добавить комментарий</button></div>`;
}
function cmAdd(key) {
  const text = $('#cm-t').value.trim();
  if (!text) return toast('Напишите комментарий');
  cms().push({ id: newId(), key, text, by: me(), at: new Date().toISOString(), done: false });
  log('Комментарий', `${kd(key)}: ${text}`, true);
  saveSoc(); go(S.page); openRoom(key, 'cm'); toast('Комментарий добавлен');
}
function cmDone(id) {
  const c = cms().find((x) => x.id == id);
  if (!c) return;
  c.done = !c.done; c.doneBy = me();
  log(c.done ? 'Комментарий решён' : 'Комментарий открыт снова', `${kd(c.key)}: ${c.text}`, true);
  saveSoc(); go(S.page); if (S.open) openRoom(S.open);
}
function cmDel(id) {
  if (!confirm('Удалить комментарий?')) return;
  const c = cms().find((x) => x.id == id);
  if (c) log('Комментарий удалён', `${kd(c.key)}: ${c.text}`, true);
  DB.comments = cms().filter((x) => x.id != id);
  saveSoc(); go(S.page); if (S.open) openRoom(S.open);
}
function pComments() {
  S.cmf = S.cmf || 'open';
  const L = cms().filter((c) => S.cmf === 'all' || (S.cmf === 'open') === !c.done).sort((a, b) => b.at.localeCompare(a.at));
  $('#main').innerHTML = `<div class="bar">${[['open', 'Открытые'], ['done', 'Решённые'], ['all', 'Все']].map(([v, t]) => `<button class="pill ${S.cmf === v ? 'on' : ''}" onclick="S.cmf='${v}';pComments()">${t} <span class="mu">${v === 'all' ? cms().length : cms().filter((c) => (v === 'open') === !c.done).length}</span></button>`).join('')}</div>
    <div class="hint-q">${uiTip('Комментарий к комнате можно оставить в её карточке — вкладка «Комментарии». На карточке комнаты появится значок с числом открытых.', 'Как добавить')}</div>
    ${L.length ? `<div class="lst" style="background:var(--sf)">${L.map((c) => cmItem(c, true)).join('')}</div>` : '<div class="card empty">Комментариев нет</div>'}`;
}

// ── сообщения между аккаунтами ──
const msgs = () => DB.msgs || (DB.msgs = []);
// Сообщения общие на все городки. to: почта | 'all' (все в своём городке) | 'camp:<id>' (все в городке) | 'camp:*' (все городки)
const mCamp = (m) => m.camp || 'turan';
const campName = (id) => (CAMP_LIST.find((c) => c.id === id) || {}).title || id;
const myMsgs = () => msgs().filter((m) => m.from === me() || m.to === me() || m.to === 'camp:*' || m.to === 'camp:' + CAMP.id || (m.to === 'all' && mCamp(m) === CAMP.id));
const unread = () => myMsgs().filter((m) => m.from !== me() && !(m.read || []).includes(me())).length;
// число броней прямо на пункте меню «Брони» (просроченные — красным)
function navBadge() {
  const btn = document.querySelector('#side nav button[data-p="book"]');
  if (!btn) return;
  const all = bk(), n = all.length, late = all.filter(bkLate).length;
  let el = btn.querySelector('.nb');
  if (!n) { if (el) el.remove(); btn.removeAttribute('title'); return; }
  if (!el) { el = document.createElement('span'); btn.appendChild(el); }
  el.className = 'nb' + (late ? ' late' : '');
  el.textContent = n;
  btn.title = `Броней сейчас: ${n}${late ? `, из них просрочено: ${late}` : ''}`;
}
function msgBadge() {
  const b = $('#msg-btn');
  if (!b) return;
  const n = unread();
  b.innerHTML = ico('mail') + (n ? `<span class="n">${n}</span>` : '');
  b.title = n ? `Новых сообщений: ${n}` : 'Сообщения';
  if (n > (S.lastUnread ?? n)) toast('Новое сообщение');
  S.lastUnread = n;
}
// пользователи других городков: подгружаются при открытии окна сообщений
S.dir = S.dir || {};
const dirName = (e) => { for (const id in S.dir) if (S.dir[id][e]) return [S.dir[id][e].name || e, id]; return [userName(e), null]; };
const whoT = (e, camp) => {
  if (e === me()) return 'Вы';
  const [n, id] = (DB.roles || {})[e] ? [userName(e), CAMP.id] : dirName(e);
  const c = id || camp;
  return esc(n) + (c && c !== CAMP.id ? ` <span class="c">${esc(campName(c))}</span>` : '');
};
const toT = (m) => m.to === 'all' ? (mCamp(m) === CAMP.id ? 'всем' : 'всем в ' + esc(campName(mCamp(m))))
  : m.to === 'camp:*' ? 'всем городкам' : m.to.startsWith('camp:') ? 'всем в ' + esc(campName(m.to.slice(5)))
  : m.to === me() ? 'вам' : whoT(m.to);
function openMsgs(fetched) {
  S.open = null;
  if (!fetched && window.sbDirectory) window.sbDirectory().then((d) => { S.dir = d; if ($('#ms-to') && $('#ov').classList.contains('on')) openMsgs(true); });
  const keep = $('#ms-t') ? [$('#ms-to').value, $('#ms-t').value] : null;
  const own = Object.keys(DB.roles || {}).filter((e) => e !== me());
  const others = CAMP_LIST.filter((c) => c.id !== CAMP.id);
  const opt = (v, t) => `<option value="${esc(v)}">${esc(t)}</option>`;
  const sel = opt('all', 'Всем в ' + CAMP.title) + own.map((e) => opt(e, userName(e))).join('')
    + others.map((c) => `<optgroup label="${esc(c.title)}">${opt('camp:' + c.id, 'Всем в ' + c.title)}${Object.entries(S.dir[c.id] || {}).filter(([e]) => e !== me()).map(([e, u]) => opt(e, u.name || e)).join('')}</optgroup>`).join('')
    + opt('camp:*', 'Всем городкам');
  const L = myMsgs().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100);
  const isNew = (m) => m.from !== me() && !(m.read || []).includes(me());
  $('#md').innerHTML = `<div class="mh"><div><h2>Сообщения</h2><div class="mu">Вы: ${esc(userName(me()))} · ${esc(CAMP.title)}</div></div>
    <button class="b g ic x" onclick="closeM()">${ico('x')}</button></div>
    <div class="row end" style="margin:0">${fld('Кому', `<select id="ms-to" class="ro-ok">${sel}</select>`)}</div>
    <textarea id="ms-t" rows="3" style="width:100%;margin-top:10px" placeholder="Текст сообщения"></textarea>
    <div class="mf" style="margin-top:12px"><button class="b p ro-ok" onclick="sendMsg()">${ico('send', 'sm')}Отправить</button></div>
    <div class="sec-t" style="margin:20px 0 10px">Переписка</div>
    ${L.length ? `<div class="lst">${L.map((m) => `<div class="it msg${isNew(m) ? ' new' : ''}${m.from === me() ? ' mine' : ''}"><div style="flex:1;min-width:0">
      <div class="row" style="margin:0 0 4px;gap:8px"><b>${whoT(m.from, mCamp(m))}</b><span class="mu">→ ${toT(m)} · ${fdt(m.at)}</span>${isNew(m) ? '<span class="c a">новое</span>' : ''}</div>
      <div class="cm-t">${esc(m.text)}</div>${xmvBox(m)}</div></div>`).join('')}</div>` : '<div class="mu">Сообщений пока нет</div>'}`;
  if (keep) { if ([...$('#ms-to').options].some((o) => o.value === keep[0])) $('#ms-to').value = keep[0]; $('#ms-t').value = keep[1]; }
  $('#ov').classList.add('on');
  // отмечаем прочитанными
  let ch = false;
  myMsgs().forEach((m) => { if (isNew(m)) { (m.read ||= []).push(me()); ch = true; } });
  if (ch) { saveSoc(); S.lastUnread = 0; msgBadge(); }
}
// сообщение о переселении из другого городка: кнопка «Выселить» в городке, где человек ещё числится
const xmvFor = (m) => m.xmv && typeof m.xmv === 'object' && m.to === 'camp:' + CAMP.id;
function xmvPeople(m) {
  const X = m.xmv, ids = new Set((X.ids || []).map(String));
  const L = DB.people.filter((p) => ids.has(String(p.id)));
  return L.length ? L : DB.people.filter((p) => uiXSame(p, X));          // id сменился (повторный импорт) — по таб. № / имени
}
function xmvBox(m) {
  if (!xmvFor(m)) return '';
  if (m.xmvDone) return `<div class="mu" style="margin-top:6px">${ico('check', 'sm')} Выселен(а): ${esc(userName(m.xmvDone.by))}, ${fdt(m.xmvDone.at)}</div>`;
  const L = xmvPeople(m);
  if (!L.length) return '<div class="mu" style="margin-top:6px">У вас уже не числится</div>';
  return `<div class="row" style="margin:8px 0 0;gap:8px;align-items:center"><button class="b d s" onclick="xmvOut(${JSON.stringify(m.id)})">${ico('out', 'sm')}Выселить</button>
    <span class="mu">${L.map((p) => esc(nm(p)) + ' · ' + esc(kd(p.key))).join(', ')}</span></div>`;
}
async function xmvOut(id) {
  if (window.sbRole === 'viewer') return toast('Режим просмотра: выселять нельзя');
  const m = msgs().find((x) => String(x.id) === String(id));
  if (!m || !xmvFor(m)) return;
  const L = xmvPeople(m), to = campName(m.xmv.camp) + ', комната ' + m.xmv.room;
  if (!L.length) return toast('У вас уже не числится');
  const ok = await uiDialog({
    title: 'Выселить переселённого?',
    body: `<p>${L.map((p) => `<b>${esc(nm(p))}</b> из комнаты <b>${esc(kd(p.key))}</b>`).join('<br>')}</p><p>Теперь живёт в <b>${esc(to)}</b>.</p>`,
    ok: 'Выселить', danger: true,
  });
  if (!ok) return;
  L.forEach((p) => { uiGone(DB, p); log('Выселение (переселён)', `${nm(p)} из ${kd(p.key)} → ${to}`); });
  m.xmvDone = { by: me(), at: new Date().toISOString() };
  save();
  refresh();
  if ($('#ms-to') && $('#ov').classList.contains('on')) openMsgs(true);
  toast('Выселен(а): ' + L.map(nm).join(', '));
}
function sendMsg() {
  const text = $('#ms-t').value.trim();
  if (!text) return toast('Напишите сообщение');
  msgs().push({ id: newId(), from: me(), camp: CAMP.id, to: $('#ms-to').value, text, at: new Date().toISOString(), read: [me()] });
  $('#ms-t').value = '';
  saveSoc(); openMsgs(true); toast('Отправлено');
}

// ── пользователи и роли (Данные → Пользователи) ──
const ROLE_T = { editor: 'Полный доступ', viewer: 'Только просмотр' };
// администраторы (таблица admins в Supabase) — их видят все, а изменить с сайта не может никто, и сам администратор тоже
const admList = () => Object.entries((window.sbAdmins && sbAdmins()) || {}).sort((a, b) => a[0].localeCompare(b[0]));
const isAdm = (e) => admList().some(([x]) => x === e);
// когда администратор назначен, список пользователей меняет только он (так же проверяет и сервер)
const usrCan = () => !admList().length || !!window.sbIsAdmin;
const USR_NO = 'Пользователей и роли меняет только администратор';
function usersCard() {
  const R = DB.roles || {}, L = Object.entries(R).filter(([e]) => !isAdm(e)).sort((a, b) => a[0].localeCompare(b[0])), A = admList(), can = usrCan();
  return `<div class="card edit"><h4>${ico('shield', 'sm')}Пользователи и доступ ${uiTip('Пока список пуст — у всех полный доступ. Когда он заполнен, аккаунты, которых в нём нет, могут только смотреть. «Только просмотр» — видит всё, оставляет комментарии к комнатам и пишет сообщения, но ничего не меняет. Имя из списка показывается в истории изменений («Кто»). Администратор назначается только в Supabase и с сайта не меняется.')}</h4>
    <div class="mu">Вы вошли как <b>${esc(me())}</b>${window.sbIsOwner ? ' · владелец' : window.sbIsAdmin ? ' · администратор' : ''}.</div>
    ${A.length ? `<div class="lst" style="margin-top:12px">${A.map(([e, u]) => `<div class="it"><div style="flex:1;min-width:180px"><b>${esc(u.name || e)}</b><div class="mu">${esc(e)}${e === me() ? ' · это вы' : ''}</div></div>
      <span class="adm-lock" title="Меняется только в Supabase">${ico('shield', 'sm')}Администратор</span></div>`).join('')}</div>` : ''}
    ${L.length ? `<div class="lst" style="margin-top:12px">${L.map(([e, u]) => `<div class="it"><div style="flex:1;min-width:180px"><b>${esc(u.name || e)}</b><div class="mu">${esc(e)}${e === me() ? ' · это вы' : ''}</div></div>
      ${can ? `<select onchange="usrSet(decodeURIComponent('${qa(e)}'),this.value)" style="width:180px">${Object.entries(ROLE_T).map(([v, t]) => `<option value="${v}" ${u.role === v ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <button class="b s d ic" title="Убрать" onclick="usrDel(decodeURIComponent('${qa(e)}'))">${ico('x', 'sm')}</button>` : `<span class="mu">${ROLE_T[u.role] || ROLE_T.editor}</span>`}</div>`).join('')}</div>` : ''}
    ${can ? `<div class="grid3" style="margin-top:12px">${fld('Почта аккаунта', '<input id="u-e" type="email" placeholder="admin@example.com">')}${fld('Имя', '<input id="u-n" placeholder="Например, Админ">')}${fld('Доступ', `<select id="u-r">${Object.entries(ROLE_T).map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select>`)}</div>
    <div class="mf"><button class="b p" onclick="usrAdd()">${ico('plus', 'sm')}Добавить</button></div>` : `<div class="mu" style="margin-top:12px">${USR_NO}.</div>`}</div>`;
}
function usrAdd() {
  if (!usrCan()) return toast(USR_NO);
  const e = $('#u-e').value.trim().toLowerCase(), n = $('#u-n').value.trim(), r = $('#u-r').value;
  if (!/^\S+@\S+\.\S+$/.test(e)) return toast('Укажите почту аккаунта');
  if (isAdm(e)) return toast('Это администратор — его доступ на сайте не меняется');
  const R = (DB.roles = { ...(DB.roles || {}) });
  // первым в список всегда попадает текущий пользователь с полным доступом — чтобы не потерять права (администратору не нужно)
  if (window.sbEmail && !window.sbIsAdmin && !R[window.sbEmail] && e !== window.sbEmail) R[window.sbEmail] = { role: 'editor', name: '' };
  R[e] = { role: r, name: n };
  log('Доступ', `${e}: ${ROLE_T[r]}`); save(); pData(); toast('Добавлен: ' + e);
}
function usrSet(e, r) {
  if (!usrCan() || isAdm(e)) { toast(isAdm(e) ? 'Доступ администратора на сайте не меняется' : USR_NO); return pData(); }
  if (e === me() && r === 'viewer' && !confirm('Вы снимаете полный доступ с себя. Продолжить?')) return pData();
  DB.roles = { ...(DB.roles || {}), [e]: { ...(DB.roles || {})[e], role: r } };
  log('Доступ', `${e}: ${ROLE_T[r]}`); save(); pData();
}
function usrDel(e) {
  if (!usrCan() || isAdm(e)) return toast(isAdm(e) ? 'Администратора с сайта не убрать' : USR_NO);
  // себя: если в списке останутся другие, у вас будет только просмотр, и вернуть доступ сможет только другой администратор
  const self = e === me() && Object.keys(DB.roles || {}).some((x) => x !== e);
  if (!confirm(self ? `Вы убираете из списка себя (${e}). После этого у вас останется только просмотр, вернуть полный доступ сможет только другой пользователь с полным доступом. Продолжить?` : 'Убрать ' + e + ' из списка?')) return;
  const R = { ...(DB.roles || {}) }; delete R[e]; DB.roles = R;
  log('Доступ', `${e}: убран`); save(); pData();
}

// ───────── АДМИНИСТРАТОР: все городки и сервер (только просмотр) ─────────
// Данные других городков читаются из облака (их таблицы rooms, people, book, kv, comments, hist), ничего не меняется.
const ADM = { busy: false, d: null, err: '' };
const ADM_T = ['rooms', 'people', 'assign', 'book', 'enc', 'kv', 'comments', 'hist'];
const ADM_SH = ['msgs', 'rates'];                       // общие на все городки
// адрес сайта другого городка: тот же адрес, ADR_TURAN → ADR_PERMANENT / ADR_KEREGE
const admUrl = (c) => { const u = location.href.split('#')[0]; return /ADR_(TURAN|PERMANENT|KEREGE)/i.test(u) ? u.replace(/ADR_(TURAN|PERMANENT|KEREGE)/i, 'ADR_' + c.name) : ''; };
async function admLoad() {
  if (ADM.busy || !window.sbIsAdmin) return;
  ADM.busy = true; ADM.err = '';
  admAcc();                                         // аккаунты (для смены пароля) — отдельно, не задерживает остальное
  admBk();                                          // резервные копии всех городков
  if (S.page === 'admin') pAdmin();
  try {
    if (!window.sbCamp || !sbCamp.ok()) throw new Error('нет связи с облаком');
    const t0 = iso(new Date());
    const camps = await Promise.all(CAMP_LIST.map(async (c) => {
      const get = async (t) => { try { return await sbCamp.fetch(c.prefix, t); } catch (e) { return null; } };
      const cnt = async (t, p = c.prefix) => { try { return await sbCamp.count(p, t); } catch (e) { return null; } };
      const [rooms, people, book, kv, comments] = await Promise.all(['rooms', 'people', 'book', 'kv', 'comments'].map(get));
      let hist = null;
      try { hist = await sbCamp.hist(c.prefix, 300); } catch (e) { hist = null; }
      const kvv = (id) => ((kv || []).find((r) => r.id === id)?.data || {}).v;
      if (!hist) hist = (kvv('hist') || []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const counts = {}; await Promise.all(ADM_T.map(async (t) => (counts[t] = await cnt(t))));
      const D = (L) => (L || []).map((r) => r.data).filter(Boolean);
      const P = D(people).filter((p) => !p.gone), B = D(book), N = (rooms || []).length;   // выселенные (gone) — в той же таблице, не считаем
      const last = {};
      hist.forEach((h) => { const k = /^Импорт ADR/.test(h.a) ? 'ADR' : /People On Board/.test(h.a) ? 'POB' : /^Импорт WFM/.test(h.a) ? 'WFM' : /^Справочник сотрудников/.test(h.a) ? 'Справочник' : /^Отчёт закрыт/.test(h.a) ? 'Отчёт дня' : ''; if (k && !last[k]) last[k] = h; });
      return { c, ok: rooms != null && people != null, rooms: N, places: N * 2, people: P.length, free: Math.max(0, N * 2 - P.length),
        out0: P.filter((p) => p.out && p.out <= t0).length, book: B.filter((b) => !b.co).length, cobook: B.filter((b) => b.co).length, book0: B.filter((b) => b.from === t0).length,
        cm: D(comments).filter((x) => !x.done).length, roles: kvv('roles') || {}, hist: hist.slice(0, 15), last, counts, url: c.id === CAMP.id ? '' : admUrl(c) };
    }));
    const shared = {}; await Promise.all(ADM_SH.map(async (t) => { try { shared[t] = await sbCamp.count('', t); } catch (e) { shared[t] = null; } }));
    ADM.d = { at: new Date().toISOString(), camps, shared };
  } catch (e) { ADM.err = e.message || String(e); }
  finally { ADM.busy = false; }
  if (S.page === 'admin') pAdmin();
}
// ── аккаунты и пароли: новый пароль без писем на почту (supabase/admin_password.sql) ──
async function admAcc() {
  if (!window.sbIsAdmin) return;
  ADM.acc = null; ADM.accErr = '';
  try { ADM.acc = await sbRpc('admin_users'); }
  catch (e) { ADM.accErr = e.message === 'NOFN' ? 'NOFN' : e.message; }
  if (S.page === 'admin' && !ADM.busy) pAdmin();
}
const pwGen = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint32Array(10)); return [...r].map((x) => A[x % A.length]).join(''); };
async function admPw(e0) {
  const e = decodeURIComponent(e0);
  if (!window.sbIsAdmin) return;
  if (!window.sbIsOwner) return toast('Пароли меняет только владелец');
  ADM.pw = pwGen();
  const ok = await uiDialog({ title: 'Новый пароль', ok: 'Сменить пароль',
    body: `<p>Аккаунт <b>${esc(e)}</b>${userName(e) !== e ? ' · ' + esc(userName(e)) : ''}.</p>
      <div class="row" style="gap:6px;margin:0"><input id="adm-pw" value="${esc(ADM.pw)}" oninput="ADM.pw=this.value" autocomplete="new-password" style="flex:1;font-family:monospace;font-size:16px">
      <button class="b ro-ok" type="button" onclick="ADM.pw=pwGen();$('#adm-pw').value=ADM.pw">Другой</button></div>
      <p class="mu" style="margin-top:8px">Не короче 8 символов. Перепишите пароль и передайте сотруднику — после смены его посмотреть будет нельзя. ${e === me() ? 'Это ваш аккаунт: войдите с новым паролем в следующий раз.' : 'Все входы этого аккаунта на других компьютерах завершатся.'}</p>` });
  if (!ok) return;
  const pw = String(ADM.pw || '').trim(); ADM.pw = '';
  if (pw.length < 8) return toast('Пароль — не короче 8 символов');
  try { await sbRpc('admin_set_password', { p_email: e, p_password: pw }); }
  catch (x) { return alert(x.message === 'NOFN' ? 'На сервере нет функции смены пароля. Выполните supabase/admin_password.sql в Supabase → SQL Editor.' : 'Пароль не изменён: ' + x.message); }
  log('Пароль', `${e}: пароль изменён владельцем`);           // сам пароль в историю не пишется
  save();
  toast('Пароль изменён: ' + e);
}
// ── резервные копии всех городков (только администратор) ──
async function admBk() {
  if (!window.sbIsAdmin || !window.sbBackup) return;
  ADM.bk = null; ADM.bkErr = '';
  try { ADM.bk = await sbBackup.list(); } catch (e) { ADM.bkErr = e.message; }
  if (S.page === 'admin' && !ADM.busy) pAdmin();
}
async function admBkGet(id) {
  try {
    const d = await sbBackup.get(id);
    if (!d || !d.db) return alert('Копия пуста');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(d.db)], { type: 'application/json' }));
    a.download = id.replace(/_(\d{4}-\d\d-\d\d)$/, '_backup_$1') + '.json'; a.click();
    toast('Скачано: ' + id);
  } catch (e) { alert('Не удалось скачать: ' + e.message); }
}
function admBkCard() {
  const L = ADM.bk, ttl = (c) => (CAMP_LIST.find((x) => x.id === c) || {}).title || c;
  const body = ADM.bkErr === 'NOTABLE' ? '<div class="mu">Чтобы при закрытии отчёта сохранялась копия в облако, выполните один раз <b>supabase/backups.sql</b> в Supabase → SQL Editor.</div>'
    : ADM.bkErr ? `<div class="mu" style="color:var(--rd)">Ошибка: ${esc(ADM.bkErr)}</div>`
    : !L ? '<div class="mu">Загрузка…</div>'
    : !L.length ? '<div class="mu">Копий пока нет — первая появится при закрытии отчёта дня.</div>'
    : `<table class="adm-t"><tr><th>Городок</th><th>Отчёт за</th><th>Сохранена</th><th>Кто</th><th class="n">Размер</th><th></th></tr>${L.map((b) => `<tr><td>${esc(ttl(b.camp))}</td><td>${uiFdy(b.day)}</td><td>${fdt(b.updated_at)}</td><td>${esc(userName(b.created_by || ''))}</td><td class="n">${b.size ? Math.round(b.size / 1024) + ' КБ' : '—'}</td>
        <td>${b.size === 0 ? '<span class="mu">только сводка</span>' : `<button class="b s ro-ok" onclick="admBkGet('${esc(b.id)}')">${ico('down', 'sm')}Скачать</button>`}</td></tr>`).join('')}</table>`;
  return `<div class="card"><h4>${ico('db', 'sm')}Резервные копии ${uiTip('Копия базы городка сохраняется в облако при каждом закрытии отчёта дня (одна на городок и день; полная копия хранится 45 дней, затем остаётся только сводка дня для «Сводки» и «Койко-дней»). Скачанный файл восстанавливается на странице «Данные → Отчёт и копии → Восстановить из файла». Удалить копию с сайта нельзя.')}</h4>${body}</div>`;
}
function admAccCard() {
  const L = ADM.acc, dt = (s) => (s ? fdt(s) : '—');
  const body = ADM.accErr === 'NOFN' ? '<div class="mu">Чтобы менять пароли с сайта, выполните один раз <b>supabase/admin_password.sql</b> в Supabase → SQL Editor.</div>'
    : ADM.accErr ? `<div class="mu" style="color:var(--rd,#d33)">Ошибка: ${esc(ADM.accErr)}</div>`
    : !L ? '<div class="mu">Загрузка…</div>'
    : `<table class="adm-t"><tr><th>Почта (логин)</th><th>Имя</th><th>Последний вход</th><th></th></tr>${L.map((u) => { const e = String(u.email || '').toLowerCase(), a = isAdm(e), lock = !window.sbIsOwner;
        return `<tr><td>${esc(e)}${a ? ` <span class="adm-lock">${ico('shield', 'sm')}администратор</span>` : ''}</td><td>${esc(userName(e) !== e ? userName(e) : '')}</td><td>${dt(u.last_sign_in_at)}</td>
        <td>${lock ? '<span class="mu">меняет владелец</span>' : `<button class="b s ro-ok" onclick="admPw('${encodeURIComponent(e)}')">${ico('shield', 'sm')}Сменить пароль</button>`}</td></tr>`; }).join('')}</table>`;
  return `<div class="card"><h4>${ico('shield', 'sm')}Аккаунты и пароли ${uiTip('Все аккаунты входа (Supabase → Authentication → Users). «Сменить пароль» — новый пароль без писем на почту: почта-логин может быть и несуществующей. Менять пароли может только владелец системы. Посмотреть старый пароль нельзя никому — его можно только заменить.')}</h4>${body}</div>`;
}
// ───────── АДМИНИСТРАТОР: «Сводка» и «Койко-дни» ─────────
// Источник — краткие сводки дней (backups.stat), которые сохраняются при каждом «Закрыть отчёт».
// Один человек в сводке дня = одна ночь = один койко-день. День без закрытого отчёта — «нет данных».
const ADM_TABS = [['ov', 'Обзор'], ['sum', 'Сводка'], ['bd', 'Койко-дни']];
const ADM_CLR = { turan: 'var(--s1)', permanent: 'var(--s2)', kerege: 'var(--s3)' };   // цвет закреплён за городком
const admTabBar = () => `<div class="bar dt-bar adm-tabs">${ADM_TABS.map(([k, t]) => `<button class="pill ro-ok ${(ADM.tab || 'ov') === k ? 'on' : ''}" onclick="admTab('${k}')">${t}</button>`).join('')}</div>`;
function admTab(k) { ADM.tab = k; pAdmin(); }
const ST = (ADM.st = { n: 30, from: '', to: '', camp: 'all', q: '', open: {}, rows: null, key: '', busy: false, err: '' });
function stDays(from, to) { const L = []; for (let d = from; d <= to && L.length < 800; d = uiAddDays(d, 1)) L.push(d); return L; }
// сводка из полной копии — для копий, сохранённых до появления сводок
function stFromDb(db, D) {
  const E = (db.enc || []).filter((e) => e.date === D && e.done && !e.del);
  return { v: 1, cap: Object.keys(db.rooms || {}).length * 2, p: (db.people || []).map((p) => [p.emp || '', p.name || '', p.sur || '', p.comp || '', p.key || '', p.dept || '']),
    in: E.filter((e) => e.type === 'in').length, out: E.filter((e) => e.type === 'out').length };
}
async function stLoad(from, to) {
  const key = from + '|' + to;
  if (ST.busy || (ST.key === key && ST.rows)) return;
  ST.busy = true; ST.err = ''; ST.key = key; ST.rows = null;
  try {
    if (!window.sbBackup || !sbBackup.stats) throw new Error('нет связи с облаком');
    const R = await sbBackup.stats(from, to);
    for (const r of R.filter((x) => !x.stat).slice(0, 60)) {          // старые копии без сводки — считаем по полной копии
      try { const d = await sbBackup.get(r.id); if (d && d.db) r.stat = stFromDb(d.db, r.day); } catch (e) {}
    }
    ST.rows = R.filter((r) => r.stat && Array.isArray(r.stat.p));
  } catch (e) { ST.err = e.message; ST.key = ''; }
  ST.busy = false;
  if (S.page === 'admin' && ADM.tab !== 'ov') pAdmin();
}
const stCamps = () => CAMP_LIST.filter((c) => ST.camp === 'all' || c.id === ST.camp);
const stErr = () => (ST.err === 'NOTABLE' || ST.err === 'NOSTAT'
  ? '<div class="mu">Выполните один раз <b>supabase/backups.sql</b> в Supabase → SQL Editor (скрипт можно запускать повторно) — тогда при каждом закрытии отчёта будет сохраняться сводка дня.</div>'
  : `<div class="mu" style="color:var(--rd)">Ошибка: ${esc(ST.err)}</div>`);
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
function stByCamp(days) {
  const M = {};
  CAMP_LIST.forEach((c) => (M[c.id] = {}));
  (ST.rows || []).forEach((r) => { if (M[r.camp] && days.includes(r.day)) M[r.camp][r.day] = r.stat; });
  return M;
}

// ── Сводка: загрузка по дням, заезды и выезды ──
function pAdmSum() {
  const to = today(), from = uiAddDays(to, -(ST.n - 1)), days = stDays(from, to);
  const bar = `${admTabBar()}<div class="bar">${[7, 30, 90].map((n) => `<button class="pill ro-ok ${ST.n === n ? 'on' : ''}" onclick="ADM.st.n=${n};pAdmin()">${n} дней</button>`).join('')}
    <button class="b ro-ok" onclick="ADM.st.key='';ADM.st.err='';pAdmin()">${ico('undo', 'sm')}Обновить</button>
    <span class="mu">${uiFdy(from)} — ${uiFdy(to)} · по закрытым отчётам дня</span></div>`;
  if (!ST.rows || ST.key !== from + '|' + to) {
    $('#main').innerHTML = bar + (ST.err ? stErr() : '<div class="mu">Загружаем сводки дней…</div>');
    if (!ST.err) stLoad(from, to);
    return;
  }
  const M = stByCamp(days), C = CAMP_LIST;
  const kpi = C.map((c) => {
    const D = days.filter((d) => M[c.id][d]), last = D.length ? M[c.id][D[D.length - 1]] : null;
    const avg = D.length ? Math.round(D.reduce((s, d) => s + pct(M[c.id][d].p.length, M[c.id][d].cap), 0) / D.length) : null;
    const io = D.reduce((s, d) => [s[0] + (M[c.id][d].in || 0), s[1] + (M[c.id][d].out || 0)], [0, 0]);
    return `<div class="kpi st-k"><div class="l"><span class="st-sw" style="background:${ADM_CLR[c.id]}"></span>${esc(c.title)}</div>
      ${last ? `<div class="v">${pct(last.p.length, last.cap)}%</div><div class="s">занято ${last.p.length} из ${last.cap} на ${uiFdy(D[D.length - 1])}</div>
      <div class="s">средняя загрузка ${avg}% · заехало ${io[0]} · выехало ${io[1]}</div>` : '<div class="v">—</div>'}
      <div class="s">отчётов за период: ${D.length} из ${days.length}</div></div>`;
  }).join('');
  const any = C.some((c) => days.some((d) => M[c.id][d]));
  const tbl = tw(['Дата', ...C.flatMap((c) => [[esc(c.title) + ': занято', 'n'], ['%', 'n'], ['заезд', 'n'], ['выезд', 'n']])],
    days.slice().reverse().map((d) => `<tr><td>${uiFdy(d)}</td>${C.map((c) => { const s = M[c.id][d];
      return s ? `<td class="n">${s.p.length} / ${s.cap}</td><td class="n">${pct(s.p.length, s.cap)}%</td><td class="n">${s.in || 0}</td><td class="n">${s.out || 0}</td>`
        : '<td class="n mu" colspan="4">нет отчёта</td>'; }).join('')}</tr>`).join(''));
  $('#main').innerHTML = bar + `<div class="kpis st-kpis">${kpi}</div>` + (any
    ? `<div class="card st-ch"><h4>${ico('grid', 'sm')}Загрузка городков, % занятых мест ${uiTip('Доля занятых мест на момент закрытия отчёта дня. Разрыв линии — день без закрытого отчёта.')}</h4>${stChart(days, M)}</div>
       <div class="sec-t" style="margin:18px 0 8px">По дням</div>${tbl}`
    : '<div class="card"><div class="mu">За этот период нет сводок. Они появляются при каждом «Закрыть отчёт» (после выполнения <b>supabase/backups.sql</b>).</div></div>');
}
// линейный график: x — дни, y — 0–100 %; у каждой линии подпись на конце, наведение — значения за день
function stChart(days, M) {
  const W = 900, H = 260, L = 40, R = 110, T = 12, B = 28, iw = W - L - R, ih = H - T - B, n = days.length;
  const x = (i) => L + (n < 2 ? iw / 2 : (i / (n - 1)) * iw), y = (v) => T + ih - (v / 100) * ih;
  let g = '';
  [0, 25, 50, 75, 100].forEach((v) => { g += `<line x1="${L}" x2="${L + iw}" y1="${y(v)}" y2="${y(v)}" class="st-grid"/><text x="${L - 8}" y="${y(v) + 4}" class="st-ax" text-anchor="end">${v}%</text>`; });
  const step = Math.max(1, Math.ceil(n / 8));
  days.forEach((d, i) => { if ((i % step === 0 && (n - 1 - i >= step / 2 || i === 0)) || i === n - 1) g += `<text x="${x(i)}" y="${H - 8}" class="st-ax" text-anchor="middle">${d.slice(8, 10)}.${d.slice(5, 7)}</text>`; });
  const ends = [];
  CAMP_LIST.forEach((c) => {
    let path = '', pen = false, lastI = -1;
    days.forEach((d, i) => { const s = M[c.id][d]; if (!s) { pen = false; return; } path += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(pct(s.p.length, s.cap)).toFixed(1); pen = true; lastI = i; });
    if (lastI < 0) return;
    const v = pct(M[c.id][days[lastI]].p.length, M[c.id][days[lastI]].cap);
    g += `<path d="${path}" class="st-ln" style="stroke:${ADM_CLR[c.id]}"/>`;
    days.forEach((d, i) => { const s = M[c.id][d], pv = s && !(M[c.id][days[i - 1]] || M[c.id][days[i + 1]]); if (pv) g += `<circle cx="${x(i)}" cy="${y(pct(s.p.length, s.cap))}" r="4" style="fill:${ADM_CLR[c.id]}" class="st-dot"/>`; });
    ends.push({ c, x: x(lastI), y: y(v), v });
  });
  ends.sort((a, b) => a.y - b.y).forEach((e, i, A) => { if (i && e.y - A[i - 1].y < 14) e.y = A[i - 1].y + 14; });   // подписи не налезают
  ends.forEach((e) => { g += `<text x="${L + iw + 8}" y="${e.y + 4}" class="st-lb">${esc(e.c.title.replace(/ Camp$/, ''))} ${e.v}%</text>`; });
  ADM.ch = { days, M, x0: L, iw, n, W };
  const leg = CAMP_LIST.map((c) => `<span class="st-lg"><i style="background:${ADM_CLR[c.id]}"></i>${esc(c.title)}</span>`).join('');
  return `<div class="st-legend">${leg}</div><div class="st-wrap" onmousemove="stHover(event)" onmouseleave="stHover()">
    <svg viewBox="0 0 ${W} ${H}" class="st-svg" role="img" aria-label="Загрузка городков по дням">${g}<line id="st-x" class="st-xh" y1="${T}" y2="${T + ih}" x1="-10" x2="-10"/></svg>
    <div id="st-tip" class="st-tip"></div></div>`;
}
function stHover(ev) {
  const tip = $('#st-tip'), xl = $('#st-x'), C = ADM.ch;
  if (!tip || !C) return;
  if (!ev) { tip.style.display = 'none'; xl.setAttribute('x1', -10); xl.setAttribute('x2', -10); return; }
  const r = ev.currentTarget.getBoundingClientRect(), sx = ((ev.clientX - r.left) / r.width) * C.W;
  const i = Math.max(0, Math.min(C.n - 1, Math.round(C.n < 2 ? 0 : ((sx - C.x0) / C.iw) * (C.n - 1)))), d = C.days[i];
  const px = C.x0 + (C.n < 2 ? C.iw / 2 : (i / (C.n - 1)) * C.iw);
  xl.setAttribute('x1', px); xl.setAttribute('x2', px);
  tip.innerHTML = `<b>${uiFdy(d)}</b>` + CAMP_LIST.map((c) => { const s = C.M[c.id][d];
    return `<div><i style="background:${ADM_CLR[c.id]}"></i>${esc(c.title)}: ${s ? `${pct(s.p.length, s.cap)}% · ${s.p.length} из ${s.cap}` : 'нет отчёта'}</div>`; }).join('');
  tip.style.display = 'block';
  const left = (px / C.W) * r.width;
  tip.style.left = Math.min(r.width - 230, Math.max(0, left + 12)) + 'px';
}

// ── Койко-дни: человек в сводке дня = 1 койко-день ──
const stCo = (s) => String(s || '').trim().replace(/\s+/g, ' ');
function stBeds(days) {
  const M = stByCamp(days), co = {}, pp = {}, miss = {};
  stCamps().forEach((c) => {
    miss[c.id] = days.filter((d) => !M[c.id][d]);
    days.forEach((d) => {
      const s = M[c.id][d];
      if (!s) return;
      s.p.forEach(([emp, name, sur, comp, key]) => {
        const e = normEmp(emp), id = e ? 'e' + e : 'n' + (name + ' ' + sur).split(/\s+/).filter(Boolean).map(uiNrm).sort().join(' ');
        const cn = stCo(comp) || 'Без компании', ck = cn.toLowerCase();
        const C = (co[ck] ||= { name: cn, n: 0, ppl: new Set(), camps: {} });
        C.n++; C.ppl.add(id); C.camps[c.id] = (C.camps[c.id] || 0) + 1;
        const P = (pp[id] ||= { name: (name + ' ' + sur).trim(), emp: emp || '', comp: cn, ck, n: 0, camps: new Set(), first: d, last: d, keys: new Set() });
        P.n++; P.camps.add(c.id); P.comp = cn; P.ck = ck; if (d < P.first) P.first = d; if (d > P.last) P.last = d; if (key) P.keys.add(c.id + ':' + key);
      });
    });
  });
  return { co: Object.entries(co).map(([k, v]) => ({ k, ...v })).sort((a, b) => b.n - a.n), pp: Object.values(pp), miss };
}
function pAdmBeds() {
  if (!ST.from) { ST.to = today(); ST.from = ST.to.slice(0, 8) + '01'; }
  if (ST.from > ST.to) [ST.from, ST.to] = [ST.to, ST.from];
  const days = stDays(ST.from, ST.to);
  const bar = `${admTabBar()}<div class="bar">
    ${fld('С', `<input type="date" value="${ST.from}" onchange="ADM.st.from=this.value;pAdmin()">`)}${fld('По', `<input type="date" value="${ST.to}" onchange="ADM.st.to=this.value;pAdmin()">`)}
    ${fld('Городок', `<select class="ro-ok" onchange="ADM.st.camp=this.value;pAdmin()"><option value="all">Все городки</option>${CAMP_LIST.map((c) => `<option value="${c.id}" ${ST.camp === c.id ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select>`)}
    ${fld('Компания или ФИО', `<input id="bd-q" value="${esc(ST.q)}" placeholder="Найти…" oninput="ADM.st.q=this.value;clearTimeout(window.bdT);window.bdT=setTimeout(()=>{pAdmin();const x=$('#bd-q');if(x){x.focus();x.setSelectionRange(x.value.length,x.value.length)}},250)">`)}
    <button class="b ro-ok" onclick="ADM.st.key='';ADM.st.err='';pAdmin()">${ico('undo', 'sm')}Обновить</button>
    <button class="b p ro-ok" onclick="bdExport()" ${ST.rows ? '' : 'disabled'}>${ico('down', 'sm')}Скачать Excel</button>
    <button class="b p ro-ok" onclick="bdBreakdown()" ${ST.rows ? '' : 'disabled'} title="Таблица по дням: организация, ФИО, департамент, 1 — ночевал">${ico('down', 'sm')}Breakdown by Company</button></div>`;
  if (!ST.rows || ST.key !== ST.from + '|' + ST.to) {
    $('#main').innerHTML = bar + (ST.err ? stErr() : '<div class="mu">Загружаем сводки дней…</div>');
    if (!ST.err) stLoad(ST.from, ST.to);
    return;
  }
  const R = stBeds(days), q = ST.q.trim();
  const hitP = (p) => !q || uiFind(q, p.name + ' ' + p.emp + ' ' + p.comp);
  const L = R.co.filter((c) => !q || uiFind(q, c.name) || R.pp.some((p) => p.ck === c.k && hitP(p)));
  const tot = R.co.reduce((s, c) => s + c.n, 0), totP = R.pp.length, C = stCamps();
  const miss = C.map((c) => { const m = R.miss[c.id]; return `<div>${esc(c.title)}: отчётов ${days.length - m.length} из ${days.length}${m.length ? ` <span class="mu">· нет данных: ${m.slice(0, 8).map(uiFdy).join(', ')}${m.length > 8 ? ` и ещё ${m.length - 8}` : ''}</span>` : ''}</div>`; }).join('');
  ST.coL = L.map((c) => c.k);
  const rows = L.map((c) => {
    const open = ST.open[c.k], P = open ? R.pp.filter((p) => p.ck === c.k && hitP(p)).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)) : [];
    return `<tr class="bd-co" onclick="bdOpen(${L.indexOf(c)})" style="cursor:pointer">
      <td><b>${open ? '▾' : '▸'} ${esc(c.name)}</b></td><td class="n">${c.ppl.size}</td><td class="n"><b>${c.n}</b></td>${C.length > 1 ? C.map((x) => `<td class="n">${c.camps[x.id] || '—'}</td>`).join('') : ''}</tr>`
      + P.map((p) => `<tr class="bd-p"><td style="padding-left:28px">${esc(p.name)}${p.emp ? ` <span class="mu">· таб. ${esc(p.emp)}</span>` : ''} <span class="mu">· ${uiFdy(p.first)} — ${uiFdy(p.last)}</span></td><td></td><td class="n">${p.n}</td>${C.length > 1 ? C.map((x) => `<td class="n mu">${p.camps.has(x.id) ? '✓' : ''}</td>`).join('') : ''}</tr>`).join('');
  }).join('');
  $('#main').innerHTML = bar + `<div class="kpis"><div class="kpi"><div class="l">Койко-дней</div><div class="v">${tot}</div><div class="s">${uiFdy(ST.from)} — ${uiFdy(ST.to)}</div></div>
      <div class="kpi"><div class="l">Человек</div><div class="v">${totP}</div><div class="s">прожили хотя бы одну ночь</div></div>
      <div class="kpi"><div class="l">Компаний</div><div class="v">${R.co.length}</div></div></div>
    <div class="card" style="margin-bottom:16px"><h4>${ico('clock', 'sm')}Полнота данных ${uiTip('Койко-дни считаются по закрытым отчётам дня: каждый, кто жил в городке на момент закрытия отчёта, — одна ночь. Если отчёт за день не закрыт, ночи этого дня не учтены.')}</h4>${miss}</div>`
    + (L.length ? tw(['Компания', ['Человек', 'n'], ['Койко-дней', 'n'], ...(C.length > 1 ? C.map((c) => [esc(c.title.replace(/ Camp$/, '')), 'n']) : [])], rows) : '<div class="mu">Нет данных за период</div>');
}
async function bdExport() {
  if (typeof ExcelJS === 'undefined') return alert('Библиотека ExcelJS не загрузилась (нужен интернет). Обновите страницу.');
  const days = stDays(ST.from, ST.to), R = stBeds(days), C = stCamps(), wb = new ExcelJS.Workbook();
  const sheet = (name, head, rows, widths) => {
    const ws = wb.addWorksheet(name);
    ws.addRow(head).font = { bold: true };
    rows.forEach((r) => ws.addRow(r));
    widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: head.length } };
  };
  const ct = (id) => (CAMP_LIST.find((c) => c.id === id) || {}).title || id;
  sheet('По компаниям', ['Компания', 'Человек', 'Койко-дней', ...C.map((c) => c.title)], R.co.map((c) => [c.name, c.ppl.size, c.n, ...C.map((x) => c.camps[x.id] || 0)]), [40, 10, 12, ...C.map(() => 16)]);
  sheet('По людям', ['ФИО', 'Таб. №', 'Компания', 'Городок', 'Койко-дней', 'Первая ночь', 'Последняя ночь'],
    R.pp.sort((a, b) => a.comp.localeCompare(b.comp) || b.n - a.n).map((p) => [p.name, p.emp, p.comp, [...p.camps].map(ct).join(', '), p.n, uiFdy(p.first), uiFdy(p.last)]), [32, 12, 36, 22, 12, 14, 14]);
  const M = stByCamp(days);
  sheet('По дням', ['Дата', ...C.flatMap((c) => [c.title + ': ночевали', 'мест'])], days.map((d) => [uiFdy(d), ...C.flatMap((c) => (M[c.id][d] ? [M[c.id][d].p.length, M[c.id][d].cap] : ['нет отчёта', '']))]), [12, ...C.flatMap(() => [24, 8])]);
  const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = `ADR_bed-days_${ST.from}_${ST.to}${ST.camp === 'all' ? '' : '_' + ST.camp}.xlsx`; a.click();
  toast('Скачано: койко-дни ' + uiFdy(ST.from) + ' — ' + uiFdy(ST.to));
}
function bdOpen(i) { const k = (ST.coL || [])[i]; if (k == null) return; ST.open[k] = !ST.open[k]; pAdmin(); }
// «Breakdown by Company» — как отчёт системы заявок: по организациям, человек в строке, 1 за каждую ночь, итоги
async function bdBreakdown() {
  if (typeof ExcelJS === 'undefined') return alert('Библиотека ExcelJS не загрузилась (нужен интернет). Обновите страницу.');
  const days = stDays(ST.from, ST.to);
  if (days.length > 93) return alert('Слишком длинный период: не больше 93 дней.');
  const M = stByCamp(days), C = stCamps(), org = {}, noRep = new Set(days.filter((d) => !C.some((c) => M[c.id][d])));
  C.forEach((c) => days.forEach((d) => (M[c.id][d] ? M[c.id][d].p : []).forEach(([emp, name, sur, comp, key, dept]) => {
    const on = stCo(comp).toUpperCase() || 'БЕЗ КОМПАНИИ', e = normEmp(emp);
    const pid = e ? 'e' + e : 'n' + (name + ' ' + sur).split(/\s+/).filter(Boolean).map(uiNrm).sort().join(' ');
    const O = (org[on] ||= {}), P = (O[pid] ||= { name: [name, sur].filter(Boolean).join(', '), dept: '', n: new Set() });
    P.n.add(d); if (dept) P.dept = dept;
  })));
  const orgs = Object.entries(org).map(([o, P]) => ({ o, L: Object.values(P).sort((a, b) => a.name.localeCompare(b.name)) }))
    .map((x) => ({ ...x, tot: x.L.reduce((s, p) => s + p.n.size, 0) })).sort((a, b) => b.tot - a.tot || a.o.localeCompare(b.o));
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('Breakdown by Company'), D0 = 5, last = D0 + days.length, NF = '0;(0);""';
  const font = { name: 'Arial', size: 7 }, bd = { style: 'thin', color: { argb: 'FFBFBFBF' } }, box = { top: bd, left: bd, bottom: bd, right: bd };
  const g1 = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD3D3D3' } }, g2 = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC0C0C0' } };
  [19, 24, 30, 13, ...days.map(() => 5.5), 7].forEach((w, i) => (ws.getColumn(i + 1).width = w));
  const title = (r, v, f) => { ws.mergeCells(r, 1, r, last); const c = ws.getCell(r, 1); c.value = v; c.font = f; c.alignment = { horizontal: 'center', vertical: 'middle' }; };
  title(2, 'Breakdown by Company', { name: 'Segoe UI', size: 14, bold: true });
  title(4, 'Kaz Minerals Aktogay LLP · ' + C.map((c) => c.title).join(', '), { name: 'Segoe UI', size: 10 });
  title(7, `From ${uiFdy(ST.from)} to ${uiFdy(ST.to)}`, { name: 'Segoe UI', size: 10 });
  ws.getRow(2).height = 22; ws.getRow(7).height = 18;
  const row = (r, vals, fill, h = 17) => {
    const R = ws.getRow(r); R.height = h;
    vals.forEach((v, i) => { const c = R.getCell(i + 1); c.value = v; c.font = font; c.border = box; c.alignment = { horizontal: i < 3 && r > 10 ? 'left' : 'center', vertical: 'middle', wrapText: i < 3 };
      if (fill) c.fill = fill; if (i >= D0 - 1) c.numFmt = NF; if (i === last - 1) c.fill = g2; });
  };
  row(10, ['Organization', 'People Full Name', 'Initiator - Department / (VAF form)', 'Cost Code', ...days.map((d) => d.slice(8, 10) + '/' + d.slice(5, 7) + (noRep.has(d) ? '*' : '')), 'TOTAL'], g1);
  let r = 11;
  const grand = days.map(() => 0);
  orgs.forEach(({ o, L }) => {
    const r0 = r, sum = days.map(() => 0);
    L.forEach((p) => { const v = days.map((d, i) => { const x = noRep.has(d) ? null : p.n.has(d) ? 1 : 0; if (x) { sum[i]++; grand[i]++; } return x; }); row(r++, [o, p.name, p.dept, '', ...v, p.n.size]); });
    if (r - 1 > r0) ws.mergeCells(r0, 1, r - 1, 1);
    ws.getCell(r0, 1).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    row(r++, [o, 'Total', '', '', ...sum, sum.reduce((a, b) => a + b, 0)], g1);
  });
  row(r, ['GRAND TOTAL', '', '', '', ...grand, grand.reduce((a, b) => a + b, 0)], g1);
  if (noRep.size) { const c = ws.getCell(r + 2, 1); c.value = '* отчёт за день не закрыт ни в одном выбранном городке — данных нет'; c.font = { name: 'Arial', size: 8, italic: true }; }
  ws.views = [{ state: 'frozen', ySplit: 10 }];
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = `Breakdown_by_Company_${ST.from}_${ST.to}${ST.camp === 'all' ? '' : '_' + ST.camp}.xlsx`; a.click();
  toast('Скачано: Breakdown by Company ' + uiFdy(ST.from) + ' — ' + uiFdy(ST.to));
}
window.bdBreakdown = bdBreakdown;
window.bdOpen = bdOpen; window.admTab = admTab; window.stHover = stHover; window.bdExport = bdExport;

// Enclosement: «Очистить день» — только администратор (кнопка убрана со страницы Enclosement)
function admEncCard() {
  const D = ADM.encD || uiOpDay(), L = (DB.enc || []).filter((e) => e.date === D && !e.del);
  const n = (t) => L.filter((e) => e.type === t).length, dn = L.filter((e) => e.done).length;
  return `<div class="card"><h4>${ico('bus', 'sm')}Enclosement: очистить день ${uiTip('Удаляет все записи Enclosement этого городка (' + CAMP.title + ') на выбранную дату: прибытия и отправления. Заселения и выселения в «Проживании» при этом не отменяются. На странице Enclosement этой кнопки больше нет.')}</h4>
    <div class="bar" style="margin:0"><label class="fld" style="margin:0;width:190px;flex:none"><span>Дата</span><input type="date" value="${D}" onchange="ADM.encD=this.value;pAdmin()"></label>
      <span class="mu">${L.length ? `Записей: <b>${L.length}</b> — прибытий ${n('in')}, отправлений ${n('out')}${dn ? `, отмечено ${dn}` : ''}` : 'На эту дату записей нет'}</span>
      <button class="b d" style="margin-left:auto" onclick="admEncClear()" ${L.length ? '' : 'disabled'}>${ico('x', 'sm')}Очистить день</button></div></div>`;
}
async function admEncClear() {
  if (!window.sbIsAdmin) return;
  const D = ADM.encD || uiOpDay(), L = (DB.enc || []).filter((e) => e.date === D && !e.del);
  if (!L.length) return toast('На эту дату записей нет');
  const dn = L.filter((e) => e.done).length;
  const go = await uiDialog({ title: 'Очистить Enclosement за ' + fdy(D) + '?', ok: 'Очистить', danger: true,
    body: `<p>Будут удалены все записи Enclosement ${esc(CAMP.title)} на <b>${fdy(D)}</b>: ${L.filter((e) => e.type === 'in').length} прибытий и ${L.filter((e) => e.type === 'out').length} отправлений.</p>
      ${dn ? `<div class="bkw"><div class="bkw-h">${ico('alert', 'sm')}Отмечено ${dn}</div><div class="bkw-i">Заселения и выселения в «Проживании» при этом не отменяются.</div></div>` : ''}` });
  if (!go) return;
  DB.enc = (DB.enc || []).filter((e) => e.date !== D);
  log('Очистка Enclosement', `${D}: удалено ${L.length}`);
  save(); pAdmin(); toast('Enclosement за ' + fdy(D) + ' очищен');
}
window.admEncClear = admEncClear;
function pAdmin() {
  if (!window.sbIsAdmin) return go('dashboard');
  if (ADM.tab === 'sum') return pAdmSum();
  if (ADM.tab === 'bd') return pAdmBeds();
  const d = ADM.d, st = window.sbStatus ? sbStatus() : null, ev = (h) => `<div><span class="mu">${fdt(h.at)}</span> · <b>${esc(h.a || '')}</b> ${esc(String(h.d || '').slice(0, 160))} <span class="mu">— ${esc(userName(h.u || ''))}</span></div>`;
  const bar = admTabBar() + `<div class="bar"><button class="b p ro-ok" onclick="admLoad()" ${ADM.busy ? 'disabled' : ''}>${ico('undo', 'sm')}${ADM.busy ? 'Загрузка…' : 'Обновить'}</button>
    <span class="mu">${d ? 'Данные на ' + fdt(d.at) : ''}${ADM.err ? ` · <span style="color:var(--rd,#d33)">Ошибка: ${esc(ADM.err)}</span>` : ''}</span></div>`;
  if (!d) { $('#main').innerHTML = bar + `<div class="mu">${ADM.busy ? 'Загружаем данные всех городков…' : 'Нажмите «Обновить».'}</div>`; if (!ADM.busy && !ADM.err) admLoad(); return; }
  const camp = (x) => `<div class="card"><h4>${ico('building', 'sm')}${esc(x.c.title)}${x.c.id === CAMP.id ? ' <span class="mu">· этот сайт</span>' : ''}${x.url ? ` <a class="mu" href="${esc(x.url)}" target="_blank" rel="noopener">открыть ${ico('extlink', 'sm')}</a>` : ''}</h4>
    ${x.ok ? `<div class="adm-k"><div>Комнат<b>${x.rooms}</b></div><div>Проживают<b>${x.people} / ${x.places}</b></div><div>Свободно<b>${x.free}</b></div>
      <div>Брони<b>${x.book}</b></div><div>Брони компаний<b>${x.cobook}</b></div><div>Заезд сегодня<b>${x.book0}</b></div>
      <div>Выезд сегодня и раньше<b>${x.out0}</b></div><div>Открытые комментарии<b>${x.cm}</b></div><div>Пользователей<b>${Object.keys(x.roles).length}</b></div></div>
      <table class="adm-t"><tr><th>Последний импорт</th><th>Когда</th><th>Кто</th></tr>${['ADR', 'POB', 'Справочник', 'WFM', 'Отчёт дня'].map((k) => `<tr><td>${k}</td><td>${x.last[k] ? fdt(x.last[k].at) : '<span class="mu">—</span>'}</td><td>${x.last[k] ? esc(userName(x.last[k].u || '')) : ''}</td></tr>`).join('')}</table>
      <div class="sec-t" style="margin:12px 0 6px">Последние действия</div><div class="adm-ev">${x.hist.map(ev).join('') || '<span class="mu">Нет событий</span>'}</div>`
      : '<div class="mu">Таблицы городка недоступны (нет таблиц в Supabase или нет доступа).</div>'}</div>`;
  const tbl = `<table class="adm-t"><tr><th>Таблица</th>${d.camps.map((x) => `<th>${esc(x.c.title)}</th>`).join('')}</tr>
    ${ADM_T.map((t) => `<tr><td>${t}</td>${d.camps.map((x) => `<td class="n">${x.counts[t] == null ? '<span class="bad">нет</span>' : x.counts[t]}</td>`).join('')}</tr>`).join('')}
    ${ADM_SH.map((t) => `<tr><td>${t} <span class="mu">(общая)</span></td><td class="n" colspan="${d.camps.length}">${d.shared[t] == null ? '<span class="bad">нет</span>' : d.shared[t]}</td></tr>`).join('')}</table>`;
  const yn = (v) => (v ? 'да' : '<span style="color:var(--rd,#d33)">нет</span>');
  const sync = st ? `<table class="adm-t"><tr><td>Облако</td><td>${st.ready ? 'подключено' : 'нет'}${st.live ? ', живое обновление' : ''}</td></tr>
    <tr><td>Неотправленные изменения</td><td>${st.pending}${st.pushing ? ' (отправляются)' : ''}${st.pushFailed ? ' <span style="color:var(--rd,#d33)">— последняя отправка не удалась</span>' : ''}</td></tr>
    <tr><td>Последняя отправка</td><td>${st.lastPushAt ? fdt(st.lastPushAt) : '—'}</td></tr><tr><td>Последнее получение</td><td>${st.lastPullAt ? fdt(st.lastPullAt) : '—'}</td></tr>
    <tr><td>Столбец updated_at (быстрый вход)</td><td>${yn(st.hasTs)}</td></tr>
    <tr><td>Таблицы comments / msgs / rates / hist</td><td>${['comments', 'msgs', 'rates', 'hist'].map((t) => t + ': ' + yn(st.avail[t])).join(', ')}</td></tr>
    <tr><td>Таблица admins</td><td>${yn(st.adminsOk)}${st.admins.length ? ' · ' + st.admins.map(esc).join(', ') : ''}</td></tr></table>` : '<div class="mu">Сайт работает без облака.</div>';
  const users = `<table class="adm-t"><tr><th>Почта</th><th>Имя</th>${d.camps.map((x) => `<th>${esc(x.c.title)}</th>`).join('')}</tr>
    ${admList().map(([e, u]) => `<tr><td>${esc(e)}</td><td>${esc(u.name || '')}</td><td colspan="${d.camps.length}"><span class="adm-lock">${ico('shield', 'sm')}Администратор во всех городках</span></td></tr>`).join('')}
    ${[...new Set(d.camps.flatMap((x) => Object.keys(x.roles)))].filter((e) => !isAdm(e)).sort().map((e) => `<tr><td>${esc(e)}</td><td>${esc(d.camps.map((x) => x.roles[e]?.name).find(Boolean) || '')}</td>${d.camps.map((x) => `<td>${x.roles[e] ? ROLE_T[x.roles[e].role] || ROLE_T.editor : `<span class="mu">${Object.keys(x.roles).length ? 'просмотр (нет в списке)' : '—'}</span>`}</td>`).join('')}</tr>`).join('')}</table>`;
  $('#main').innerHTML = bar + `<div class="adm-g">${d.camps.map(camp).join('')}</div>
    <div class="adm-g"><div class="card"><h4>${ico('db', 'sm')}Сервер: таблицы Supabase ${uiTip('Число строк в каждой таблице каждого городка. «нет» — таблицы нет в базе или к ней нет доступа: выполните SQL из папки supabase/ в Supabase → SQL Editor.')}</h4>${tbl}</div>
    <div class="card"><h4>${ico('clock', 'sm')}Синхронизация этого компьютера</h4>${sync}</div></div>
    ${admAccCard()}
    <div style="margin-top:16px">${admBkCard()}</div>
    <div style="margin-top:16px">${admEncCard()}</div>
    <div class="card" style="margin-top:16px"><h4>${ico('users', 'sm')}Пользователи всех городков ${uiTip('Администратор назначается только в Supabase (таблица admins) — на сайте его не изменить. Остальных пользователей каждого городка меняет администратор на странице «Данные → Пользователи».')}</h4>${users}</div>`;
}

// Не забудь про эти две строчки в самом конце файла!
window.importWfmJson = importWfmJson;

// ───────── PEOPLE ON BOARD (выгрузка жильцов из системы заявок) ─────────
// Один файл на все городки: строки-секции «KAZ MINERALS -> AKTOGAY -> TURAN / AKTOGAY / KEREGE», под ними жильцы:
// корпус, комната («102-A»: комната 102, место A), «Имя, Фамилия», компания, отдел, должность, заявка SR, даты с — по.
// Берём строки своего городка: найденным проживающим ставим даты заезда/выезда и компанию (если нет),
// комната в POB — закреплённая: сверяем с закреплениями ADR (проживание не трогаем), новых с заездом сегодня и позже — бронью.
const POB_CAMP = { turan: /TURAN/i, permanent: /AKTOGAY\s*$|PERMANENT/i, kerege: /KEREGE/i };
// «BLOCK NC A7» → A7, «BLOCK A09» → A9, «BLOCK B1.1» → B1.1, «BLOCK K2.D» → 2D
function pobBlock(s) {
  const b = String(s || '').toUpperCase().replace(/\bBLOCK\b|\bNC\b/g, '').trim().replace(/[АВС]/g, (c) => ({ А: 'A', В: 'B', С: 'C' })[c]);
  const k = /^K(\d+)\.?([A-Z])$/.exec(b);
  return k ? k[1] + k[2] : b.replace(/^([A-Z])0+(\d)/, '$1$2');
}
// дата: текст «06/11/2026» или число Excel → 2026-11-06
function pobDate(v) {
  if (typeof v === 'number' && v > 43831) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10);
  const m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(String(v ?? '').trim());
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}
// латиница для сравнения ФИО: «Иванов» → ivanov
const POB_TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', ә: 'a', ғ: 'g', қ: 'k', ң: 'n', ө: 'o', ұ: 'u', ү: 'u', һ: 'h', і: 'i' };
const pobLat = (s) => String(s || '').toLowerCase().replace(/[а-яёәғқңөұүһі]/g, (c) => POB_TR[c] ?? c).replace(/[^a-z\s-]/g, ' ');
const pobWords = (s) => pobLat(s).split(/[\s-]+/).filter((w) => w.length > 1);
function pobLev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
// похожие ФИО: каждое слово короткого ФИО (не меньше двух слов) есть в другом с опечаткой (1 буква, в длинных словах 2);
// лишние слова (отчество, «Ночник») не мешают. Возвращает сумму опечаток (не больше 3) или -1
function pobNear(A, B) {
  const [s, l] = A.length <= B.length ? [A, B] : [B, A];
  if (s.length < 2) return -1;
  const used = new Set();
  let tot = 0;
  for (const w of s) {
    let best = 9, bi = -1;
    l.forEach((v, i) => { if (used.has(i)) return; const d = pobLev(w, v); if (d < best) { best = d; bi = i; } });
    if (best > (w.length >= 7 ? 2 : 1)) return -1;
    used.add(bi); tot += best;
  }
  return tot <= 3 ? tot : -1;
}
function pobParse(raw) {
  const h = raw.findIndex((r, i) => i < 20 && r.some((x) => /employee\s*name/i.test(String(x ?? ''))));
  if (h < 0) return null;
  const H = raw[h].map((x) => String(x ?? '').trim().toLowerCase()), col = (re) => H.findIndex((x) => re.test(x));
  const C = { b: col(/^building/), r: col(/^room/), n: col(/employee\s*name/), comp: col(/^company/), dept: col(/^department/), pos: col(/^position/), sr: col(/request/), fr: col(/^start/), to: col(/^end/) };
  const out = [];
  let sec = '';
  for (let i = h + 1; i < raw.length; i++) {
    const r = raw[i], v = (k) => (C[k] < 0 ? '' : String(r[C[k]] ?? '').trim());
    if (String(r[0] ?? '').includes('->')) { sec = String(r[0]).split('->').pop().trim(); continue; }
    const m = /^(\d{1,3})/.exec(v('r'));
    if (!v('n') || !m) continue;
    const [n1, n2] = v('n').split(',').map((x) => x.trim());
    const name = n2 != null ? n1 : v('n').split(/\s+/)[0], sur = n2 != null ? n2 : v('n').split(/\s+/).slice(1).join(' ');
    out.push({ sec, key: pobBlock(v('b')) + '|' + +m[1], room: v('r'), name, sur, comp: v('comp'), dept: v('dept'), pos: v('pos'), sr: v('sr'),
      fr: pobDate(r[C.fr]), to: pobDate(r[C.to]) });
  }
  return out;
}
function importPob(file) {
  if (!file) return;
  if (!impOk()) return;
  if (!canEdit()) return toast('Режим просмотра: изменять данные нельзя');
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const wb = XLSX.read(ev.target.result, { type: 'array' });
      const all = pobParse(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }));
      if (!all) return alert('Это не файл People On Board: нет столбца «Employee Name».\n\nБаза не изменена.');
      const secs = [...new Set(all.map((x) => x.sec).filter(Boolean))], re = POB_CAMP[CAMP.id];
      const rows = secs.length ? all.filter((x) => re.test(x.sec)) : all;
      if (!rows.length) return alert(`В файле нет жильцов ${CAMP.title}. Городки в файле: ${secs.join(', ') || 'нет'}.\n\nБаза не изменена.`);
      const t0 = iso(new Date());
      // ФИО сравниваем латиницей («Иванов Пётр» = «Petr, Ivanov»); не нашлось точно — ищем с опечаткой («Ivanoff» = «Ivanov»)
      // человек — и когда ФИО целиком в ячейке имени («Иванов Пётр Сергеевич»); места компаний и пометки — нет
      const isPer = (p) => wfmIsPerson(p) || (!isCompanySlot(p) && !noteName(p) && pobWords(nm(p)).length >= 2);
      const kL = (x) => nmK(pobLat(x)), persons = DB.people.filter(isPer);
      const byN = new Map();
      persons.forEach((p) => { const k = kL(nm(p)); (byN.get(k) || byN.set(k, []).get(k)).push(p); });
      // комната в POB — закреплённая (а живёт человек может временно в другой, например блок на дезинфекции):
      // сравниваем её с закреплениями ADR, место проживания не трогаем
      const asgN = new Map();
      (DB.assign || []).forEach((a) => { const k = kL(nm(a)); (asgN.get(k) || asgN.set(k, []).get(k)).push(a); });
      const seen = new Set(), newB = [], gone = [], noRoom = [], away = [], aDiff = [], aNone = [], typo = [];
      let dIn = 0, dOut = 0, dComp = 0, same = 0;
      const upd = [];                                             // [проживающий, строка POB] — применяются после подтверждения
      const hit = (p, x) => { seen.add(p.id); upd.push([p, x]); if (p.key === x.key) same++; else away.push({ p, x }); };
      const left = [];
      rows.forEach((x) => {
        const k = kL(x.name + ' ' + x.sur), L = (byN.get(k) || []).filter((y) => !seen.has(y.id));
        const AS = asgN.get(k) || [];
        if (DB.rooms[x.key] && !AS.some((a) => a.key === x.key)) (AS.length ? aDiff : aNone).push({ x, a: AS[0] });
        const p = L.find((y) => y.key === x.key) || (L.length === 1 ? L[0] : null);
        if (p) hit(p, x); else left.push(x);
      });
      const rest = persons.filter((p) => !seen.has(p.id)).map((p) => ({ p, w: pobWords(nm(p)) }));
      left.forEach((x) => {
        const w = pobWords(x.name + ' ' + x.sur);
        const C = rest.filter((c) => !seen.has(c.p.id)).map((c) => ({ p: c.p, d: pobNear(w, c.w) })).filter((c) => c.d >= 0)
          .sort((a, b) => a.d - b.d || (a.p.key === x.key ? -1 : b.p.key === x.key ? 1 : 0));
        if (C[0] && !(C[1] && C[1].d === C[0].d && C[1].p.key !== x.key && C[0].p.key !== x.key)) { typo.push({ p: C[0].p, x }); hit(C[0].p, x); return; }
        if (!DB.rooms[x.key]) noRoom.push(x);
        else if (x.fr && x.fr >= t0) newB.push(x);
        else gone.push(x);
      });
      upd.forEach(([p, x]) => { if (x.fr && p.in !== x.fr) dIn++; if (x.to && p.out !== x.to) dOut++; if (!p.comp && x.comp) dComp++; });
      const miss = persons.filter((p) => !seen.has(p.id));
      const who = (p) => `<b>${esc(nm(p))}</b> <span class="mu">${kd(p.key)}${p.comp ? ' · ' + esc(p.comp) : ''}</span>`;
      const pw = (x) => `<b>${esc(x.name + ' ' + x.sur)}</b> <span class="mu">${kd(x.key)} · ${esc(x.comp)} · ${uiFdy(x.fr)} — ${uiFdy(x.to)}</span>`;
      const box = (t, L) => L.length ? `<div class="bkw"><div class="bkw-h">${t}</div><div class="bkw-i" style="max-height:220px;overflow:auto">${L.join('<br>')}</div></div>` : '';
      const awayB = [...new Set(away.map((m) => m.x.key.split('|')[0]))].map((b) => `${b}: ${away.filter((m) => m.x.key.split('|')[0] === b).length}`).join(', ');
      const ok = await uiDialog({
        title: 'People On Board', ok: 'Применить', cancel: 'Отмена',
        body: `<p>Строк ${esc(CAMP.title)} в файле: <b>${rows.length}</b>${secs.length > 1 ? ` <span class="mu">(всего в файле ${all.length}, городки: ${esc(secs.join(', '))})</span>` : ''}.</p>
          <p>Найдено проживающих: <b>${upd.length}</b> — живут в закреплённой комнате ${same}, временно в другой ${away.length}.</p>
          <p>Будет изменено: дата заезда — <b>${dIn}</b>, дата выезда — <b>${dOut}</b>${dComp ? `, компания заполнена — ${dComp}` : ''}. Новые брони (заезд сегодня и позже): <b>${newB.length}</b>.</p>
          ${box(`ФИО написано иначе — сопоставлено (проверьте): ${typo.length}`, typo.map((t) => `${who(t.p)} = ${pw(t.x)}`))}
          ${box(`Закреплённая комната по POB не совпадает с закреплением в ADR: ${aDiff.length}`, aDiff.map((d) => `${pw(d.x)} ← в ADR закреплён: <b>${kd(d.a.key)}</b>`))}
          ${box(`По POB закреплён, в ADR закрепления нет: ${aNone.length}`, aNone.map((d) => pw(d.x)))}
          ${box(`Заедут — будут бронями на закреплённую комнату: ${newB.length}`, newB.map(pw))}
          ${box(`${ico('alert', 'sm')}По POB живут, а в ADR их нет: ${gone.length}`, gone.map(pw))}
          ${box(`В ADR живут, а в POB их нет: ${miss.length}`, miss.sort((a, b) => a.key.localeCompare(b.key, 0, { numeric: true })).map(who))}
          ${box(`Живут не в закреплённой комнате (переселены временно) — ${away.length}${awayB ? ` <span class="mu">(закреплены в ${esc(awayB)})</span>` : ''}`, away.map((m) => `${who(m.p)} ← закреплён: <b>${kd(m.x.key)}</b>`))}
          ${box(`Комнаты нет в ADR: ${noRoom.length}`, noRoom.map((x) => pw(x) + ` <span class="mu">(${esc(x.room)})</span>`))}`,
      });
      if (!ok) return;
      upd.forEach(([p, x]) => {
        if (x.fr) p.in = x.fr;
        if (x.to) p.out = x.to;
        if (!p.comp && x.comp) p.comp = x.comp;
      });
      // брони из прошлой загрузки POB заменяются новыми; ручные и из ADR остаются (повтор того же человека не добавляется)
      const keep = bk().filter((b) => b.src !== 'pob');
      DB.book = [...keep, ...newB.filter((x) => !keep.some((b) => nmK(nm(b)) === nmK(x.name + ' ' + x.sur) && b.to >= t0)).map((x) => ({
        id: newId(), key: x.key, name: x.name, sur: x.sur, emp: '', comp: x.comp, dept: '', shift: '', from: x.fr, to: x.to && x.to > x.fr ? x.to : uiAddDays(x.fr, 14),
        ...(x.sr ? { cmt: x.sr } : {}), src: 'pob', by: 'People On Board', at: new Date().toISOString() }))];
      log('Импорт People On Board', `${file.name}: найдено ${upd.length} из ${rows.length} (с опечаткой в ФИО ${typo.length}), заезд ${dIn}, выезд ${dOut}, брони ${newB.length}, закрепление не совпало ${aDiff.length}, нет в ADR ${gone.length}`);
      save(); go(S.page);
      toast(`People On Board: обновлено ${upd.length}${newB.length ? `, броней ${newB.length}` : ''}`);
    } catch (err) { console.error(err); alert('Ошибка People On Board: ' + err.message); }
  };
  reader.readAsArrayBuffer(file);
}
window.importPob = importPob;
window.pAdmin = pAdmin;
window.admLoad = admLoad;
window.admPw = admPw;
window.pwGen = pwGen;
window.admAcc = admAcc;
window.admBk = admBk; window.xmvOut = xmvOut;
window.admBkGet = admBkGet;
window.repBackup = repBackup;

// уже загруженные данные: «день» / «ночь» / «обучение» в департаментах (жильцы, брони, комнаты, справочник) —
// переносим в смену и комментарий, справочник департаментов чистим от таких записей
function fixDepts() {
  let ch = 0;
  const fx = (o, person) => {
    if (!o || !o.dept) return;
    const d = deptParse(o.dept);
    if (!d.wk && !d.cmt) return;
    o.dept = d.dept;
    const addC = () => { if (d.cmt && !String(o.cmt || '').includes(d.cmt)) o.cmt = o.cmt ? o.cmt + ', ' + d.cmt : d.cmt; };
    if (person) { if (d.wk && !o.wk) o.wk = d.wk; addC(); }
    else if (d.cmt && !d.dept) addC();           // пометка комнаты — остаётся в выгрузке ADR
    ch++;
  };
  DB.people.forEach((p) => fx(p, true));
  (DB.book || []).forEach((b) => fx(b, true));
  Object.values(DB.rooms || {}).forEach((r) => fx(r, false));
  // варианты написания одного департамента → одно (только у кого полный доступ: правки смотрителя всё равно откатятся)
  const nm0 = canEdit() ? deptNorm(Object.values(DB.rooms || {}), DB.people, DB.book || []) : 0;
  if (DB.depts) {
    const n = deptList(DB.depts.map((d) => deptParse(d).dept));
    if (n.length !== DB.depts.length || n.some((d, i) => d !== DB.depts[i])) { DB.depts = n; ch++; }
  }
  if ((ch || nm0) && canEdit()) {
    log('Департаменты', [ch && `смена, обучение и пометки о сроках вынесены из департамента: ${ch}`, nm0 && `разные написания объединены: ${nm0} записей`].filter(Boolean).join('; '));
    save();
  }
  return ch + nm0;
}
// уже загруженные данные: заметки вместо людей — в комментарий комнаты; закреплениям — таб. № (только с полным доступом)
function fixAsg() {
  if (!canEdit()) return 0;
  let nN = 0;
  const drop = (L) => L.filter((x) => { if (!noteName(x) || !DB.rooms[x.key]) return true; addCmt(DB.rooms[x.key], nm(x)); nN++; return false; });
  const P = drop(DB.people), A = drop(DB.assign || []);
  if (nN) { DB.people = P; DB.assign = A; }
  const nE = asgFillEmp(DB.assign || [], DB.people);
  if (nN || nE) {
    log('Закрепления', [nN && `заметки вместо имён перенесены в комментарий комнаты: ${nN}`, nE && `таб. № подставлен в закрепления: ${nE}`].filter(Boolean).join('; '));
    save();
  }
  return nN + nE;
}
// обновление экрана, когда из облака пришли чужие изменения (sync.js)
// комнаты, где жильцов больше двух (кроме отмеченных «третьим») — бывает, если два компьютера заселили одновременно
function overFull() {
  const c = {};
  DB.people.forEach((p) => { if (!p.third) c[p.key] = (c[p.key] || 0) + 1; });
  return Object.entries(c).filter(([, n]) => n > 2).sort((a, b) => a[0].localeCompare(b[0]));
}
let overSeen = new Set(overFull().map(([k]) => k));
window.onSbData = () => {
  DBV++;
  nsWarm();
  fixDepts();
  fixAsg();
  // после изменений с другого компьютера: новая переполненная комната — сразу предупредить
  const o = overFull().map(([k]) => k), nw = o.filter((k) => !overSeen.has(k));
  overSeen = new Set(o);
  if (nw.length) toast('⚠ Переполнена комната ' + nw.map((k) => k.replace('|', '-')).join(', ') + ': с другого компьютера заселили одновременно. Проверьте.');
  sbRedraw();
};
// перерисовка после изменений с других компьютеров. Пока человек печатает в поиске шапки — ждём паузы:
// иначе каждое событие синхронизации заново рисовало страницу между нажатиями клавиш, и ввод «вис»
let SB_RT = 0;
function sbRedraw() {
  clearTimeout(SB_RT);
  const a = document.activeElement;
  if (a && a.id === 'q' && Date.now() - (window.qAt || 0) < 1500) { SB_RT = setTimeout(sbRedraw, 700); return; }
  go(S.page);
  if (S.open && DB.rooms[S.open]) openRoom(S.open);
}
fixDepts();
fixAsg();
// высота шапки для прилипающей строки блоков (на узком экране шапка не прилипает — тогда 0)
(() => {
  const h = document.querySelector('.top');
  if (!h) return;
  const set = () => document.documentElement.style.setProperty('--toph', (getComputedStyle(h).position === 'sticky' ? h.offsetHeight : 0) + 'px');
  set();
  if (window.ResizeObserver) new ResizeObserver(set).observe(h);
  window.addEventListener('resize', set);
})();
go(location.hash.slice(1) || 'dashboard');
nsWarm();
// адрес сменили вручную или кнопками «Назад» / «Вперёд» (записи истории от pushState приходят как popstate)
const onAddr = () => { const h = location.hash.slice(1); if (h && h !== S.page) go(h); };
window.addEventListener('hashchange', onAddr); window.addEventListener('popstate', onAddr);
