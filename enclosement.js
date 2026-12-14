// Enclosement: прибытия / отправления. Данные общие с «Проживанием» (localStorage 'turan3').
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KEY = CAMP.ls;
let DB;
// База читается из памяти браузера один раз, при открытии. Дальше её держит свежей sync.js: изменения из соседней
// вкладки («Проживание») и с других компьютеров приходят по одной записи. Перечитывать всю базу нельзя —
// в памяти браузера может лежать копия, сохранённая другой вкладкой чуть раньше, и свежие правки пропадут.
function load() {
  if (DB && window.sbLive) { DB.enc = DB.enc || []; DB.book = DB.book || []; return; }
  DB = { rooms: {}, people: [], assign: [], hist: [], nid: 1, book: [], enc: [] };
  try { Object.assign(DB, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  DB.enc = DB.enc || []; DB.book = DB.book || [];
}
const save = () => { ES_C = null; if (window.sbRole === 'viewer') { if (window.sbRevert) sbRevert(); else load(); toast('Режим просмотра: изменять данные нельзя'); return; } try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { alert('⚠ Не удалось сохранить данные (память браузера переполнена). Скачайте резервную копию в «Проживание → Данные».'); } if (window.sbPush) sbPush(); };
const mut = (fn) => { load(); fn(); save(); render(); };
const iso = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const today = () => uiOpDay();                     // рабочий день: меняется только кнопкой «Закрыть отчёт»
const shiftDay = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const toast = (m) => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; setTimeout(() => (t.style.display = 'none'), 2500); };
// история изменений: кто, когда, что (ui.js → uiLog)
const log = (a, d, soc) => uiLog(a, d, soc);
const full = (x) => (x.name + ' ' + x.sur).trim();
// табельный №: без пробелов и ведущих нулей («0123» = «123»)
const ne = (e) => String(e ?? '').trim().replace(/\.0$/, '').replace(/\s+/g, '').replace(/^0+(?=\d)/, '').toLowerCase();
const sameEmp = (a, b) => !!ne(a) && ne(a) === ne(b);
const same = (a, b) => full(a).toLowerCase() === full(b).toLowerCase();
const key = (e) => String(e.block || '').trim().toUpperCase() + '|' + String(e.room || '').trim();
const S = { date: '', q: '', tf: '', tt: '', tab: sessionStorage.getItem('encTab') || 'all' };
// вкладка «EUSS»: только записи Eurasia Service Solutions (перевахтовка компании, euss.js)
const inTab = (e) => S.tab !== 'euss' || (typeof isEuss === 'function' && isEuss(e));
const setTab = (t) => { S.tab = t; try { sessionStorage.setItem('encTab', t); } catch (e) {} ESEL.clear(); render(); };
// Туран — главный городок: записи, ушедшие в другие ВГ, остаются в его списке (с пометкой «в Перманенте» и т.п.)
const KEEP_VG = CAMP.id === 'turan';
const vgOf = (e) => (e.vg && e.vg !== CAMP.id ? e.vg : '');
// номер в списке дня: только записи этого городка, по порядку (переведённые в другой ВГ — без номера).
// Один и тот же номер на сайте и на печати.
let NO = null;
function encNos() {
  if (NO && NO.d === S.date && NO.L === DB.enc && NO.len === DB.enc.length && NO.sig === encSig()) return NO.m;
  const m = new Map();
  // EUSS — своя нумерация с 1 (отдельный лист на печати), остальные — своя
  ['in', 'out'].forEach((t) => [false, true].forEach((eu) => DB.enc.filter((e) => e.date === S.date && !e.del && e.type === t && !vgOf(e) && encEu(e) === eu)
    .sort((a, b) => (a.n || 0) - (b.n || 0)).forEach((e, i) => m.set(e.id, i + 1))));
  NO = { d: S.date, L: DB.enc, len: DB.enc.length, sig: encSig(), m };
  return m;
}
const encEu = (e) => /eurasia\s*service|(^|[^a-z])euss([^a-z]|$)/i.test(String(e.comp || ''));
const encSig = () => DB.enc.reduce((a, e) => a + (e.date === S.date ? (e.del ? 'd' : '') + (e.vg || '') + (e.n || 0) + (encEu(e) ? 'e' : '') + ',' : ''), '');
const encNo = (e) => (vgOf(e) ? '' : encNos().get(e.id) || '');
// отметка галочками для массового перевода в другой ВГ
const ESEL = new Set();
function encSel(id, on) { if (on) ESEL.add(+id); else ESEL.delete(+id); render(); }
function encSelAll(t, on) { encSelable(t).forEach((e) => (on ? ESEL.add(+e.id) : ESEL.delete(+e.id))); render(); }
const encSelable = (t) => DB.enc.filter((e) => e.date === S.date && !e.del && !e.done && !vgOf(e) && (!t || e.type === t) && inTab(e));
const vgT = (id) => (CAMP_LIST.find((c) => c.id === id) || {}).title || id;
load();
S.date = S.tf = S.tt = today();                    // рабочий день берётся из данных городка (DB.repDay)
let encT = S.date;
// рабочий день сменился (закрыли отчёт) — кто смотрел текущий день, переходит на новый
function encDayCheck() { const t = today(); if (t !== encT) { if (S.date === encT) S.date = t; encT = t; } }
// без sync.js (не загрузился) — по-старому: соседняя вкладка сохранила базу → перечитать
window.addEventListener('storage', (e) => { if (e.key === KEY && !window.sbLive) { load(); encDayCheck(); render(); } });

// ───────── ОТРИСОВКА ─────────
function roomChip(e) {
  const k = key(e), r = DB.rooms[k];
  if (!r) return e.block ? `<span class="c n">${esc(e.block)}</span>` : '';
  const n = DB.people.filter((p) => p.key === k).length + uiBlk(r);
  return n >= 2 ? '<span class="c r">комната занята</span>' : n === 1 ? '<span class="c y">1 койка свободна</span>' : '<span class="c g">свободна</span>';
}
function row(e) {
  if (vgOf(e)) return rowVg(e);
  const isIn = e.type === 'in';
  const st = e.done ? `<span class="c g">${isIn ? 'заселён' : 'выехал'}</span>` : isIn ? (e.ready ? '<span class="c g" title="Отметка сотрудника по отчёту горничных">✓ комната готова</span> ' : '') + roomChip(e) : '';
  // отправление: время автобуса из этого городка (если есть в листе), ниже — время поезда
  const bt = !isIn && e.bus && e.bus[CAMP.id];
  const fio = [e.sur, e.name, e.mid].filter(Boolean).join(' ');
  return `<tr class="${e.done ? 'dn' : ''}${ESEL.has(+e.id) ? ' sel' : ''}"><td class="ck">${e.done ? '' : `<input type="checkbox" ${ESEL.has(+e.id) ? 'checked' : ''} onchange="encSel(${e.id},this.checked)">`}</td><td class="mu">${encNo(e)}${encEu(e) && S.tab !== 'euss' ? '<div class="sub" title="У EUSS своя нумерация (отдельный лист на печати)">EUSS</div>' : ''}</td><td style="white-space:nowrap">${bt ? `<b>${esc(bt)}</b><div class="sub">поезд ${esc(e.time) || '—'}</div>` : esc(e.time) || '—'}</td>
  <td><b${cpd(e) ? ` class="cpd" title="Имя уже скопировано${esc(cpWho(e))}"` : ''}>${esc(e.mid ? fio : full(e))}</b>${cpBtn(e)}${e.fd ? ` <span class="c" title="Дата в Travel-календаре — загружено на ${fmtD(e.date)}">в файле ${fmtD(e.fd).slice(0, 5)}</span>` : ''}${e.from && e.from !== CAMP.id ? ` <span class="c" title="Пришла из другого ВГ">из ${esc((CAMP_LIST.find((c) => c.id === e.from) || {}).title || e.from)}</span>` : ''}${e.nf ? ' <span class="c y" title="Нет в ADR и справочнике — написание из файла EUSS, проверьте">нет в ADR</span>' : ''}<div class="sub">${[esc(e.emp), esc(e.comp), e.ru && e.ru !== full(e) ? esc(e.ru) : '', e.out ? 'выезд ' + e.out.split('-').reverse().slice(0, 2).join('.') : ''].filter(Boolean).join(' · ')}</div></td>
  <td>${roomCell(e)}${st ? `<div style="margin-top:4px">${st}</div>` : ''}</td>
  <td class="act"><div class="ea">${e.done ? `<button class="b s ic" title="Отменить отметку" onclick="undo(${e.id})">${ico('undo', 'sm')}</button>` : isIn ? `<div class="ea-m ea-in"><label class="rdy${e.ready ? ' on' : ''}" title="Комната готова — по отчёту горничных"><input type="checkbox" ${e.ready ? 'checked' : ''} onchange="setReady(${e.id},this.checked)"></label><button class="b s p" onclick="arrive(${e.id})">Приехал</button></div>`
    : `<button class="b s p ea-m" onclick="depart(${e.id})">Уехал</button>`}
  ${e.done ? '' : `<button class="b s g ic" title="Перевести в другой ВГ" onclick="moveCamp(${e.id})">${ico('extlink', 'sm')}</button>`}<button class="b s g ic" title="Редактировать" onclick="editEnc(${e.id})">${ico('edit', 'sm')}</button><button class="b s g ic" title="Удалить" onclick="del(${e.id})">${ico('x', 'sm')}</button></div></td></tr>`;
}
// копирование имени в буфер в виде «Имя, Фамилия» (маленькая иконка рядом с именем)
const cpTxt = (e) => [e.name, e.sur].map((x) => String(x || '').trim()).filter(Boolean).join(', ');
// скопированные имена: отметка хранится в самой записи (e.cp) и видна всем — имя перекрашивается
const cpd = (e) => !!e.cp;
const cpWho = (e) => (e.cp ? ' — скопировал(а) ' + (e.cp.by ? uiUser(DB, e.cp.by) : '—') + (e.cp.at ? ', ' + uiHm(e.cp.at) : '') : '');
const CP_UNDO = [];                                           // отметки этого сеанса — для Ctrl+Z
function cpMark(id) {
  mut(() => {
    const x = DB.enc.find((y) => y.id == id);
    if (!x || x.cp) return;                                   // уже отмечено — отменять нечего
    x.cp = { at: new Date().toISOString(), by: window.sbEmail || '' };
    CP_UNDO.push(x.id);
  });
}
// значок: «копировать»; у скопированного — зелёная галочка, нажатие на неё снимает отметку (копирование отменено)
const cpBtn = (e) => cpTxt(e) ? `<button class="cp${cpd(e) ? ' on' : ''}" type="button" title="${cpd(e) ? 'Отменить копирование (снять отметку)' : 'Копировать: ' + esc(cpTxt(e))}${esc(cpWho(e))}" onclick="event.stopPropagation();encCopy(${e.id})">${ico(cpd(e) ? 'check' : 'copy', 'sm')}</button>` : '';
function cpUnmark(id) {
  let nm0 = '';
  mut(() => { const x = DB.enc.find((y) => y.id == id); if (x && x.cp) { delete x.cp; nm0 = full(x); } });
  const i = CP_UNDO.lastIndexOf(id); if (i >= 0) CP_UNDO.splice(i, 1);
  return nm0;
}
async function encCopy(id) {
  const e = DB.enc.find((x) => x.id == id), t = e && cpTxt(e);
  if (!t) return;
  if (e.cp) { const n = cpUnmark(e.id); return toast('Копирование отменено' + (n ? ': ' + n : '')); }
  let ok = false;
  try { await navigator.clipboard.writeText(t); ok = true; } catch (_) {
    const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select();
    try { ok = document.execCommand('copy'); } catch (_) {} a.remove();
  }
  if (ok) cpMark(e.id);
  toast(ok ? 'Скопировано: ' + t : 'Не удалось скопировать');
}
// запись, ушедшая в другой ВГ: видна для сведения, отмечать «приехал/уехал» будут там
function rowVg(e) {
  const fio = [e.sur, e.name, e.mid].filter(Boolean).join(' ');
  return `<tr class="vgr"><td class="ck"></td><td class="mu" title="Переведён в другой ВГ — не нумеруется">—</td><td style="white-space:nowrap">${esc(e.time) || '—'}</td>
  <td><b${cpd(e) ? ` class="cpd" title="Имя уже скопировано${esc(cpWho(e))}"` : ''}>${esc(e.mid ? fio : full(e))}</b>${cpBtn(e)}<div class="sub">${[esc(e.emp), esc(e.comp)].filter(Boolean).join(' · ')}</div></td>
  <td><span class="c a">${ico('extlink', 'sm')}${esc(vgT(e.vg))}</span>${e.vgRoom ? `<div class="sub">${esc(e.vgRoom)}</div>` : ''}</td>
  <td class="act"><div class="ea"><button class="b s g ic" title="Вернуть в ${esc(CAMP.title)}" onclick="vgBack(${e.id})">${ico('undo', 'sm')}</button><button class="b s g ic" title="Удалить" onclick="del(${e.id})">${ico('x', 'sm')}</button></div></td></tr>`;
}
// отметка «комната готова» (сотрудники ставят по отчётам горничных); у заселённых не показывается
function setReady(id, on) {
  mut(() => { const e = DB.enc.find((x) => x.id == id); if (!e) return; if (on) e.ready = true; else delete e.ready; log(on ? 'Комната готова' : 'Комната не готова', `${full(e)}${e.block ? ' · ' + e.block + (e.room ? '-' + e.room : '') : ''} (прибытие ${e.date})`); });
}
function vgBack(id) { mut(() => { const e = DB.enc.find((x) => x.id == id); if (e) { delete e.vg; delete e.vgRoom; } }); toast('Запись снова в ' + CAMP.title); }
const fmtD = (d) => d.split('-').reverse().join('.');
const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
function render() {
  const q = S.q.toLowerCase().trim();
  const dayAll = DB.enc.filter((e) => e.date === S.date && !e.del), eu = S.tab === 'euss';
  const all = dayAll.filter(inTab), nEu = typeof isEuss === 'function' ? dayAll.filter(isEuss).length : 0;
  [...ESEL].forEach((id) => { const e = DB.enc.find((x) => x.id == id); if (!e || e.del || e.done || vgOf(e) || e.date !== S.date || !inTab(e)) ESEL.delete(id); });
  const ev = all.filter((e) => !q || uiFind(q, full(e) + ' ' + (e.mid || '') + ' ' + (e.ru || '') + ' ' + e.emp + ' ' + e.comp + ' ' + e.block + ' ' + e.room + ' ' + e.block + '-' + e.room)).sort((a, b) => a.n - b.n);
  const own = all.filter((e) => !vgOf(e)), nVg = all.length - own.length;
  const I = own.filter((e) => e.type === 'in'), O = own.filter((e) => e.type === 'out');
  const di = I.filter((e) => e.done).length, dout = O.filter((e) => e.done).length;
  const tbl = (t, title, ic) => {
    const L = ev.filter((e) => e.type === t).sort((a, b) => !!vgOf(a) - !!vgOf(b) || encEu(a) - encEu(b));
    const sl = encSelable(t), allOn = sl.length && sl.every((e) => ESEL.has(+e.id));
    const rd = t === 'in' ? L.filter((e) => !vgOf(e) && !e.done) : [], nr = rd.filter((e) => e.ready).length;
    return `<section><h3>${ico(ic, 'sm')}${title} <span class="cnt">${L.length}</span>${rd.length ? ` <span class="c ${nr === rd.length ? 'g' : ''}" style="margin-left:8px;font-weight:500;text-transform:none;letter-spacing:0" title="Отметка «комната готова» у ожидающих прибытия">комнат готово: ${nr} из ${rd.length}</span>` : ''}</h3><div class="tw"><table class="enc"><thead><tr><th class="ck">${sl.length ? `<input type="checkbox" title="Отметить все" ${allOn ? 'checked' : ''} onchange="encSelAll('${t}',this.checked)">` : ''}</th><th style="width:42px">№</th><th style="width:76px">Время</th><th>ФИО</th><th>Комната</th><th style="width:108px"></th></tr></thead><tbody>${L.map(row).join('') || `<tr><td colspan="6" class="mu" style="text-align:center;padding:32px">${all.length ? 'Ничего не найдено' : 'Нет записей'}</td></tr>`}</tbody></table></div></section>`;
  };
  const isToday = S.date === today();
  const impEu = `<button class="b p" onclick="openEuss()">${ico('up', 'sm')}Импорт перевахтовки EUSS</button>`;
  $('#main').innerHTML = `
  <div class="mtabs enc-tabs" style="margin-top:0"><button class="${eu ? '' : 'on'}" onclick="setTab('all')">Все <small>${dayAll.length}</small></button><button class="${eu ? 'on' : ''}" onclick="setTab('euss')">EUSS · перевахтовка <small>${nEu}</small></button></div>
  <div class="bar enc-bar">
    <div class="datesw"><button class="b g ic ro-ok" title="Предыдущий день" onclick="setDate(-1)">${ico('left')}</button>
      <label class="dlbl"><b>${fmtD(S.date)}</b><span>${isToday ? 'сегодня' : WD[new Date(S.date + 'T00:00:00').getDay()]}</span><input type="date" value="${S.date}" onchange="S.date=this.value;render()"></label>
      <button class="b g ic ro-ok" title="Следующий день" onclick="setDate(1)">${ico('right')}</button></div>
    ${isToday ? '' : `<button class="b g ro-ok" onclick="S.date=today();render()">Сегодня</button>`}
    <span class="sp"></span>
    ${eu ? impEu : `<label class="b p">${ico('up', 'sm')}Импорт файла за день<input type="file" class="hid" accept=".xlsx" onchange="importXlsx(this.files[0]);this.value=''"></label>`}
    <button class="b ro-ok" onclick="openPrint()">${ico('file', 'sm')}Печать</button>
    ${eu ? '' : `<button class="b" onclick="openTravel()">${ico('cal', 'sm')}Travel-календарь</button>`}
    <button class="b" onclick="openAdd()">${ico('plus', 'sm')}Добавить вручную</button>
  </div>
  ${all.length ? `<div class="kpis">
    <div class="kpi"><div class="l">Прибытие</div><div class="v">${di} <span class="mu" style="font-size:16px">из ${I.length}</span></div><div class="meter"><i style="width:${I.length ? Math.round(di / I.length * 100) : 0}%"></i></div></div>
    <div class="kpi"><div class="l">Отправление</div><div class="v">${dout} <span class="mu" style="font-size:16px">из ${O.length}</span></div><div class="meter"><i style="width:${O.length ? Math.round(dout / O.length * 100) : 0}%"></i></div></div>
    ${nVg ? `<div class="kpi"><div class="l">В других ВГ</div><div class="v">${nVg}</div><div class="s">${CAMP_LIST.filter((c) => c.id !== CAMP.id).map((c) => esc(c.title) + ' ' + all.filter((e) => e.vg === c.id).length).join(' · ')}</div></div>` : ''}
  </div>` : ''}
  ${all.length ? `<div class="cols">${tbl('in', 'Прибытие', 'bus')}${tbl('out', 'Отправление', 'out')}</div>`
    : eu ? `<div class="card empty">${ico('inbox')}<div class="big" style="color:var(--tx)">На ${fmtD(S.date)} записей EUSS нет</div>
       <div style="margin:6px 0 18px">Загрузите файл перевахтовки EUSS — ФИО запишутся как в ADR, люди разойдутся по своим городкам.</div>${impEu}</div>`
    : `<div class="card empty">${ico('inbox')}<div class="big" style="color:var(--tx)">На ${fmtD(S.date)} записей нет</div>
       <div style="margin:6px 0 18px">Загрузите файл прибытий и отправлений — записи разложатся по таблицам.</div>
       <label class="b p">${ico('up', 'sm')}Импорт файла за день<input type="file" class="hid" accept=".xlsx" onchange="importXlsx(this.files[0]);this.value=''"></label></div>`}
  ${ESEL.size ? `<div class="bar dsel float" style="left:50%"><span>Отмечено: <b>${ESEL.size}</b></span>
    ${selOut().length ? `<button class="b p" onclick="encOutTime()" title="Изменить время отбытия у отмеченных отправлений">${ico('clock', 'sm')}Время отбытия (${selOut().length})</button>` : ''}
    ${CAMP_LIST.filter((c) => c.id !== CAMP.id).map((c) => `<button class="b p" onclick="moveSelGo('${c.id}')">${ico('right', 'sm')}В ${esc(c.title)}</button>`).join('')}
    <button class="b g" onclick="ESEL.clear();render()">Снять отметки</button></div>` : ''}
  <div class="enc-foot"><button class="b g s ro-ok" onclick="report()">${ico('down', 'sm')}Отчёт за день</button><button class="b g s" onclick="editCompanies()">Справочник компаний</button></div>`;
}
// окно «Добавить вручную» — отдельный слой, чтобы поверх него можно было открыть выбор комнаты
function openAdd() {
  let m = document.getElementById('am');
  if (!m) { m = document.createElement('div'); m.id = 'am'; m.className = 'pk'; m.onclick = (e) => { if (e.target === m) closeAdd(); }; document.body.appendChild(m); }
  const f = (l, i) => `<label class="fld"><span>${l}</span>${i}</label>`;
  m.innerHTML = `<div class="pkb" style="max-width:720px"><div class="mh"><div><h2>Новая запись</h2><div class="mu">на ${fmtD(S.date)} · найдите по ФИО или введите табельный номер + Enter — данные подставятся</div></div>
    <button class="b g ic x" onclick="closeAdd()">${ico('x')}</button></div>
    <div class="nf"><div class="nf-in">${ico('search', 'sm')}<input id="nf-a" placeholder="Поиск по ФИО — для подрядчиков без таб. № (можно по-русски или латиницей)" oninput="clearTimeout(window.nft);window.nft=setTimeout(encFind,200)" autocomplete="off"></div><div id="nf-a-r" class="nf-r"></div></div>
    <div class="grid3">
      ${f('Тип', '<select id="ft"><option value="in">Прибытие</option><option value="out">Отправление</option></select>')}
      ${f('Время', '<input id="fm" placeholder="18:40 / DAY SHIFT">')}
      ${f('Таб. №', `<input id="fe" placeholder="Enter — найти" onkeydown="if(event.key==='Enter')lookup()">`)}
      ${f('Имя', '<input id="fn">')}${f('Фамилия', '<input id="fu">')}
      ${f('Компания', `<input id="fc" list="dl-comp"><datalist id="dl-comp">${companies().map((c) => `<option value="${esc(c)}">`).join('')}</datalist>`)}
      ${f('Блок', '<input id="fb">')}${f('Комната', '<input id="fr">')}${f('Выезд (до)', '<input id="fo" type="date">')}
    </div>
    <div class="mf"><button class="b" style="margin-right:auto" onclick="openPicker()">${ico('home', 'sm')}Выбрать комнату</button>
      <button class="b" onclick="closeAdd()">Отмена</button><button class="b p" onclick="addEvM()">${ico('plus', 'sm')}Добавить</button></div></div>`;
  m.style.display = 'block';
  setTimeout(() => $('#fe').focus(), 50);
}
function closeAdd() { const m = document.getElementById('am'); if (m) m.style.display = 'none'; }
function addEvM() { const n = DB.enc.length; addEv(); if (DB.enc.length > n) { closeAdd(); toast('Запись добавлена'); } }
function openTravel() {
  S.tf = S.tt = S.date;                              // по умолчанию — всё на открытый день
  pkShow(`<div class="pkb" style="max-width:520px"><div class="mh"><div><h2>Travel-календарь</h2><div class="mu">Записи ложатся на даты, указанные здесь, а не в файле</div></div>
    <button class="b g ic x" onclick="closePicker()">${ico('x')}</button></div>
    <div class="hint-q" style="margin:0 0 12px">${uiTip(`Укажите один день (с 09.12 по 09.12) — все прибытия и отправления из файла (например, за 9-е и 10-е) загрузятся на этот день. Даты файла за пределами периода переносятся на ближайший его край.`, 'Как выбрать даты')}</div>
    <div class="grid2"><label class="fld"><span>С</span><input type="date" value="${S.tf}" onchange="S.tf=this.value"></label><label class="fld"><span>По</span><input type="date" value="${S.tt}" onchange="S.tt=this.value"></label></div>
    <div class="mf"><button class="b" onclick="closePicker()">Отмена</button>
      <label class="b p">${ico('up', 'sm')}Выбрать файл .xlsx<input type="file" class="hid" accept=".xlsx" onchange="closePicker();importTravel(this.files[0]);this.value=''"></label></div></div>`);
}
const setDate = (n) => { S.date = shiftDay(S.date, n); render(); };

// ───────── ДОБАВЛЕНИЕ / ПОИСК ПО ТАБ. № ─────────
function lookup() {
  const e = $('#fe').value.trim().toLowerCase();
  if (!e) return;
  let p = DB.people.find((x) => sameEmp(x.emp, e)) || DB.book.find((x) => sameEmp(x.emp, e));
  if (!p) { const s = (DB.staff || []).find((x) => sameEmp(x.e, e)); if (s) p = { name: s.n, sur: s.s, emp: s.e, comp: s.c, key: s.k || assignedFor({ name: s.n, sur: s.s, emp: s.e })?.key || '' }; }
  if (!p) return toast('Табельный № не найден в проживании и справочнике');
  $('#fn').value = p.name; $('#fu').value = p.sur; $('#fc').value = p.comp || '';
  if (p.key) { const [b, r] = p.key.split('|'); $('#fb').value = b; $('#fr').value = r; }
  toast('Данные подставлены: ' + full(p));
}
// поиск по ФИО в «Добавить вручную»: проживающие, недавно выехавшие, справочник, брони, рейтинг
// кэш: список и разобранный текст для поиска пересобираются, только когда сменились сами данные
let ES_C = null;
const ES_PREP = new Map();
function encSources() {
  const c = ES_C;
  if (c && c.P === DB.people && c.St === DB.staff && c.Lf === DB.left && c.B === DB.book && c.R === DB.rating) return c.out;
  const out = encSources0();
  if (ES_PREP.size > 150000) ES_PREP.clear();
  out.forEach((x) => { const t = full(x) + ' ' + (x.f || '') + ' ' + x.emp + ' ' + x.comp; let w = ES_PREP.get(t); if (!w) ES_PREP.set(t, (w = uiPrep(t))); x.pre = w; });
  ES_C = { P: DB.people, St: DB.staff, Lf: DB.left, B: DB.book, R: DB.rating, out };
  return out;
}
function encSources0() {
  const out = [], seen = new Set();
  const add = (src, x, more) => {
    if (!x || !(x.name || x.sur)) return;
    const id = (x.emp ? 'e' + String(x.emp).trim() : 'n' + full(x).split(/\s+/).map(uiNrm).sort().join(' ')) + (src === 'live' ? '|' + x.id : '');
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ src, name: x.name || '', sur: x.sur || '', emp: x.emp || '', comp: x.comp || '', ...more });
  };
  DB.people.forEach((p) => add('live', p, { key: p.key, out: p.out }));
  (DB.left || []).slice().reverse().forEach((p) => add('left', p, { key: p.key, gone: p.gone }));
  (DB.staff || []).forEach((s) => add('staff', { name: s.n, sur: s.s, emp: s.e, comp: s.c }, { f: s.f, key: s.k, sw: s.w, sx: s.x }));
  (DB.book || []).forEach((b) => add('book', b, { key: b.key, from: b.from }));
  Object.values(DB.rating || {}).forEach((r) => add('rate', r));
  return out;
}
function encWhere(x) {
  const ar = x.src !== 'live' ? assignedFor(x) : null;
  if (x.src === 'live') return `<span class="c g">живёт ${kd(x.key)}</span>`;
  if (x.src === 'left') return `<span class="c">выехал ${new Date(x.gone).toLocaleDateString('ru-RU').slice(0, 5)}${x.key ? ' из ' + kd(x.key) : ''}</span>`;
  if (x.src === 'book') return `<span class="c y">бронь ${kd(x.key)}</span>`;
  if (x.src === 'staff') return `<span class="c a">справочник${x.key ? ' · закреплён ' + kd(x.key) : x.sw && x.sw !== CAMP.id ? ' · ' + esc(vgT(x.sw)) : ''}${x.sx ? ' · ' + esc(x.sx) : ''}</span>`;
  return ar ? `<span class="c a">закреплён ${kd(ar.key)}</span>` : '<span class="c">был в лагере (рейтинг)</span>';
}
function encFind() {
  const q = $('#nf-a').value.trim(), box = $('#nf-a-r');
  if (q.length < 2) { box.innerHTML = ''; return; }
  const F = [];
  for (const x of encSources()) { const sc = uiFind(q, x.pre); if (sc) F.push({ ...x, sc }); }
  const L = (S.nf = F.sort((a, b) => b.sc - a.sc).slice(0, 8));
  box.innerHTML = L.map((x, i) => { const rt = rtGet(DB, x); return `<button class="nf-i" onclick="encPick(${i})"><span><b>${esc(full(x))}</b>${x.f ? ` <span class="mu">${esc(x.f)}</span>` : ''}<br><span class="mu">${[x.emp && 'таб. ' + esc(x.emp), esc(x.comp)].filter(Boolean).join(' · ') || 'компания не указана'}</span></span>${encWhere(x)}${rt?.s ? `<span class="c ${rt.s <= 2 ? 'r' : 'g'}">★ ${rt.s}/5</span>` : ''}</button>`; }).join('')
    || '<div class="mu" style="padding:8px 2px">Никого не найдено — заполните данные вручную</div>';
}
function encPick(i) {
  const x = (S.nf || [])[i];
  if (!x) return;
  $('#fn').value = x.name; $('#fu').value = x.sur;
  if (x.emp) $('#fe').value = x.emp;
  if (x.comp) $('#fc').value = x.comp;
  // комната: где живёт → закреплённая → из справочника → из брони
  const k = (x.src === 'live' && x.key) || assignedFor(x)?.key || x.key || '';
  if (k && k.includes('|')) { const [b, r] = k.split('|'); $('#fb').value = b; $('#fr').value = r; }
  if (x.src === 'live' && x.out && $('#fo')) $('#fo').value = x.out;
  if (x.src === 'live' && $('#ft').value === 'in') toast(full(x) + ' уже живёт в ' + kd(x.key) + ' — проверьте тип записи');
  else { const rt = rtGet(DB, x); toast('Данные подставлены: ' + full(x) + (rt && rt.s <= 2 ? ` · ⚠ рейтинг ${rt.s}/5` : '')); }
  $('#nf-a-r').innerHTML = ''; $('#nf-a').value = '';
}
function addEv() {
  const e = { id: 0, type: $('#ft').value, date: S.date, time: $('#fm').value.trim(), name: $('#fn').value.trim(), sur: $('#fu').value.trim(), emp: $('#fe').value.trim(), comp: $('#fc').value.trim(), block: $('#fb').value.trim(), room: $('#fr').value.trim(), out: $('#fo').value, done: false };
  if (!e.name && !e.sur) return toast('Укажите имя');
  mut(() => { e.id = newId(); e.n = Math.max(0, ...DB.enc.filter((x) => x.date === S.date && x.type === e.type).map((x) => x.n)) + 1; DB.enc.push(e); const cs = companies(); if (e.comp && !cs.includes(e.comp)) DB.companies = [...cs, e.comp]; });
}
// удалённая запись остаётся скрытой отметкой: повторный импорт того же листа не вернёт человека, номера не сдвигаются
const del = async (id) => {
  const e = DB.enc.find((x) => x.id == id);
  if (!e || !(await uiDialog({ title: 'Удалить запись?', body: `<p><b>${esc(e.mid ? [e.sur, e.name, e.mid].join(' ') : full(e))}</b> — ${e.type === 'in' ? 'прибытие' : 'отправление'} ${fmtD(e.date)}, № ${encNo(e) || '—'}.</p><div class="mu">Номера остальных сдвинутся по порядку. При повторном импорте этого листа человек не вернётся.</div>`, ok: 'Удалить', danger: true }))) return;
  mut(() => { const x = DB.enc.find((y) => y.id == id); if (x) x.del = true; });
};


