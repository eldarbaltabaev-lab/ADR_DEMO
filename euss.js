// euss.js — перевахтовка Eurasia Service Solutions (EUSS): отдельная вкладка Enclosement и импорт файла компании.
// Файл: блоки «12.12.2026 - Отправление / ПРИБЫТИЕ», строка «Отправление : Перманент 19:50 Туран 20:00» (время автобуса),
// таблица «№ | ФИО | Контакты | Номер поезда | Направление | Время | Должность | Вахтовый городок».
// ФИО в файле — по-русски; ищем человека в ADR (жильцы и закрепления всех городков), затем в справочнике и берём
// написание, таб. № как в ADR. Городок — как в Travel: где живёт / закреплён, туда и уходит; не нашли — по колонке файла.
const EU_COMP = 'Eurasia Service Solutions';
const EU_RE = /eurasia\s*service|(^|[^a-z])euss([^a-z]|$)/i;
const isEuss = (e) => EU_RE.test(String(e.comp || ''));
// «Туран» / «Перманент» / «Кереге» (и латиницей) → id городка
function euCamp(s) {
  s = String(s || '').toLowerCase();
  return /туран|turan/.test(s) ? 'turan' : /перманент|permanent/.test(s) ? 'permanent' : /кереге|kerege/.test(s) ? 'kerege' : '';
}
// время автобуса по городкам из строки «Отправление : Кереге 01:40 Перманент 01:50 Туран 02:00»
function euBus(s) {
  const o = {};
  for (const m of String(s || '').matchAll(/(туран|перманент|кереге|turan|permanent|kerege)\s*[:\-–]?\s*(\d{1,2}[:.]\d{2})/gi)) o[euCamp(m[1])] = m[2].replace('.', ':').padStart(5, '0');
  return o;
}
function euParse(wb) {
  const out = [];
  for (const sn of wb.SheetNames) {
    const raw = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '' });
    let cur = null, col = null;
    raw.forEach((r) => {
      const a = String(r[0] ?? '').trim();
      const h = a.match(/(\d{1,2})[./](\d{1,2})[./](\d{4})\s*[-–—]?\s*(отправлени|прибыти|departure|arrival)/i);
      if (h) { cur = { date: `${h[3]}-${h[2].padStart(2, '0')}-${h[1].padStart(2, '0')}`, type: /отправл|depart/i.test(h[4]) ? 'out' : 'in', bus: {} }; col = null; return; }
      if (!cur) return;
      if (/^отправление\s*:/i.test(a)) { cur.bus = { ...cur.bus, ...euBus(a) }; return; }
      const H = r.map((x) => String(x ?? '').trim().toLowerCase());
      if (H.some((x) => x === 'фио')) {                                   // шапка таблицы: колонки по названиям
        const f = (re) => H.findIndex((x) => re.test(x));
        col = { fio: f(/^фио$/), train: f(/поезд/), route: f(/направлен/), time: f(/^время/), pos: f(/должност/), vg: f(/городок/) };
        return;
      }
      if (!col || col.fio < 0) return;
      const fio = String(r[col.fio] ?? '').replace(/\s+/g, ' ').trim();
      if (!fio || /^\d+$/.test(fio)) return;
      const c = (i) => (i >= 0 ? String(r[i] ?? '').trim() : '');
      out.push({
        type: cur.type, date: cur.date, time: col.time >= 0 ? trTime(r[col.time]) : '', ru: fio,
        train: c(col.train), route: c(col.route), pos: c(col.pos), fvg: euCamp(c(col.vg)),
        ...(cur.type === 'out' && Object.keys(cur.bus).length ? { bus: { ...cur.bus } } : {}),
      });
    });
  }
  return out;
}
// поиск по ФИО (фамилия + имя, отчество не важно) среди ADR всех городков и справочника → написание как в ADR.
// Однофамильцы с тем же именем: сначала сотрудник EUSS, потом тот, кто в городке из файла; иначе — не угадываем.
function euFix(recs, otherDB) {
  const pool = [], ix = new Map();
  const add = (x, src, camp) => {
    if (!x || !(x.name || x.sur)) return;
    const c = { name: x.name || '', sur: x.sur || '', emp: x.emp || '', comp: x.comp || '', src, camp, W: new Set(words(x.name, x.sur)), F: words(x.f || '').slice(0, 2) };
    pool.push(c);
    new Set([...c.W, ...c.F]).forEach((w) => { if (!ix.has(w)) ix.set(w, []); ix.get(w).push(c); });
  };
  DB.people.forEach((p) => add(p, 'adr', CAMP.id));
  (DB.assign || []).forEach((a) => add(a, 'adr', CAMP.id));
  (otherDB || []).forEach((o) => o.db && [...o.db.people, ...o.db.assign].forEach((x) => add(x, 'adr', o.c.id)));
  (DB.left || []).forEach((p) => add(p, 'adr', CAMP.id));
  (DB.staff || []).forEach((s) => add({ name: s.n, sur: s.s, emp: s.e, comp: s.c, f: s.f }, 'staff', s.w || CAMP.id));
  const pk = (c) => [...c.W].sort().join(' ');                            // один человек = одно написание ФИО
  let hit = 0;
  const miss = [], amb = [];
  recs.forEach((r) => {
    const w = words(r.ru), [a, b] = w;
    let L = a && b ? (ix.get(a) || []).filter((c) => (c.W.has(a) && c.W.has(b)) || (c.F[0] === a && c.F[1] === b)) : [];
    const ad = L.filter((c) => c.src === 'adr');
    if (ad.length) L = ad;                                                // написание — как в ADR
    // один человек: одно написание ФИО и не больше одного таб. № (тёзки с разными таб. № — разные люди)
    const one = (M) => new Set(M.map(pk)).size === 1 && new Set(M.filter((c) => c.emp).map((c) => ne(c.emp))).size <= 1;
    if (L.length && !one(L)) { const e = L.filter(isEuss); if (e.length) L = e; }
    if (L.length && !one(L) && r.fvg) { const v = L.filter((c) => c.camp === r.fvg); if (v.length) L = v; }
    const sp = parseFio(r.ru);                                             // не нашли — латиница из файла
    if (!L.length || !one(L)) {
      (L.length ? amb : miss).push(r.ru);
      Object.assign(r, { name: sp.name, sur: sp.sur, emp: '', comp: EU_COMP, nf: 1 });
      return;
    }
    const k = pk(L[0]), all = pool.filter((c) => pk(c) === k);
    const best = L.find((c) => c.src === 'adr') || L[0];
    const E = [...new Set(all.filter((c) => c.emp).map((c) => ne(c.emp)))];
    const emp = best.emp || (L.find((c) => c.emp) || {}).emp || (E.length === 1 ? all.find((c) => c.emp).emp : '');
    const comp = [best, ...all].map((c) => c.comp).find((x) => EU_RE.test(x)) || EU_COMP;
    Object.assign(r, { name: best.name, sur: best.sur, emp, comp });
    delete r.nf;
    hit++;
  });
  const lst = (L) => L.slice(0, 30).map(esc).join(', ') + (L.length > 30 ? '…' : '');
  return `<div class="bkw"><div class="bkw-h">${ico('users', 'sm')}EUSS: ФИО как в ADR</div><div class="bkw-i">Найдено в ADR / справочнике: <b>${hit}</b> из ${recs.length}`
    + (miss.length ? `<br>Нет в ADR и справочнике (${miss.length}) — написание из файла латиницей, городок по колонке файла: ${lst(miss)}` : '')
    + (amb.length ? `<br>Несколько человек с таким ФИО (${amb.length}) — проверьте вручную: ${lst(amb)}` : '') + '</div></div>';
}
function openEuss() {
  S.tf = S.tt = S.date;
  pkShow(`<div class="pkb" style="max-width:520px"><div class="mh"><div><h2>Перевахтовка EUSS</h2><div class="mu">Файл компании: отправления и прибытия по автобусам</div></div>
    <button class="b g ic x" onclick="closePicker()">${ico('x')}</button></div>
    <div class="hint-q" style="margin:0 0 12px">${uiTip('Как в Travel-календаре: записи ложатся на даты, указанные здесь (файл «12.12–13.12» на один день — выберите с 12.12 по 12.12). ФИО ищутся в ADR и справочнике и записываются как в ADR; кто живёт или закреплён в другом городке — уходит туда, не найденные — в городок из колонки файла.', 'Как это работает')}</div>
    <div class="grid2"><label class="fld"><span>С</span><input type="date" value="${S.tf}" onchange="S.tf=this.value"></label><label class="fld"><span>По</span><input type="date" value="${S.tt}" onchange="S.tt=this.value"></label></div>
    <div class="mf"><button class="b" onclick="closePicker()">Отмена</button>
      <label class="b p">${ico('up', 'sm')}Выбрать файл .xlsx<input type="file" class="hid" accept=".xlsx" onchange="closePicker();importEuss(this.files[0]);this.value=''"></label></div></div>`);
}
function importEuss(file) {
  const from = S.tf, to = S.tt;
  if (!file) return;
  if (!from || !to || to < from) return toast('Проверьте период «с / по»');
  toast('Читаю файл…');
  const rd = new FileReader();
  rd.onload = (ev) => setTimeout(() => {
    try {
      const rows = euParse(XLSX.read(ev.target.result, { type: 'array' }));
      if (!rows.length) return toast('В файле нет отправлений и прибытий EUSS (нужны блоки «дата - Отправление / ПРИБЫТИЕ» и колонка «ФИО»)');
      const map = {};
      rows.forEach((r) => { const d = r.date < from ? from : r.date > to ? to : r.date; if (d !== r.date) { r.fd = r.date; (map[r.fd] = map[r.fd] || { to: d, n: 0 }).n++; } r.date = d; });
      const go = () => importRecs(rows, file.name + ' (EUSS)', { pre: euFix }).catch((err) => { console.error(err); alert('Ошибка импорта: ' + err.message); });
      const moved = Object.entries(map).sort();
      if (!moved.length) return go();
      uiDialog({
        title: 'Загрузить на ' + (from === to ? uiFdy(from) : uiFdy(from) + ' – ' + uiFdy(to)) + '?', ok: 'Загрузить',
        body: `<p>В файле есть записи на другие даты — они будут загружены так:</p>
          <div class="bkw"><div class="bkw-i">${moved.map(([d, x]) => `${uiFdy(d)} в файле — <b>${x.n}</b> зап. → на <b>${uiFdy(x.to)}</b>`).join('<br>')}</div></div>
          <p class="mu">Всего записей: ${rows.length}. Если нужен другой день — нажмите «Отмена» и поменяйте даты.</p>`,
      }).then((ok) => ok && go());
    } catch (err) { alert('Ошибка импорта: ' + err.message); console.error(err); }
  }, 30);
  rd.readAsArrayBuffer(file);
}