// кто сейчас живёт в проживании: по табельному №, потом по имени и фамилии
function residentFor(e) {
  let p = e.emp ? DB.people.find((x) => sameEmp(x.emp, e.emp)) : null;
  if (!p) {
    p = DB.people.find((x) => samePerson(e, x)) || null;
  }
  return p || null;
}
function depart(id) {
  mut(() => {
    const e = DB.enc.find((x) => x.id == id), p = residentFor(e);
    if (p) {
      const [b, r] = p.key.split('|');
      e.snap = p; e.block = b; e.room = r;
      uiGone(DB, p);
      log('Выселение (Enclosement)', `${full(e)} из ${p.key}`);
      toast('Выселен из ' + kd(p.key));
    } else toast('Отмечен (в проживании не найден)');
    e.done = true;
  });
}
function undo(id) {
  mut(() => {
    const e = DB.enc.find((x) => x.id == id);
    if (e.type === 'in' && e.pid) DB.people = DB.people.filter((p) => p.id !== e.pid);
    if (e.type === 'out' && e.snap && !DB.people.some((p) => p.id === e.snap.id)) { uiUngone(DB, e.snap.id); DB.people.push(e.snap); }
    e.done = false; delete e.pid; delete e.snap;
  });
}

// ───────── ИМПОРТ EXCEL / ОТЧЁТ ─────────
const tm = (v) => typeof v === 'number' ? String(Math.floor(Math.round(v * 1440) % 1440 / 60)).padStart(2, '0') + ':' + String(Math.round(v * 1440) % 60).padStart(2, '0') : String(v || '').trim();
// один и тот же человек в один день и в одну сторону: по таб. №, иначе по фамилии и имени
const idk = (e) => e.type + '|' + e.date + '|' + (e.emp ? 'e' + e.emp : 'n' + [nrm(e.sur), nrm(e.name)].sort().join('-'));
// где человек: живёт или закреплён (в данных любого городка)
// слова имени без пометок: убираем всё с цифрами («09/12», «А8/1»), «over», одиночные буквы
const words = (...a) => a.join(' ').split(/\s+/).filter((w) => w && !/\d/.test(w) && !/^over$/i.test(w)).map(nrm).filter((w) => w.length > 1);
// тот же человек: таб. № совпал, или фамилия и имя из листа оба есть среди слов имени в списке (в любом порядке и алфавите)
// слова имени человека из списка — считаем один раз на запись (кэш сбрасывается вместе с объектом)
const WC = new WeakMap();
const wordsOf = (x) => { let w = WC.get(x); if (!w || w.n !== x.name || w.s !== x.sur) { w = new Set(words(x.name, x.sur)); w.n = x.name; w.s = x.sur; WC.set(x, w); } return w; };
// фамилия и имя записи Enclosement (первые слова) — тоже один раз на запись
const EC = new WeakMap();
const keyOf = (e) => { let k = EC.get(e); if (!k || k.n !== e.name || k.s !== e.sur) { k = { n: e.name, s: e.sur, a: words(e.sur)[0], b: words(e.name)[0] }; EC.set(e, k); } return k; };
function samePerson(e, x) {
  if (sameEmp(e.emp, x.emp)) return true;
  const k = keyOf(e);
  if (!k.a || !k.b) return false;
  const W = wordsOf(x);
  return W.has(k.a) && W.has(k.b);
}
function whereIn(db, e) {
  const hit = (x) => samePerson(e, x);
  const p = (db.people || []).find(hit), a = (db.assign || []).find(hit);
  // свой городок: если нет ни жильца, ни закрепления ADR — комната из справочника «Закрепления»
  const s = !p && !a && db === DB ? assignedFor(e) : null;
  if (e.type === 'out') return p ? p.key : a ? a.key : s ? s.key : '';
  return a ? a.key : p ? p.key : s ? s.key : '';
}
// добавить записи в список (без перезаписи): уже существующие — обновляются (время, автобус), новые — получают следующий №
function mergeEnc(list, recs) {
  const by = {}; list.forEach((e) => (by[idk(e)] = e));
  let add = 0, upd = 0;
  recs.forEach((r) => {
    // таб. № подставлен из ADR, а запись загружена раньше без него — это тот же человек
    // запись загружена раньше с написанием из файла / без таб. № — это тот же человек (отметки сохраняем)
    const x = by[idk(r)] || (r.adrN && r.emp ? by[idk({ ...r, emp: '' })] : undefined) ||
      (r.o ? by[idk({ ...r, ...r.o })] || by[idk({ ...r, ...r.o, emp: '' })] : undefined);
    if (x && x.del) return;                                   // удалён вручную — не возвращаем
    // ФИО исправлено по ADR (Travel) — у уже загруженной записи тоже меняем написание
    if (x && r.adrN && !x.done) { x.name = r.name; x.sur = r.sur; if (!x.emp && r.emp) x.emp = r.emp; }
    if (x) { ['time', 'train', 'route', 'bus', 'comp', 'mid', 'ru', 'pos', 'vg', 'vgRoom'].forEach((k) => { if (r[k] && !(k[0] === 'v' && x.done) && !(x.tmE && (k === 'time' || k === 'bus'))) x[k] = r[k]; }); if (!x.block && r.block) { x.block = r.block; x.room = r.room; } upd++; return; }
    const n = Math.max(0, ...list.filter((e) => e.date === r.date && e.type === r.type).map((e) => e.n || 0)) + 1;
    const e = { ...r, id: newId(), n, out: r.out || '', done: false, src: 'file' };
    delete e.adrN; delete e.o;
    list.push(e); by[idk(e)] = e; add++;
  });
  return { add, upd };
}
// «Импорт файла» — наша таблица Enclosement (как было): заменяет записи выбранного дня данными из файла
function importXlsx(f) {
  if (!f) return;
  const r = new FileReader();
  r.onload = (ev) => {
    try {
      const wb = XLSX.read(ev.target.result, { type: 'array' });
      const ws = wb.Sheets['Прибытия и Отправления'] || wb.Sheets[wb.SheetNames[0]];
      const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      const out = [];
      // значения-ошибки Excel (#N/A) считаем пустыми
      const c = (r, i) => { const s = String(r[i] ?? '').trim(); return s.startsWith('#') ? '' : s; };
      // в имени и фамилии не бывает чисто цифр (так иногда приходит код ошибки)
      const nmc = (r, i) => { const s = c(r, i); return /^\d+$/.test(s) ? '' : s; };
      let ni = 0, no = 0;
      for (let i = 4; i < raw.length; i++) {
        const r = raw[i];
        if (nmc(r, 3) || nmc(r, 4)) out.push({ type: 'in', n: ++ni, time: tm(r[1]), name: nmc(r, 3), sur: nmc(r, 4), emp: c(r, 5), comp: c(r, 6), block: c(r, 7), room: c(r, 8) });
        if (nmc(r, 19) || nmc(r, 20)) out.push({ type: 'out', n: ++no, time: tm(r[17]), name: nmc(r, 19), sur: nmc(r, 20), emp: c(r, 21), comp: c(r, 22), block: c(r, 23), room: c(r, 24) });
      }
      mut(() => {
        if (DB.enc.some((e) => e.date === S.date)) {
          if (!confirm('На ' + S.date + ' уже есть записи. Заменить их данными из файла?')) return;
          DB.enc = DB.enc.filter((e) => e.date !== S.date);
        }
        out.forEach((e) => DB.enc.push({ ...e, id: newId(), date: S.date, out: '', done: false }));
        log('Импорт Enclosement', `${S.date}: ${ni} прибытий, ${no} отправлений`);
        toast(`Импорт: ${ni} прибытий, ${no} отправлений на ${S.date}`);
      });
    } catch (err) { alert('Ошибка импорта: ' + err.message); }
  };
  r.readAsArrayBuffer(f);
}
// импорт Travel-календаря: раскладка по городкам, слияние без перезаписи, итоговое окно
async function importRecs(recs, fname, opt = {}) {
      load();
      // распределение по городкам: свой — если человек живёт/закреплён здесь или нигде; иначе — городок, где он живёт/закреплён
      const others = {}, mine = [];
      let otherDB = [];
      if (window.sbCamp && sbCamp.ok()) {
        toast('Проверяю другие городки…');
        otherDB = await Promise.all(CAMP_LIST.filter((c) => c.id !== CAMP.id).map(async (c) => {
          try {
            const [people, assign] = await Promise.all(['people', 'assign'].map((t) => sbCamp.fetch(c.prefix, t).then((R) => R.map((x) => x.data).filter((d) => d && !d.gone))));
            return { c, db: { people, assign } };
          } catch (e) { return { c, db: null, err: e.message || String(e) }; }
        }));
      }
      // справочник сотрудников: «живёт в Перманенте / Кереге» — если в базах городков человека не нашли
      const note = opt.pre ? opt.pre(recs, otherDB) : '';                // EUSS: ФИО как в ADR (по базам всех городков)
      const staffVg = (r) => { const s = (DB.staff || []).find((x) => x.w && x.w !== CAMP.id && samePerson(r, { name: x.n, sur: x.s, emp: x.e })); return s && otherDB.find((o) => o.c.id === s.w && o.db); };
      const dest = new Map();                                             // куда ушёл каждый (для сверки с колонкой файла)
      recs.forEach((r) => {
        const k = whereIn(DB, r);
        dest.set(r, CAMP.id);
        if (k) { const [b, n] = k.split('|'); return mine.push({ ...r, block: b, room: n }); }
        // нигде не живёт и не закреплён — городок из колонки файла (перевахтовка EUSS)
        const o = otherDB.find((x) => x.db && whereIn(x.db, r)) || staffVg(r) || (r.fvg && r.fvg !== CAMP.id ? otherDB.find((x) => x.c.id === r.fvg && x.db) : null);
        if (o) { o.hit = (o.hit || 0) + 1; dest.set(r, o.c.id); }
        if (o) {
          const w = whereIn(o.db, r), [b, n] = w ? w.split('|') : ['', ''];
          (others[o.c.id] = others[o.c.id] || { c: o.c, L: [] }).L.push({ ...r, block: b, room: n, from: CAMP.id });
          if (KEEP_VG) mine.push({ ...r, vg: o.c.id, vgRoom: b ? b + '-' + n : '' });
        }
        else mine.push(r);
      });
      let res;
      const away = new Set(Object.values(others).flatMap((o) => o.L.map(idk)));
      let moved = 0;
      mut(() => {                                                // ранее загруженные сюда, но живущие в другом ВГ — убираем отсюда (там они появятся); в Туране — остаются с пометкой
        if (!KEEP_VG) for (let i = DB.enc.length - 1; i >= 0; i--) { const e = DB.enc[i]; if (!e.done && !e.del && away.has(idk(e))) { DB.enc.splice(i, 1); moved++; } }
        res = mergeEnc(DB.enc, mine); log('Импорт Enclosement', `${fname}: +${res.add}, обновлено ${res.upd}`); });
      const sent = [];
      for (const id in others) sent.push(await sendToCamp(others[id].c, others[id].L));
      const dates = [...new Set(recs.map((r) => r.date))].sort();
      if (dates.length && !dates.includes(S.date)) { S.date = dates[0]; render(); }
      uiDialog({
        title: 'Импорт завершён', ok: 'Готово', cancel: '',
        body: `<p>Даты в файле: <b>${dates.map(fmtD).join(', ')}</b></p>
          <div class="bkw" style="background:var(--gr-s,#e9f8f1);border-color:#bfe8d4"><div class="bkw-h" style="color:#1e7a50">${ico('check', 'sm')}${CAMP.title}</div>
          <div class="bkw-i">Новых записей: <b>${res.add}</b>${res.upd ? ` · уже в списке: <b>${res.upd}</b>` : ''}${moved ? ` · перенесено в другие ВГ из списка: <b>${moved}</b>` : ''}${KEEP_VG && away.size ? ` · из них в других ВГ (остаются в списке с пометкой): <b>${mine.filter((r) => r.vg).length}</b>` : ''}</div></div>
          ${note}${(() => { const d = recs.filter((r) => r.fvg && dest.get(r) !== r.fvg);
            return d.length ? `<div class="mu" style="margin:-4px 0 8px">В файле указан другой городок у <b>${d.length}</b> чел. — ушли туда, где живут или закреплены по ADR: ${esc(d.slice(0, 15).map((r) => full(r) + ' (' + vgT(dest.get(r)) + ')').join(', '))}${d.length > 15 ? '…' : ''}</div>` : ''; })()}
          ${sent.map((x) => `<div class="bkw"><div class="bkw-h">${ico('right', 'sm')}Отправлено в ${esc(x.c.title)}</div><div class="bkw-i">${x.err ? `<span style="color:var(--rd)">Не удалось: ${esc(x.err)}</span>` : `новых: <b>${x.add}</b>${x.upd ? `, уже в списке: <b>${x.upd}</b>` : ''} — живут или закреплены там`}</div></div>`).join('')}
          ${otherDB.length ? `<div class="mu" style="margin-top:6px"><b>Проверка других городков:</b><br>${otherDB.map((x) => x.err ? `${esc(x.c.title)}: ошибка чтения — ${esc(x.err)}`
            : `${esc(x.c.title)}: в базе ${x.db.people.length} жильцов и ${x.db.assign.length} закреплений, найдено ${x.hit || 0}` + (!x.db.people.length && !x.db.assign.length ? ' — <b>пусто: загрузите ADR на сайте этого городка</b>' : '')).join('<br>')}</div>` : ''}
          ${window.sbCamp && sbCamp.ok() ? '' : '<div class="mu">Нет связи с базой — другие городки не проверялись, все записи остались здесь.</div>'}`,
      });
}
// записать прибытия/отправления в Enclosement другого городка (слиянием, без перезаписи)
async function sendToCamp(c, recs) {
  try {
    const rows = (await sbCamp.fetch(c.prefix, 'enc')).map((x) => x.data);
    if (recs.some((r) => !r.block)) {                          // комната в том городке: где живёт / закреплён
      const [people, assign] = await Promise.all(['people', 'assign'].map((t) => sbCamp.fetch(c.prefix, t).then((R) => R.map((x) => x.data).filter((d) => d && !d.gone))));
      recs = recs.map((r) => { if (r.block) return r; const k = whereIn({ people, assign }, r); return k ? { ...r, block: k.split('|')[0], room: k.split('|')[1] } : r; });
    }
    const before = new Map(rows.map((e) => [e.id, JSON.stringify(e)]));
    const r = mergeEnc(rows, recs);
    const ch = rows.filter((e) => before.get(e.id) !== JSON.stringify(e)).map((e) => ({ id: String(e.id), data: e }));
    if (ch.length) await sbCamp.upsert(c.prefix, 'enc', ch);
    log('Enclosement → ' + c.title, `новых ${r.add}, обновлено ${r.upd}`);
    return { c, ...r };
  } catch (e) { return { c, add: 0, upd: 0, err: e.message || String(e) }; }
}
// перевести запись в другой городок (ВГ)
function moveCamp(id) {
  const e = DB.enc.find((x) => x.id == id);
  if (!e) return;
  if (!(window.sbCamp && sbCamp.ok())) return toast('Нет связи с базой — перевод невозможен');
  const L = CAMP_LIST.filter((c) => c.id !== CAMP.id);
  pkShow(`<div class="pkb" style="max-width:440px"><div class="mh"><div><h2>Перевести в другой ВГ</h2><div class="mu">${esc(full(e))} · ${e.type === 'in' ? 'прибытие' : 'отправление'} ${fmtD(e.date)}</div></div>
    <button class="b g ic x" onclick="closePicker()">${ico('x')}</button></div>
    <div class="mu" style="margin-bottom:12px">Запись уйдёт в Enclosement выбранного городка${KEEP_VG ? ' и останется здесь с пометкой' : ' и исчезнет отсюда'}.</div>
    <div class="row">${L.map((c) => `<button class="b p" onclick="moveCampGo(${id},'${c.id}')">${ico('right', 'sm')}${esc(c.title)}</button>`).join('')}</div></div>`);
}
async function moveCampGo(id, cid) {
  closePicker();
  load();
  const e = DB.enc.find((x) => x.id == id), c = CAMP_LIST.find((x) => x.id === cid);
  if (!e || !c) return;
  const { id: _i, n: _n, done: _d, block: _b, room: _r, pid: _p, snap: _s, ready: _rd, cp: _cp, ...rest } = e;
  const r = await sendToCamp(c, [{ ...rest, from: CAMP.id }]);
  if (r.err) return uiDialog({ title: 'Не удалось перевести', body: `<p>${esc(r.err)}</p><div class="mu">Возможно, нет прав на запись в ${esc(c.title)} — выполните SQL из supabase/enc_cross_camp.sql.</div>`, ok: 'Понятно', cancel: '' });
  mut(() => { if (KEEP_VG) { const x = DB.enc.find((y) => y.id == id); x.vg = cid; x.vgRoom = ''; } else DB.enc = DB.enc.filter((x) => x.id != id); log('Перевод в ' + c.title, `${full(e)} (${e.type === 'in' ? 'прибытие' : 'отправление'} ${e.date})`); });
  toast('Переведён в ' + c.title);
}
// массовый перевод отмеченных в другой городок
async function moveSelGo(cid) {
  load();
  const c = CAMP_LIST.find((x) => x.id === cid), L = DB.enc.filter((e) => ESEL.has(+e.id) && !e.done && !e.del && !vgOf(e));
  if (!c || !L.length) return;
  if (!(window.sbCamp && sbCamp.ok())) return toast('Нет связи с базой — перевод невозможен');
  if (!(await uiDialog({ title: 'Перевести в ' + c.title + '?', body: `<p>Записей: <b>${L.length}</b>. Они уйдут в Enclosement ${esc(c.title)}${KEEP_VG ? ' и останутся здесь с пометкой, без номера' : ' и исчезнут отсюда'}. Номера остальных сдвинутся по порядку.</p>`, ok: 'Перевести' }))) return;
  const recs = L.map((e) => { const { id: _i, n: _n, done: _d, block: _b, room: _r, pid: _p, snap: _s, ready: _rd, cp: _cp, ...rest } = e; return { ...rest, from: CAMP.id }; });
  const r = await sendToCamp(c, recs);
  if (r.err) return uiDialog({ title: 'Не удалось перевести', body: `<p>${esc(r.err)}</p><div class="mu">Возможно, нет прав на запись в ${esc(c.title)} — выполните SQL из supabase/enc_cross_camp.sql.</div>`, ok: 'Понятно', cancel: '' });
  const ids = new Set(L.map((e) => e.id));
  mut(() => { if (KEEP_VG) DB.enc.forEach((x) => { if (ids.has(x.id)) { x.vg = cid; x.vgRoom = ''; } }); else DB.enc = DB.enc.filter((x) => !ids.has(x.id));
    log('Перевод в ' + c.title, `${L.length} записей: ${L.slice(0, 10).map(full).join(', ')}${L.length > 10 ? '…' : ''}`); });
  ESEL.clear(); render();
  toast(`Переведено в ${c.title}: ${L.length}`);
}
// время отбытия, которое видно в строке: автобус из этого городка (если есть в листе), иначе время из файла
const outTm = (e) => (e.bus && e.bus[CAMP.id]) || e.time || '';
const selOut = () => DB.enc.filter((e) => ESEL.has(+e.id) && e.type === 'out' && !e.done && !e.del && !vgOf(e));
// массово: новое время отбытия у отмеченных отправлений (повторная загрузка файла его не перезапишет)
async function encOutTime() {
  load();
  const L = selOut();
  if (!L.length) return toast('Отметьте отправления');
  const T = [...new Set(L.map(outTm))], cur = T.length === 1 ? T[0] : '';
  const ok = await uiDialog({ title: 'Время отбытия', ok: 'Сохранить',
    body: `<p>Отправлений: <b>${L.length}</b>${T.length > 1 ? ` · сейчас разное время: ${T.slice(0, 5).map((t) => esc(t || '—')).join(', ')}${T.length > 5 ? '…' : ''}` : ''}</p>
      <label class="fld"><span>Новое время</span><input id="ot-t" type="time" value="${esc(/^\d{1,2}:\d{2}$/.test(cur) ? cur.padStart(5, '0') : '')}" style="font-size:18px;padding:8px"></label>` });
  if (!ok) return;
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(uiDialog.vals['ot-t'] || '').trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return toast('Укажите время в виде ЧЧ:ММ');
  const t = m[1].padStart(2, '0') + ':' + m[2], ids = new Set(L.map((e) => e.id));
  mut(() => {
    DB.enc.forEach((e) => {
      if (!ids.has(e.id)) return;
      if (e.bus && e.bus[CAMP.id]) e.bus = { ...e.bus, [CAMP.id]: t }; else e.time = t;
      e.tmE = 1;
    });
    log('Время отбытия', `${t} — ${L.length} чел.: ${L.slice(0, 10).map(full).join(', ')}${L.length > 10 ? '…' : ''}`);
  });
  ESEL.clear(); render();
  toast(`Время отбытия ${t}: ${L.length} чел.`);
}
// полная очистка дня: убрать все записи выбранной даты
async function clearDay() {
  const L = DB.enc.filter((e) => e.date === S.date && !e.del);
  if (!L.length) return toast('На эту дату записей нет');
  const dn = L.filter((e) => e.done).length;
  const go = await uiDialog({
    title: 'Очистить ' + fmtD(S.date) + '?', ok: 'Очистить', danger: true,
    body: `<p>Будут удалены все записи на <b>${fmtD(S.date)}</b>: ${L.filter((e) => e.type === 'in').length} прибытий и ${L.filter((e) => e.type === 'out').length} отправлений.</p>
      ${dn ? `<div class="bkw"><div class="bkw-h">${ico('alert', 'sm')}Отмечено ${dn}</div><div class="bkw-i">Заселения и выселения в «Проживании» при этом не отменяются.</div></div>` : ''}`,
  });
  if (!go) return;
  mut(() => { DB.enc = DB.enc.filter((e) => e.date !== S.date); log('Очистка Enclosement', `${S.date}: удалено ${L.length}`); });
  toast('Очищено');
}
function report() { return uiEncReport(DB, S.date); }

// ───────── ПЕЧАТЬ: листы для подписи — точь-в-точь по шаблонам ресепшена ─────────
// Лист 1 — все, кроме Eurasia Service Solutions (EUSS): прибытие — «Акт приема-передачи ключей», отправление — «Жөнелту».
// Лист 2 — только EUSS, их шаблон («Келу» / «Жөнелту» с названием компании).
// № — тот же, что в Enclosement; переведённые в другой ВГ печатаются на своём месте по номеру.
// Колонки, шрифты, цвета, высота строк — как в Excel-шаблонах; колонка «Комната» в акте пустая (заполняется от руки).
const PR_EUSS = /eurasia\s*service|(^|[^a-z])euss([^a-z]|$)/i;
const PR_ACT = 'ТОО "KAZ Minerals Aktogay" (КАЗ Минералз Актогай) (далее-Компания) передает нижеподписавшимся жильцам во временное пользование ключи от жилых помещений расположенных на территории Компании.  \nВ период проживания жильцы ответственны за сохранность ключей бережное отношение к имуществу Компании за своевременную сдачу ключей на ресепшн при отъезде а также за незамедлительное информирование Ресепшиониста в случае утери либо порчи ключа.\n Подписанием настоящего Акта приема-передачи жильцы выражают согласие на удержание стоимости сердцевины замка в размере 6 190 (шесть тысяч сто девяносто) тенге в случае утери ключа согласно инструкции КМА-118-И от 23.08.2024 «Инструкция по управлению ключами в вахтовых городках».';
// ячейка: текст и стиль Excel (шрифт, размер в pt, жирный, курсив, выравнивание, заливка, рамка, объединение)
function prC(t, o = {}) {
  const st = [`font-family:'${o.f || 'Calibri'}',Calibri,Carlito,Arial,sans-serif`, `font-size:${o.sz || 11}pt`, o.b ? 'font-weight:bold' : '', o.i ? 'font-style:italic' : '',
    `text-align:${o.al || 'left'}`, `vertical-align:${o.va || 'middle'}`, o.fill ? `background:#${o.fill}` : '', o.bd ? `border:${o.bd === 'medium' ? 2 : 1}px solid #000` : '', o.wrap ? 'white-space:pre-wrap' : ''].filter(Boolean).join(';');
  return `<td${o.cs ? ` colspan="${o.cs}"` : ''}${o.rs ? ` rowspan="${o.rs}"` : ''} style="${st}">${esc(t == null ? '' : String(t)).replace(/\n/g, '<br>')}</td>`;
}
// «ТАБ. Номер»: у подрядчиков табельного нет — печатаем название компании (мельче, переносом, чтобы влезло в ячейку)
const prTab = (e, sz) => (e.emp ? prC(e.emp, { sz, b: 1, al: 'center', bd: 'thin' })
  : prC(e.comp || '', { sz: String(e.comp || '').length > 24 ? 13 : 17, b: 1, al: 'center', bd: 'thin', wrap: 1 }));
const prR = (h, cells) => `<tr style="height:${h}pt">${cells.join('')}</tr>`;
// лист: ширины колонок в единицах Excel → пиксели, весь лист уменьшается до ширины A4 (как «вписать по ширине» в Excel)
// Если лист по высоте чуть больше страницы (например, 30 человек и последний уходит на 2-й лист) — уменьшаем, чтобы
// всё уместилось на одну страницу A4; совсем длинные списки (мельче 55% — уже не читается) идут на несколько страниц.
const PR_W = 740, PR_H = 1040;                        // область печати A4 при полях 6/4 мм, px (с запасом)
function prSheet(widths, head, body, fit) {
  const px = widths.map((w) => Math.round(w * 7 + 5)), tot = px.reduce((x, y) => x + y, 0);
  const hpx = [...(head + body).matchAll(/height:([\d.]+)pt/g)].reduce((a, m) => a + +m[1] * 4 / 3 + 1, 0);
  const zw = PR_W / tot, zh = PR_H / hpx, z = fit ? Math.min(zw, zh) : zh < zw && zh >= zw * 0.55 ? zh : zw;
  return `<section style="zoom:${z.toFixed(4)}"><table style="width:${tot}px"><colgroup>${px.map((w) => `<col style="width:${w}px">`).join('')}</colgroup>${head ? `<thead>${head}</thead>` : ''}<tbody>${body}</tbody></table></section>`;
}
// «Строк на листе» (окно печати): пусто — авто (как раньше), число — каждый лист со своей шапкой, не больше N строк
const prRows = () => { const v = parseInt(localStorage.getItem('encPrRows:' + CAMP.id), 10); return v >= 5 && v <= 80 ? v : 0; };
// «Пустых строк» (окно печати): в конце основного листа — для тех, кто приехал вне списка (вписывают от руки).
// Тот же вид, что у строк со списком; номера продолжают список
// «Целый лист» — отдельный лист со своей шапкой, пустые строки до конца страницы
const prBlankRaw = () => { try { return localStorage.getItem('encPrBlank:' + CAMP.id) || ''; } catch (e) { return ''; } };
const prBlankPage = () => prBlankRaw() === 'page';
const prBlank = () => { const v = parseInt(prBlankRaw(), 10); return v > 0 && v <= 60 ? v : 0; };
function prSetBlank(v) { try { if (v === 'page' || +v) localStorage.setItem('encPrBlank:' + CAMP.id, v === 'page' ? 'page' : String(+v)); else localStorage.removeItem('encPrBlank:' + CAMP.id); } catch (e) {} openPrint(); }
// сколько строк влезает на один лист: «Строк на листе», если задано, иначе — по высоте A4 при обычном масштабе
function prFitRows(widths, top, row) {
  if (prRows()) return prRows();
  const zw = PR_W / widths.map((w) => Math.round(w * 7 + 5)).reduce((x, y) => x + y, 0);
  return Math.max(5, Math.floor((PR_H / zw - prHpx(top)) / prHpx(row)));
}
const prBlankNo = (L, k) => L.reduce((m, e) => Math.max(m, +e.n || 0), 0) + k + 1;
const prHpx = (h) => [...h.matchAll(/height:([\d.]+)pt/g)].reduce((a, m) => a + +m[1] * 4 / 3 + 1, 0);
function prPages(widths, title, cols, rows, thead) {
  let n = prRows();
  if (!n) {                                          // авто: почти влезает — уменьшаем на один лист, иначе листы по столько строк, сколько читаемо влезает
    const tot = widths.map((w) => Math.round(w * 7 + 5)).reduce((x, y) => x + y, 0), zw = PR_W / tot;
    const all = prHpx(title + cols + rows.join(''));
    if (PR_H / all >= zw * 0.55 || !rows.length) return [thead ? prSheet(widths, title, cols + rows.join('')) : prSheet(widths, '', title + cols + rows.join(''))];
    n = Math.max(5, Math.floor((PR_H / zw - prHpx(title + cols)) / (prHpx(rows.join('')) / rows.length)));
  }
  const out = [];
  for (let i = 0; i < rows.length; i += n) out.push(prSheet(widths, '', title + cols + rows.slice(i, i + n).join(''), true));
  return out;
}
function encPrintHtml(type) {
  const isIn = type === 'in', D = fmtD(S.date);
  const L = DB.enc.filter((e) => e.date === S.date && !e.del && e.type === type && !vgOf(e)).sort((a, b) => a.n - b.n).map((e) => ({ ...e, n: encNo(e) }));
  const fio = (e) => [e.sur, e.name, e.mid].filter(Boolean).join(' ') || full(e);
  const eu = L.filter((e) => PR_EUSS.test(e.comp || '')), main = L.filter((e) => !PR_EUSS.test(e.comp || ''));
  const pages = [], nb = prBlank(), bp = prBlankPage(), blank = (f) => Array.from({ length: nb }, (_, k) => f(prBlankNo(main, k)));
  // лист пустых строк: номера продолжают список
  const blankPage = (widths, top, f) => { const n = prFitRows(widths, top, f(0)); pages.push(prSheet(widths, '', top + Array.from({ length: n }, (_, k) => f(prBlankNo(main, k))).join(''), true)); };
  if ((main.length || nb || bp) && isIn) {                         // «АКТ ПРИЕМА-ПЕРЕДАЧИ КЛЮЧЕЙ»: строки 1–10 повторяются на каждой странице
    const G = '92D050', T = 'Times New Roman', th = (t, sz = 18) => prC(t, { sz, b: 1, i: 1, al: 'center', fill: G, bd: 'thin' });
    const head = prR(21, [prC('АКТ ПРИЕМА-ПЕРЕДАЧИ КЛЮЧЕЙ', { cs: 5, rs: 2, sz: 36, b: 1, al: 'center', fill: G })]) + prR(21, []) +
      prR(21, [prC(''), prC('                (П.Актогай)     ', { sz: 16, b: 1, wrap: 1 }), prC(''), prC(''), prC('')]) +
      prR(21, [prC(''), prC(''), prC(D, { f: T, sz: 14, b: 1, al: 'center' }), prC(''), prC('')]) +
      prR(27.75, [prC(PR_ACT, { cs: 5, rs: 5, sz: 13, al: 'center', va: 'top', wrap: 1 })]) + prR(27.75, []) + prR(27.75, []) + prR(27.75, []) + prR(27.75, []) +
      prR(23.25, [prC('', { f: T, sz: 14, b: 1 }), prC('Дата заезда:', { f: T, sz: 14, b: 1, al: 'right' }), prC(D, { f: T, sz: 14, b: 1, al: 'center' }), prC(''), prC('')]);
    const cols = prR(48, [th('№'), th('Ф.И.О Жильца '), th('ТАБ. Номер ', 19), th('Подпись'), th('Комната')]);
    const rows = main.map((e) => prR(39, [prC(e.n, { sz: 22, b: 1, al: 'center', bd: 'thin' }), prC(fio(e), { sz: 22, b: 1, i: 1, bd: 'thin' }), prTab(e, 19),
        prC('', { sz: 36, b: 1, al: 'center', bd: 'thin' }), prC('', { bd: 'thin' })]));
    rows.push(...blank((no) => prR(39, [prC(no, { sz: 22, b: 1, al: 'center', bd: 'thin' }), prC('', { sz: 22, b: 1, i: 1, bd: 'thin' }), prC('', { sz: 19, b: 1, al: 'center', bd: 'thin' }),
      prC('', { sz: 36, b: 1, al: 'center', bd: 'thin' }), prC('', { bd: 'thin' })])));
    if (main.length || nb) pages.push(...prPages([8, 84.57, 60.71, 18.57, 16], head, cols, rows, true));
    if (bp) blankPage([8, 84.57, 60.71, 18.57, 16], head + cols, (no) => prR(39, [prC(no, { sz: 22, b: 1, al: 'center', bd: 'thin' }), prC('', { sz: 22, b: 1, i: 1, bd: 'thin' }), prC('', { sz: 19, b: 1, al: 'center', bd: 'thin' }),
      prC('', { sz: 36, b: 1, al: 'center', bd: 'thin' }), prC('', { bd: 'thin' })]));
  }
  if ((main.length || nb || bp) && !isIn) {                        // «ЖӨНЕЛТУ/ ОТПРАВЛЕНИЕ/ DEPARTURE»
    const R = 'FF0000', h = (t) => prC(t, { sz: 22, b: 1, al: 'center', fill: R, bd: 'medium' });
    const title = prR(59.25, [prC('ЖӨНЕЛТУ/ ОТПРАВЛЕНИЕ/ DEPARTURE', { cs: 4, sz: 25, b: 1, al: 'center', fill: R, bd: 'medium' })]) +
      prR(28.5, [prC('', { sz: 20, b: 1, fill: R, bd: 'medium' }), prC('Дата выезда:', { sz: 20, b: 1, al: 'right', fill: R, bd: 'medium' }), prC(D, { sz: 20, b: 1, al: 'center', fill: R, bd: 'medium' }), prC('', { sz: 20, b: 1, fill: R, bd: 'medium' })]);
    const cols = prR(31.5, [h('№'), h('Ф.И.О Жильца '), h('ТАБ. Номер '), h('Подпись')]);
    const rows = main.map((e) => prR(46.5, [prC(e.n, { sz: 22, b: 1, al: 'center', bd: 'thin' }), prC(fio(e), { sz: 22, b: 1, i: 1, bd: 'thin' }), prTab(e, 22), prC('', { sz: 22, b: 1, bd: 'thin' })]));
    rows.push(...blank((no) => prR(46.5, [prC(no, { sz: 22, b: 1, al: 'center', bd: 'thin' }), prC('', { sz: 22, b: 1, i: 1, bd: 'thin' }), prC('', { sz: 22, b: 1, al: 'center', bd: 'thin' }), prC('', { sz: 22, b: 1, bd: 'thin' })])));
    if (main.length || nb) pages.push(...prPages([15.14, 81, 71.29, 28.57], title, cols, rows));
    if (bp) blankPage([15.14, 81, 71.29, 28.57], title + cols, (no) => prR(46.5, [prC(no, { sz: 22, b: 1, al: 'center', bd: 'thin' }), prC('', { sz: 22, b: 1, i: 1, bd: 'thin' }), prC('', { sz: 22, b: 1, al: 'center', bd: 'thin' }), prC('', { sz: 22, b: 1, bd: 'thin' })]));
  }
  if (eu.length && isIn) {                           // «Заезд EUSS»
    const B = '00B0F0', h = (t, sz = 25) => prC(t, { sz, b: 1, al: 'center', fill: B, bd: 'medium' });
    const title = prR(59.25, [prC('КЕЛУ/ ПРИБЫТИЕ/ ARRIVAL', { cs: 4, f: 'Amasis MT Pro Black', sz: 35, b: 1, al: 'center', fill: B, bd: 'medium' })]) +
      prR(59.25, [prC('', { sz: 25, b: 1, fill: B, bd: 'medium' }), prC('ТОО EURASIA SERVICE SOLUTIONS', { cs: 3, sz: 35, b: 1, al: 'center', fill: B, bd: 'medium' })]) +
      prR(38.25, [prC('', { sz: 20, b: 1, fill: B, bd: 'medium' }), prC('Дата заезда:', { sz: 20, b: 1, al: 'right', fill: B, bd: 'medium' }), prC('', { sz: 20, b: 1, fill: B, bd: 'medium' }), prC(D, { f: 'Times New Roman', sz: 14, b: 1, al: 'center', fill: B, bd: 'medium' })]);
    const cols = prR(49.5, [h('№', 22), h('Ф.И.О Жильца '), h('Компания'), h('Подпись')]);
    const rows = eu.map((e) => prR(43.5, [prC(e.n, { sz: 25, b: 1, al: 'center', bd: 'medium' }), prC(fio(e), { sz: 24, b: 1, i: 1, bd: 'medium' }), prC('EUSS', { sz: 24, b: 1, i: 1, al: 'center', bd: 'medium' }), prC('', { sz: 22, b: 1, al: 'center', bd: 'medium' })]));
    pages.push(...prPages([12.14, 95.43, 51.14, 40.29], title, cols, rows));
  }
  if (eu.length && !isIn) {                          // «ЖӨНЕЛТУ EUSS выезд»
    const O = 'FFC000', h = (t, sz = 26) => prC(t, { sz, b: 1, al: 'center', fill: O, bd: 'medium' });
    const title = prR(40.5, [prC('ЖӨНЕЛТУ/ ОТПРАВЛЕНИЕ/ DEPARTURE', { cs: 4, f: 'Aptos ExtraBold', sz: 25, b: 1, al: 'center', fill: O, bd: 'medium' })]) +
      prR(33, [prC('', { sz: 24, b: 1, fill: O, bd: 'medium' }), prC('ТОО EURASIA SERVICE SOLUTIONS', { cs: 3, sz: 25, b: 1, al: 'center', fill: O, bd: 'medium' })]) +
      prR(32.25, [prC('', { sz: 24, b: 1, fill: O, bd: 'medium' }), prC('Дата выезда:', { sz: 20, b: 1, al: 'right', fill: O, bd: 'medium' }), prC('', { sz: 24, b: 1, fill: O, bd: 'medium' }), prC(D, { sz: 24, b: 1, al: 'center', fill: O, bd: 'medium' })]);
    const cols = prR(34.5, [h('№', 24), h('Ф.И.О Жильца '), h('Компания'), h('Подпись')]);
    const rows = eu.map((e) => prR(43.5, [prC(e.n, { sz: 24, b: 1, al: 'center', bd: 'thin' }), prC(fio(e), { sz: 24, b: 1, i: 1, bd: 'thin' }), prC('EUSS', { sz: 24, b: 1, i: 1, al: 'center', bd: 'medium' }), prC('', { sz: 36, b: 1, al: 'center', bd: 'thin' })]));
    pages.push(...prPages([10, 106.14, 38.29, 35.57], title, cols, rows));
  }
  if (!pages.length) return '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${isIn ? 'Прибытие' : 'Отправление'} ${D}</title><style>
    @page { size: A4 portrait; margin: 6mm 4mm }
    body { margin: 0; color: #000; -webkit-print-color-adjust: exact; print-color-adjust: exact }
    section { margin: 0 auto } section + section { page-break-before: always }
    table { border-collapse: collapse; table-layout: fixed; margin: 0 auto }
    thead { display: table-header-group } tr { page-break-inside: avoid }
    td { padding: 0 4px; overflow: hidden; white-space: nowrap }
  </style></head><body>${pages.join('')}</body></html>`;
}
function encPrint(type) {
  closePicker();
  const html = encPrintHtml(type);
  if (!html) return toast(`На ${fmtD(S.date)} ${type === 'in' ? 'прибытий' : 'отправлений'} нет`);
  let f = document.getElementById('prf');
  if (f) f.remove();
  f = document.createElement('iframe'); f.id = 'prf';
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const d = f.contentWindow.document;
  d.open(); d.write(html); d.close();
  setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); }, 200);
}
function prSetRows(v) { try { if (+v) localStorage.setItem('encPrRows:' + CAMP.id, String(+v)); else localStorage.removeItem('encPrRows:' + CAMP.id); } catch (e) {} }
function openPrint() {
  let pk = document.getElementById('pk');
  if (!pk) { pk = document.createElement('div'); pk.id = 'pk'; pk.className = 'pk'; pk.onclick = (e) => { if (e.target === pk) closePicker(); }; document.body.appendChild(pk); }
  const all = DB.enc.filter((e) => e.date === S.date && !e.del && !vgOf(e)), n = (t) => all.filter((e) => e.type === t).length, nb = prBlank(), bp = prBlankPage(), more = bp ? ' + лист' : nb ? ' + ' + nb : '';   // переведённые в другой ВГ не печатаются
  pk.innerHTML = `<div class="pkb" style="max-width:460px"><div class="row"><b class="big">Печать за ${fmtD(S.date)}</b><button class="b g ic ro-ok" style="margin-left:auto" title="Закрыть" onclick="closePicker()">${ico('x')}</button></div>
    <div class="mu" style="margin-bottom:12px">Листы для подписи: все, кроме EUSS, — на одном листе, EUSS — на отдельном, со своей нумерацией с 1. Номера — как в Enclosement.</div>
    <label class="fld" style="margin-bottom:12px"><span>Строк на листе</span><select id="pr-n" onchange="prSetRows(this.value)">${['', 15, 20, 25, 30, 35, 40, 50].map((v) => `<option value="${v}" ${String(prRows() || '') === String(v) ? 'selected' : ''}>${v || 'Авто — уместить на лист, если почти влезает'}</option>`).join('')}${prRows() && ![15, 20, 25, 30, 35, 40, 50].includes(prRows()) ? `<option selected>${prRows()}</option>` : ''}</select></label>
    <label class="fld" style="margin-bottom:12px"><span>Пустых строк в конце — для приехавших вне списка</span><select id="pr-b" onchange="prSetBlank(this.value)">${[0, 3, 5, 10, 15, 20, 30, 'page'].map((v) => `<option value="${v}" ${(bp ? 'page' : nb) === v ? 'selected' : ''}>${v === 'page' ? 'Целый лист (отдельно, со своей шапкой)' : v || 'Нет'}</option>`).join('')}</select></label>
    <div class="row" style="gap:8px"><button class="b p ro-ok" onclick="encPrint('in')" ${n('in') || nb || bp ? '' : 'disabled'}>${ico('bus', 'sm')}Прибытие (${n('in')}${more})</button>
    <button class="b p ro-ok" onclick="encPrint('out')" ${n('out') || nb || bp ? '' : 'disabled'}>${ico('out', 'sm')}Отправление (${n('out')}${more})</button></div></div>`;
  pk.style.display = 'block';
}
function reportPlain() {
  const rows = DB.enc.filter((e) => e.date === S.date && !e.del).sort((a, b) => a.type.localeCompare(b.type) || a.n - b.n)
    .map((e) => ({ 'Тип': e.type === 'in' ? 'Прибытие' : 'Отправление', '№': encNo(e), 'Время': e.time, 'Имя': e.name, 'Фамилия': e.sur, 'Таб. №': e.emp, 'Компания': e.comp, 'Блок': e.block, 'Комната': e.room, 'ВГ': vgOf(e) ? vgT(e.vg) + (e.vgRoom ? ' ' + e.vgRoom : '') : CAMP.title, 'Отмечен': e.done ? 'да' : 'нет' }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Enclosement');
  XLSX.writeFile(wb, 'enclosement_' + S.date + '.xlsx');
}

// ───────── ВЫБОР КОМНАТЫ ─────────
const P = { blk: '', mode: 'all' };
function freeBeds(k) {
  const used =
    DB.people.filter((p) => p.key === k).length +
    DB.enc.filter((e) => e.date === S.date && !e.del && e.type === 'in' && !e.done && key(e) === k).length +
    DB.book.filter((b) => b.key === k && b.from <= S.date && b.to >= S.date).length +
    uiBlk(DB.rooms[k]);                                        // заблокированные места — не свободны
  return Math.max(0, 2 - used);
}



// ───────── КОМПАНИИ ─────────
const companies = () => {
  if (DB.companies && DB.companies.length) return [...DB.companies].sort((a, b) => a.localeCompare(b, 'ru'));
  return [...new Set([...DB.people.map((p) => p.comp), ...DB.enc.map((e) => e.comp)].map((s) => String(s || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
};
function editCompanies() {
  load();
  let pk = document.getElementById('pk');
  if (!pk) { pk = document.createElement('div'); pk.id = 'pk'; pk.className = 'pk'; pk.onclick = (e) => { if (e.target === pk) closePicker(); }; document.body.appendChild(pk); }
  pk.innerHTML = `<div class="pkb"><div class="row"><b class="big">Компании (${companies().length})</b><button class="b g ic" style="margin-left:auto" title="Закрыть" onclick="closePicker()">${ico('x')}</button></div>
  <div class="mu">Одна компания на строке. Можно вставить весь список из Excel (столбцом).</div>
  <textarea id="cl" style="width:100%;height:340px;margin-top:8px;background:var(--cd);color:var(--tx);border:1px solid var(--bd);border-radius:2px;padding:8px">${esc(companies().join('\n'))}</textarea>
  <div class="row"><button class="b p" style="margin-left:auto" onclick="saveCompanies()">Сохранить</button></div></div>`;
  pk.style.display = 'block';
}
function saveCompanies() {
  const L = [...new Set($('#cl').value.split('\n').map((s) => s.trim()).filter(Boolean))];
  mut(() => { DB.companies = L; });
  closePicker(); toast('Сохранено: ' + L.length);
}

// ───────── ЗАКРЕПЛЁННЫЕ КОМНАТЫ, ВЫБОР КОМНАТЫ ДЛЯ ЧЕЛОВЕКА, ЗАСЕЛЕНИЕ ─────────
// ключ имени для сравнения независимо от алфавита: «Садыков» и «Sadykov», «Жексенбаев» и «Zheksenbayev» дают одно и то же.
// Кириллица (с казахскими буквами) переводится в латиницу, затем сглаживаются разные варианты написания (kh/h, zh/j, y/i, двойные буквы).
const TR = UI_TR;                                           // общая таблица (ui.js)
// перевод имени в латинский ключ — дорогой, поэтому запоминаем результат для каждой строки
const NRM = new Map();
const nrm = (s) => {
  s = String(s || '');
  let t = NRM.get(s);
  if (t === undefined) { t = nrm0(s); if (NRM.size > 50000) NRM.clear(); NRM.set(s, t); }
  return t;
};
const nrm0 = uiNrm0;                                        // общий «скелет» имени (ui.js)
const kd = (k) => k.replace('|', '-');
const outTxt = (p) => (p.out ? 'выезд ' + p.out.split('-').reverse().slice(0, 2).join('.') : 'дата выезда не указана');

// закреплённая комната: сначала по табельному № (если он уже запомнен), потом по имени и фамилии
// Нет в закреплениях ADR — комната из справочника «Закрепления» (если она есть в этом городке)
function assignedFor(e) {
  const A = DB.assign || [];
  let a = e.emp ? A.find((x) => sameEmp(x.emp, e.emp)) : null;
  if (!a) {
    a = A.find((x) => samePerson(e, x)) || null;
  }
  if (a) return { key: a.key, shift: a.shift, a };
  const S = (DB.staff || []).filter((x) => x.k && (!x.w || x.w === CAMP.id) && DB.rooms[x.k]);
  const s = (e.emp && S.find((x) => sameEmp(x.e, e.emp))) || S.find((x) => (!e.emp || !x.e) && samePerson(e, { name: x.n, sur: x.s }));
  return s ? { key: s.k, shift: '', a: null, staff: true } : null;
}
// ячейка «Блок-комната» в строке: выбор для каждого человека + подсказка о закреплённой
function roomCell(e) {
  if (e.type === 'out' && !e.done) {
    const p = residentFor(e);
    if (p) return `<b>${kd(p.key)}</b><div class="mu">сейчас живёт${p.third ? ' (3-й)' : ''}${p.out ? ' · ' + outTxt(p) : ''}</div>`;
    if (!vgOf(e)) return `${e.block ? esc(e.block + (e.room ? '-' + e.room : '')) + '<br>' : ''}<span class="mu" title="По таб. № и имени человек не найден среди проживающих — возможно, уже выселен. «Уехал» просто отметит отправление.">нет в проживании</span>`;
  }
  const k = e.room || e.block ? key(e) : '';
  const br = e.block === e.room ? e.block : e.block + (e.room ? '-' + e.room : '');
  if (e.done) return esc(br);
  const ar = e.type === 'in' ? assignedFor(e) : null;
  const hk = !k && e.type === 'in' ? uiBlkFor(DB, e) : '';
  if (hk) return `<a href="#" onclick="pickFor(${e.id});return false"><b>${kd(hk)}</b></a><div class="mu">${ico('lock', 'sm')} место держится для него</div>`;
  if (!k && ar) {                                               // комната не выбрана, но есть закрепление — сразу показываем её
    const n = DB.people.filter((p) => p.key === ar.key).length;
    return `<a href="#" onclick="pickFor(${e.id});return false"><b>${kd(ar.key)}</b></a><div class="mu">${ar.staff ? 'по справочнику' : 'закреплена'} · ${n >= 2 ? `<span style="color:var(--rd)">занята ${n}/2</span>` : `${n}/2`}</div>`;
  }
  let h = k ? `<a href="#" onclick="pickFor(${e.id});return false">${esc(br)}</a>` : `<button class="b s" onclick="pickFor(${e.id})">Выбрать</button>`;
  if (ar && ar.key !== k) h += `<div class="mu">закреплена ${kd(ar.key)} · ${DB.people.filter((p) => p.key === ar.key).length}/2</div>`;
  return h;
}
const pickFor = (id) => { P.for = id; openPicker(); };
function pkShow(h) {
  let pk = document.getElementById('pk');
  if (!pk) { pk = document.createElement('div'); pk.id = 'pk'; pk.className = 'pk'; pk.onclick = (e) => { if (e.target === pk) closePicker(); }; document.body.appendChild(pk); }
  pk.innerHTML = h; pk.style.display = 'block';
}
function closePicker() { P.for = null; const pk = document.getElementById('pk'); if (pk) pk.style.display = 'none'; }
// Esc закрывает верхнее окно: выбор комнаты / Travel (#pk) лежит поверх «Новой записи» (#am).
// Окно подтверждения (#uidlg) закрывается своим обработчиком — окна под ним не трогаем
// Ctrl+Z (⌘Z) — снять последнюю свою отметку «скопировано» этого сеанса (кроме ввода в полях — там своя отмена текста)
document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || (e.code !== 'KeyZ' && !/^[zя]$/i.test(e.key))) return;
  const t = e.target, tag = (t && t.tagName) || '';
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (t && t.isContentEditable)) return;
  if (!CP_UNDO.length) return;
  e.preventDefault();
  const nm0 = cpUnmark(CP_UNDO[CP_UNDO.length - 1]);
  toast('Отметка «скопировано» снята' + (nm0 ? ': ' + nm0 : ''));
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const vis = (id) => { const x = document.getElementById(id); return !!x && x.style.display === 'block'; };
  if (vis('uidlg')) return;
  if (vis('pk')) closePicker(); else if (vis('am')) closeAdd();
});

function openPicker() {
  load();
  const ev = P.for ? DB.enc.find((x) => x.id == P.for) : null, asg = ev ? assignedFor(ev) : null;
  const bl = [...new Set(Object.values(DB.rooms).map((r) => r.b))].sort((a, b) => a.localeCompare(b, 0, { numeric: true }));
  if (!bl.length) return toast('Нет комнат — сначала импортируйте Excel в «Проживании»');
  if (asg && P.last !== P.for) P.blk = asg.key.split('|')[0];
  P.last = P.for;
  if (!P.blk || !bl.includes(P.blk)) P.blk = bl[0];
  const cnt = {};
  Object.values(DB.rooms).forEach((r) => {
    const f = uiRoomSt(r) ? 0 : freeBeds(r.key), o = cnt[r.b] || (cnt[r.b] = { f2: 0, f1: 0 });   // уборка / ремонт — не свободна
    if (f === 2) o.f2++; else if (f === 1) o.f1++;
  });
  const L = Object.values(DB.rooms).filter((r) => r.b === P.blk && (!uiRoomSt(r) || (asg && r.key === asg.key))).map((r) => ({ r, f: freeBeds(r.key) }))
    .filter((x) => (asg && x.r.key === asg.key) || (P.mode === 'full' ? x.f === 2 : P.mode === 'half' ? x.f === 1 : x.f > 0))
    .sort((a, b) => a.r.n - b.r.n);
  const fls = [...new Set(L.map((x) => x.r.f))].sort();
  let h = `<div class="pkb"><div class="row"><b class="big">Выбор комнаты${ev ? ': ' + esc(full(ev)) : ''}</b><button class="b g ic" style="margin-left:auto" title="Закрыть" onclick="closePicker()">${ico('x')}</button></div>`;
  const hk = ev ? uiBlkFor(DB, ev) : '';
  if (hk) h += `<div class="row"><button class="b p" onclick="pick('${hk}')">${ico('lock', 'sm')}Держится место: ${kd(hk)}</button><span class="mu">заблокировано для этого сотрудника</span></div>`;
  if (asg) {
    const n = DB.people.filter((p) => p.key === asg.key).length;
    h += `<div class="row"><button class="b p" onclick="pick('${asg.key}')">Закреплённая: ${kd(asg.key)} · занято ${n}/2</button>${n >= 2 ? '<span class="mu">комната полная — можно заселить третьим</span>' : ''}</div>`;
  }
  h += `<div class="row" style="gap:3px">${bl.map((b) => `<button class="pill ${b === P.blk ? 'on' : ''}" onclick="P.blk='${b}';openPicker()">${b} <span class="mu">${cnt[b].f2}·${cnt[b].f1}</span></button>`).join('')}</div>
  <div class="row">${[['all', 'Все свободные'], ['full', 'Полностью свободные (2 места)'], ['half', 'Наполовину (1 место)']].map(([m, t]) => `<button class="pill ${P.mode === m ? 'on' : ''}" onclick="P.mode='${m}';openPicker()">${t}</button>`).join('')}</div>
  <div class="mu">Цифры у блока: пустых комнат · комнат с одной свободной койкой. Учтены проживающие, брони и ещё не заселённые на ${S.date}. Комнаты на уборке и ремонте не показаны.</div>`;
  h += (CAMP.floors === false ? [null] : fls).map((f) => `<h3>${f === null ? 'Комнаты' : f + ' этаж'}</h3><div class="pg">${L.filter((x) => f === null || x.r.f === f).map((x) => `<div class="pr ${x.f === 1 ? 'h' : ''} ${asg && x.r.key === asg.key ? 'asg' : ''}" onclick="pick('${x.r.key}')"><b>${x.r.n}</b> ${asg && x.r.key === asg.key ? ico('link', 'sm') : ''} <span class="c ${x.f === 2 ? 'g' : x.f === 1 ? 'y' : 'r'}">${x.f === 2 ? '2 места' : x.f === 1 ? '1 место' : 'занята'}</span>${uiRoomStTag(x.r)}<div class="mu">${esc(x.r.dept)}</div></div>`).join('')}</div>`).join('') || '<div class="mu" style="padding:20px">Нет подходящих комнат в этом блоке</div>';
  pkShow(h + '</div>');
}
function pick(k) {
  const [b, r] = k.split('|'), id = P.for;
  closePicker();
  if (id) return mut(() => { const e = DB.enc.find((x) => x.id == id); if (e) { e.block = b; e.room = r; } });
  $('#fb').value = b; $('#fr').value = r; toast('Выбрана комната ' + b + '-' + r);
}

// «Приехал»
function arrive(id) {
  load();
  if (vgOf(DB.enc.find((x) => x.id == id) || {})) return toast('Эта запись в другом ВГ — отмечается там');
  const e = DB.enc.find((x) => x.id == id), ar = assignedFor(e), k = e.room || e.block ? key(e) : '';
  const hk = !k ? uiBlkFor(DB, e) : '';                                                // для него держат место — туда
  if (hk) return doArrive(id, hk, false);
  if (!k) return ar ? askRoom(id, ar) : (toast('Выберите комнату'), pickFor(id));      // комнаты нет — спрашиваем / открываем выбор
  if (ar && k === ar.key && DB.people.filter((p) => p.key === k).length >= 2) return askRoom(id, ar); // закреплённая полная
  doArrive(id, k, false);
}
function askRoom(id, ar) {
  const e = DB.enc.find((x) => x.id == id), k = ar.key, res = DB.people.filter((p) => p.key === k);
  pkShow(`<div class="pkb" style="max-width:480px"><div class="row"><b class="big">Заселение: ${esc(full(e))}</b><button class="b g ic" style="margin-left:auto" title="Закрыть" onclick="closePicker()">${ico('x')}</button></div>
  <div>Закреплена комната <b>${kd(k)}</b>${ar.shift ? ' (вахта ' + ar.shift + ')' : ''}.</div>
  ${res.length ? `<div class="card">Сейчас в комнате (${res.length}/2):${res.map((p) => `<div>${esc(full(p))} <span class="mu">· ${outTxt(p)}</span></div>`).join('')}</div>` : '<div class="mu">Комната пустая</div>'}
  <div class="row">${res.length < 2
    ? `<button class="b p" onclick="qGo(${id},'${k}',false)">В закреплённую ${kd(k)}</button>`
    : `<button class="b p" onclick="qGo(${id},'${k}',true)">Занято — заселить третьим</button>`}
  <button class="b" onclick="qOther(${id})">В другую комнату</button></div>
  ${res.length >= 2 ? '<div class="mu">Третьим можно: сменщик из этой комнаты скоро выезжает.</div>' : ''}</div>`);
}
const qGo = (id, k, third) => { closePicker(); doArrive(id, k, third); };
const qOther = (id) => { closePicker(); pickFor(id); };
// перед заселением — окно с выбором рейтинга (необязательно)
// запомненные смена и ротация человека: по табельному / имени, иначе — тем же сравнением имён, что и для закреплений
function encProf(e) {
  const P = DB.prof || {};
  return profGet(DB, e) || Object.values(P).find((x) => samePerson(e, x)) || null;
}
// заселён тот, для кого в комнате держали место — блокировка снимается
const encBlkUsed = (k, p) => { if (uiBlkUse(DB, k, p)) log('Блокировка снята', `${kd(k)}: заселён ${full(p)}, для кого держали место`); };
const encBlkNo = (k) => `В ${kd(k)} нельзя заселить: ${uiBlkText(DB.rooms[k]).toLowerCase()}. Снимите блокировку в «Проживании» или выберите другую комнату`;
function doArrive(id, k, third) {
  load();
  const e = DB.enc.find((x) => x.id == id);
  if (!e) return;
  if (!DB.rooms[k]) return doArriveNow(id, k, third);       // комнаты нет в проживании — просто отмечаем
  const lv = uiLives(DB, e);                                 // уже проживает — второй раз не заселяем
  if (lv) return encMoveAsk(id, lv, k);
  if (uiBlkFull(DB, k, e)) return toast(encBlkNo(k));
  // брони этой комнаты на даты проживания (кроме брони самого приехавшего)
  const f = e.date || S.date, t = e.out || f;
  const L = uiBooks(DB, k, f, t, (b) => same(b, e));
  const live = DB.people.filter((p) => p.key === k && (!p.out || p.out >= f)).length;
  const bad = !third && live + L.length >= 2, ns = uiRoomSt(DB.rooms[k]);
  const pr = encProf(e), rot0 = e.rot || pr?.rot || '';               // прошлая ротация человека — уже выбрана
  const ep = { ...e, wk: e.wk || pr?.wk || assignedFor(e)?.a?.wk || '', rot: rot0 };   // смена: прошлая или из закрепления в ADR
  pkShow(`<div class="pkb" style="max-width:620px"><div class="mh"><div><h2>Заселение: ${esc(full(e))}</h2><div class="mu">${e.emp ? 'таб. № ' + esc(e.emp) + ' · ' : ''}комната ${kd(k)}${third ? ' (третьим)' : ''}</div></div>
    <button class="b g ic x" onclick="closePicker()">${ico('x')}</button></div>
    ${uiBookBox(DB, L, bad, bad ? 'Места на эти даты забронированы' : '')}
    ${bad ? '<div class="mu" style="margin:-6px 0 12px">Если заселить, человек займёт забронированное место — предупредите того, кто бронировал.</div>' : ''}
    ${ns ? `<p class="c r" style="white-space:normal;margin:0 0 12px">Комната отмечена: ${esc(uiRoomStText(DB.rooms[k]))}</p>` : ''}
    ${stayField('ar-st', ep, DB, { id: 'ar-out', from: f })}
    <div class="grid2" style="margin-top:12px"><label class="fld"><span>Дата выезда${rot0 ? ` <span class="mu">· по ротации ${esc(rot0)}</span>` : ''}</span><input type="date" id="ar-out" value="${e.out || (rot0 ? uiAddDays(f, uiRotDays(rot0)) : '')}"></label></div>
    ${rtField('ar-rt', rtGet(DB, e))}
    <label class="fld" style="margin-top:12px"><span>Комментарий</span><input id="ar-cmt" placeholder="Например: не взял ключи" maxlength="200"></label>
    <div class="mf"><button class="b" onclick="closePicker()">Отмена</button><button class="b ${bad || ns ? 'd' : 'p'}" onclick="arriveGo(${id},'${k}',${!!third})">${ico('check', 'sm')}${bad || ns ? 'Всё равно заселить' : 'Заселить'}</button></div></div>`);
}
// приехавший уже живёт в другой комнате: переселяем ту же запись (или ничего не делаем)
async function encMoveAsk(id, lv, k) {
  closePicker();
  if (lv.key === k) return toast(full(lv) + ' уже живёт в комнате ' + kd(k));
  const n = DB.people.filter((p) => p.key === k).length;
  if (uiBlkFull(DB, k, lv)) return toast(encBlkNo(k));
  const ok = await uiDialog({ title: 'Уже проживает', danger: n >= 2, ok: n >= 2 ? 'Переселить третьим' : 'Переселить', cancel: 'Отмена',
    body: `<p><b>${esc(full(lv))}</b>${lv.emp ? ' · таб. № ' + esc(lv.emp) : ''} уже живёт в комнате <b>${kd(lv.key)}</b>${lv.out ? ', выезд ' + lv.out.split('-').reverse().join('.') : ''}.</p><p>Второй раз заселить нельзя. Переселить в комнату <b>${kd(k)}</b>?</p>${lv.emp ? '' : '<p class="mu">Если это другой человек с тем же ФИО — укажите таб. № в записи Enclosement.</p>'}` });
  if (!ok) return;
  if (n >= 3) return toast('В комнате ' + kd(k) + ' уже трое');
  if (uiBlkFull(DB, k, lv)) return toast(encBlkNo(k));
  mut(() => {
    const e = DB.enc.find((x) => x.id == id), p = DB.people.find((x) => x.id === lv.id), r = DB.rooms[k];
    if (!e || !p || !r) return;
    const from = p.key;
    uiRoomLeft(DB, p, from, 'mv', k);
    p.key = k; p.mvFrom = from; p.mvAt = new Date().toISOString();
    encBlkUsed(k, p);
    if (n >= 2) p.third = true; else delete p.third;
    uiThirdFix(DB, from);
    e.pid = p.id; e.block = r.b; e.room = String(r.n); e.done = true;
    log('Переселение (Enclosement)', `${full(p)}: ${kd(from)} → ${kd(k)}${p.third ? ' (третьим)' : ''}`);
    toast('Переселён в ' + kd(k));
  });
}
function arriveGo(id, k, third) {
  const v = rtRead('ar-rt'), st = stayRead('ar-st'), out = ($('#ar-out') || {}).value || '', cmt = (($('#ar-cmt') || {}).value || '').trim();
  closePicker();
  doArriveNow(id, k, third, v, st, out, cmt);
}
function doArriveNow(id, k, third, v, st, out, cmt) {
  let np = null;
  mut(() => {
    const e = DB.enc.find((x) => x.id == id), r = DB.rooms[k];
    if (!r) { e.done = true; return toast('Отмечен (комнаты нет в проживании: ' + (e.block || '—') + ')'); }
    if (uiLives(DB, e)) return toast(full(e) + ' уже проживает — второй раз не заселяем');
    const n = DB.people.filter((p) => p.key === k).length, ar = assignedFor(e);
    if (uiBlkFull(DB, k, e)) return toast(encBlkNo(k));
    if (n >= 2 && !third) return toast('Комната ' + kd(k) + ' занята — выберите другую');
    if (n >= 2 && !(ar && ar.key === k)) return toast('Третьим можно заселять только в закреплённую комнату');
    const p = { id: newId(), key: k, name: e.name, sur: e.sur, emp: e.emp, comp: e.comp, dept: r.dept || '', shift: ar ? ar.shift : '', in: e.date, out: out || e.out || '', third: n >= 2 };
    staySet(DB, p, st);
    if (cmt) p.cmt = cmt;                                  // комментарий при заселении («не взял ключи») — как в «Проживании»
    p.at = new Date().toISOString();
    if (out) e.out = out;
    DB.people.push(p); np = p; encBlkUsed(k, p); e.pid = p.id; e.block = r.b; e.room = String(r.n); e.done = true;
    if (ar && ar.a && e.emp && !ar.a.emp) ar.a.emp = e.emp;                         // запоминаем табельный № в закреплении
    DB.book = DB.book.filter((b) => !(b.key === k && same(b, e)));
    if (rtSet(DB, p, v)) log('Рейтинг', `${full(p)}: ${v.s}/5 (при заселении)`);
    log('Заселение (Enclosement)', `${full(e)} → ${k}${p.third ? ' (третьим)' : ''}${p.rot ? ', ротация ' + p.rot : ''}${p.cmt ? ', комментарий: ' + p.cmt : ''}`);
    toast('Заселён в ' + kd(k) + (p.third ? ' третьим' : ''));
  });
  if (np) uiXMove(np);
}

// ───────── РЕДАКТИРОВАНИЕ ENCLOSEMENT ─────────
function editEnc(id) {
  const e = DB.enc.find((x) => x.id == id);
  if (!e) return;

  let h = `<div class="row"><b class="big">Редактировать запись (№${encNo(e) || '—'})</b><button class="b g ic" style="margin-left:auto" title="Закрыть" onclick="closePicker()">${ico('x')}</button></div>
  <div class="row"><input id="ee_name" placeholder="Имя" value="${esc(e.name)}"><input id="ee_sur" placeholder="Фамилия" value="${esc(e.sur)}"></div>
  <div class="row"><input id="ee_emp" placeholder="Таб. №" value="${esc(e.emp)}"><input id="ee_comp" placeholder="Компания" value="${esc(e.comp)}"></div>
  <div class="row"><input id="ee_time" placeholder="Время" value="${esc(e.time)}"><input id="ee_blk" placeholder="Блок" value="${esc(e.block)}"><input id="ee_rm" placeholder="Комната" value="${esc(e.room)}"></div>
  <div class="row" style="margin-top:15px"><button class="b p" style="width:100%" onclick="saveEnc(${e.id})">Сохранить</button></div>`;
  
  pkShow(`<div class="pkb" style="max-width:500px">${h}</div>`);
}

function saveEnc(id) {
  const e = DB.enc.find((x) => x.id == id);
  if (!e) return;

  const name = document.getElementById('ee_name').value.trim();
  const sur = document.getElementById('ee_sur').value.trim();
  const emp = document.getElementById('ee_emp').value.trim();
  const comp = document.getElementById('ee_comp').value.trim();
  const time = document.getElementById('ee_time').value.trim();
  const blk = document.getElementById('ee_blk').value.trim();
  const rm = document.getElementById('ee_rm').value.trim();

  mut(() => {
    const e = DB.enc.find((x) => x.id == id); // после load() объекты новые — берём свежий
    if (!e) return;
    e.name = name;
    e.sur = sur;
    e.emp = emp;
    e.comp = comp;
    if (e.time !== time) e.tmE = 1;                 // время исправлено вручную — файл его не перезапишет
    e.time = time;
    e.block = blk;
    e.room = rm;
    const pp = e.pid && DB.people.find((x) => x.id === e.pid); // уже заселён — обновляем и в проживании
    if (pp) { pp.name = name; pp.sur = sur; pp.emp = emp; pp.comp = comp; }
    log('Редактирование Enclosement', `№${e.n} ${e.name} ${e.sur}`);
  });

  closePicker();
  toast('Запись обновлена');
}

// обновление экрана, когда из облака пришли чужие изменения (sync.js)
// рабочий день сменили («Закрыть отчёт» на другом компьютере) — кто смотрел текущий день, переходит на новый
// (данные в памяти синхронизация уже обновила — с диска не перечитываем: запись на диск идёт чуть позже)
window.onSbData = () => { ES_C = null; DB.enc = DB.enc || []; DB.book = DB.book || []; encDayCheck(); render(); };
render();
// вкладка EUSS (euss.js): если страница городка подключает скрипты сама и euss.js в списке нет — догружаем рядом с enclosement.js
(function () {
  const src = document.currentScript && document.currentScript.src;
  if (!src) return;
  document.addEventListener('DOMContentLoaded', () => {
    if (typeof openEuss === 'function' || document.querySelector('script[src*="euss.js"]')) return;
    const s = document.createElement('script'); s.src = src.replace(/enclosement\.js/, 'euss.js'); s.onload = () => render(); document.head.appendChild(s);
  });
})();
