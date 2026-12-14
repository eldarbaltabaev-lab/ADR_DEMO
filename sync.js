// sync.js — общая база Supabase: вход, отправка изменений, приём чужих в реальном времени.
// Подключается ПОСЛЕ script.js (в index.html) и ПОСЛЕ travel.js (в enclosement.html).
// Локальный кэш (localStorage 'turan3') остаётся: без интернета сайт работает, данные уйдут при появлении связи.
//
// Вкладки одного браузера. «Проживание» и Enclosement работают рядом, у каждой вкладки своя копия базы в памяти.
// Вкладки передают друг другу только изменённые записи (BroadcastChannel), а в облако каждая отправляет только
// то, что изменили в ней самой. Всю базу из localStorage вкладки друг у друга не перечитывают: раньше вкладка
// со старой копией затирала свежие записи и отправляла в облако старые версии — чужие правки откатывались.
// логотип — рядом с sync.js: сайты Перманента и Кереге загружают код с сайта Турана
const SB_ASSETS = ((document.currentScript && document.currentScript.src) || '').replace(/[^/?#]*([?#].*)?$/, '');
(function () {
  // демо (demo/): свой проект Supabase из demo/config.js; не настроен — демо работает без облака
  const CFG = CAMP.demo ? window.SB_CFG || {} : {};
  if (CAMP.demo && !(CFG.url && CFG.key)) return;
  const SB_URL = CFG.url, SB_KEY = CFG.key;                    // только демо-проект: рабочей базы в этом репозитории нет
  const LS = CAMP.ls, LS_SYNC = LS + '_sync', LS_DIRTY = LS + '_dirty', LS_TS = LS + '_ts', LS_BASE = LS + '_base';
  // таблица в базе: у каждого городка свои (permanent_rooms …); рейтинг (rates) и сообщения (msgs) — общие на все городки
  const SHARED = new Set(['rates', 'msgs']);
  const T = (t) => (SHARED.has(t) ? t : CAMP.prefix + t);
  const TABLES = ['rooms', 'people', 'assign', 'book', 'enc', 'kv', 'comments', 'msgs', 'rates', 'hist'];
  const KV = ['depts', 'deptRules', 'companies', 'hist', 'histCut', 'rating', 'roles', 'prof', 'staff', 'repDay', 'actHide'];
  // comments и msgs — новые таблицы (supabase/roles_comments_messages.sql). Пока их нет в базе — сайт работает без них.
  // Их могут менять все, включая аккаунт «только просмотр».
  // hist — история изменений, каждое событие отдельной строкой (supabase/history_rows.sql). Пока таблицы нет — история
  // лежит в kv одной записью, как раньше. В неё пишут все (комментарии «только просмотра» тоже попадают в историю).
  const SOCIAL = new Set(['comments', 'msgs', 'hist']);
  // записи только добавляются: удалённое на компьютере (старше последних HIST_KEEP) в облаке остаётся
  const NODEL = new Set(['kv', 'hist']);
  // rates — рейтинг, каждая оценка отдельной строкой (supabase/rating_rows.sql). Пока таблицы нет — рейтинг лежит в kv, как раньше.
  const OPTIONAL = new Set(['comments', 'msgs', 'rates', 'hist']);
  const isAct = (id) => String(id).startsWith('~act');   // список активных сотрудников — не через синхронизацию (см. sbAct)
  const kvKeys = () => KV.filter((k) => !(k === 'rating' && avail.rates) && !(k === 'hist' && avail.hist));
  // таблицы-объекты: строка = ключ объекта в DB
  const OBJ = { rooms: 'rooms', rates: 'rating' };
  const avail = {}; TABLES.forEach((t) => (avail[t] = true));
  let email = '';

  // ───────── роль: «editor» — всё, «viewer» — только просмотр, комментарии и сообщения ─────────
  // Список в DB.roles (kv 'roles'): { почта: { role, name } }. Пока список пуст — у всех полный доступ.
  // Как только он заполнен, аккаунты, которых в нём нет, получают только просмотр.
  // Администратор — почта в таблице admins (supabase/admin_role.sql). Её видят все, а меняют только в Supabase (SQL Editor):
  // с сайта её не изменить никому. Администратор — полный доступ во всех городках и вкладка «Администратор».
  // Владелец (supabase/owner.sql) — выше администратора: все права администратора и отдельный кабинет owner.html.
  // Таблицу owner читает только сам владелец — остальные не знают, кто он.
  let admins = {}, adminsOk = false, owner = false;
  async function loadAdmins() {
    try {
      const { data, error } = await sb.from('owner').select('id').eq('id', email);
      owner = !error && !!email && (data || []).some((r) => String(r.id).trim().toLowerCase() === email);
    } catch (e) { owner = false; }
    try {
      const { data, error } = await sb.from('admins').select('id,data');
      if (error) throw error;
      const A = {};
      (data || []).forEach((r) => { if (r && r.id) A[String(r.id).trim().toLowerCase()] = r.data || {}; });
      admins = A; adminsOk = true;
    } catch (e) { admins = {}; adminsOk = false; }   // таблицы ещё нет — администратора нет, всё как раньше
  }
  function computeRole() {
    const R = DB.roles || {}, me = R[email], adm = !!(email && (admins[email] || owner));
    const role = adm ? 'admin' : !Object.keys(R).length ? 'editor' : me ? me.role || 'editor' : 'viewer';
    window.sbEmail = email;
    window.sbRole = role;
    window.sbIsAdmin = adm;
    window.sbIsOwner = !!(email && owner);
    window.sbSocial = avail.comments && avail.msgs;
    document.body.classList.toggle('ro', role === 'viewer');
    document.body.classList.toggle('adm', adm);
  }
  window.sbAdmins = () => ({ ...admins });
  window.sbCanEdit = () => window.sbRole !== 'viewer';

  // уникальный номер записи (у разных компьютеров не совпадёт)
  let lastId = 0;
  window.newId = () => {
    let n = Date.now() * 1000 + Math.floor(Math.random() * 1000);
    if (n <= lastId) n = lastId + 1;                 // внутри одного компьютера номера никогда не повторяются
    return (lastId = n);
  };

  // SNAP  — какой эта вкладка знает базу в облаке (по каждой записи — JSON);
  // LOCAL — какой она видит свою базу после последней сверки: разница LOCAL ↔ SNAP — то, что ещё надо отправить;
  // PEER  — записи, изменённые в соседней вкладке и ещё не подтверждённые облаком: их отправляет та вкладка;
  // RECENT — недавно отправленные отсюда записи с версией «до»: чтобы слить встречные правки с другого компьютера;
  // INFLIGHT — отправляются прямо сейчас (для «базы» в localStorage — версия до отправки).
  let sb = null, SNAP = {}, LOCAL = {}, ready = false, pushing = false, again = false, pushTimer = null, pushFailed = false;
  const PEER = new Map(), RECENT = new Map(), INFLIGHT = new Map();
  // правки этой вкладки до первого удачного входа в облако (сайт открыт без связи): после входа — поверх данных облака и в облако
  const PRE = new Map();
  const K = (t, id) => t + '\u0001' + id;
  const MERGE_MS = 5000;                      // окно, в котором чужая версия считается встречной правкой, а не новой
  let subscribed = false, wasSubscribed = false, live = false, uiTimer = null, pendingUI = false, lastPushAt = '', lastPullAt = '';
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  // «база» — какой этот компьютер последний раз видел облако (по каждой записи — короткий отпечаток).
  // Нужна, чтобы при входе с неотправленными изменениями отличить «я изменил» от «другие удалили»:
  // без неё старая копия возвращала в облако удалённые записи — отсюда дубли после повторного импорта ADR.
  const hsh = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const saveBase = () => {
    const o = {};
    for (const t in SNAP) { const m = (o[t] = {}); SNAP[t].forEach((j, id) => (m[id] = hsh(j))); }
    // ещё не дошедшее до облака — в «базе» прежняя версия: при входе после сбоя оно отправится снова
    INFLIGHT.forEach((was, k) => { const i = k.indexOf('\u0001'), t = k.slice(0, i), id = k.slice(i + 1), m = o[t] || (o[t] = {}); if (was === undefined) delete m[id]; else m[id] = hsh(was); });
    lsSet(LS_BASE, JSON.stringify(o));
  };
  const persist = () => { clearTimeout(persistTimer); persistTimer = null; lsSet(LS, JSON.stringify(DB)); lsSet(LS_TS, JSON.stringify(TS)); if (ready) saveBase(); };
  // при потоке изменений из облака (кто-то загрузил ADR) сохраняем на диск один раз, а не на каждую строку
  let persistTimer = null;
  const persistSoon = () => { if (!persistTimer) persistTimer = setTimeout(persist, 400); };
  // закрытие вкладки: своё неотправленное передаём соседней вкладке — она отправит
  window.addEventListener('pagehide', () => {
    try {
      if (needFlush || flushTimer) flushLocal();
      const own = ownPending();
      if (own.length) post({ k: 'bye', ch: own });
    } catch (e) {}
    if (persistTimer) persist();
  });
  // время последнего изменения в облаке по каждой таблице: при следующем входе скачиваем только то, что новее
  let TS = {};
  try { TS = JSON.parse(lsGet(LS_TS) || '{}') || {}; } catch (e) { TS = {}; }
  const seen = (t, at) => { if (at && (!TS[t] || at > TS[t])) TS[t] = at; };
  // JSON с отсортированными ключами: Postgres хранит jsonb в своём порядке, сравнивать надо независимо от порядка
  const stab = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, kk) => ((o[kk] = x[kk]), o), {}) : x));

  // ───────── индикатор ─────────
  function badge(state, msg) {
    let b = document.getElementById('sb-badge');
    if (!b) {
      b = document.createElement('div'); b.id = 'sb-badge';
      b.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:60;font-size:11px;background:var(--sf,#161b22);border:1px solid var(--bd,#2a3040);border-radius:2px;padding:4px 10px;color:var(--mu,#7d8590)';
      document.body.appendChild(b);
    }
    const t = { ok: '☁ синхронизировано', pending: '☁ отправка…', load: '☁ загрузка…', off: '☁ ' + (msg || 'не подключено'), err: '⚠ нет связи — данные сохранены на этом компьютере' }[state];
    b.style.color = state === 'err' ? 'var(--rd,#f75f5f)' : state === 'ok' ? 'var(--gr,#3ecf8e)' : 'var(--mu,#7d8590)';
    b.innerHTML = t + (window.sbIsOwner ? ` · <a href="${SB_ASSETS}owner.html" target="_blank" style="color:inherit">кабинет владельца</a>` : '') + ' · <a href="#" style="color:inherit" onclick="sbLogout();return false">выйти</a>';
    if (msg && state === 'err') console.warn('sync:', msg);
  }

  // ───────── строки базы ↔ DB ─────────
  function rowsOf(t) {
    const m = new Map();
    if (t === 'rooms') Object.values(DB.rooms || {}).forEach((r) => m.set(String(r.key), stab(r)));
    else if (t === 'rates') Object.entries(DB.rating || {}).forEach(([k, v]) => m.set(k, stab(v)));
    else if (t === 'hist') uiHistFix(DB).forEach((h) => m.set(String(h.id), stab(h)));
    // история без своей таблицы — одной записью, как раньше: последние 300 событий
    else if (t === 'kv') kvKeys().forEach((k) => { if (DB[k] !== undefined) m.set(k, k === 'staff' ? stabStaff() : k === 'hist' ? stab({ v: uiHistFix(DB).slice(0, 300) }) : stab({ v: DB[k] })); });
    else (DB[t] || []).forEach((x) => m.set(String(x.id), stab(x)));
    if (t === 'people') (DB.left || []).forEach((x) => m.set(String(x.id), stab(x)));   // выселенные (архив 10 дней) — та же таблица, с отметкой gone
    return m;
  }
  // справочник (5000+ записей) не пересчитываем при каждой отправке: он меняется только целиком (новый массив)
  let stStaff = null, stStaffS = '';
  function stabStaff() { if (stStaff !== DB.staff) { stStaff = DB.staff; stStaffS = stab({ v: DB.staff }); } return stStaffS; }
  function dbPut(t, id, data) {
    if (OBJ[t]) (DB[OBJ[t]] = DB[OBJ[t]] || {})[id] = data;
    else if (t === 'kv') {
      if (id === 'rating' && avail.rates) return;
      // прежняя история (одна запись kv) при наличии таблицы — переносится в неё по событию
      // история (своя таблица или одна запись kv): события объединяются, а не заменяют друг друга
      if (id === 'hist') { uiHistMerge(DB, (data && data.v) || []); return; }
      DB[id] = data.v;
    }
    else if (t === 'hist') {                                        // события не меняются: только вставка по времени
      const H = Array.isArray(DB.hist) ? DB.hist : (DB.hist = []);
      if (H.some((x) => String(x.id) === id)) return;
      let i = 0; while (i < H.length && (H[i].at || '') > (data.at || '')) i++;
      H.splice(i, 0, data);
      if (H.length > HIST_KEEP + 200) H.length = HIST_KEEP;
    }
    else {
      if (t === 'people') {                                         // жилец ↔ архив выселенных
        const [to, other] = data.gone ? ['left', 'people'] : ['people', 'left'];
        DB[other] = (DB[other] || []).filter((x) => String(x.id) !== id);
        const a = (DB[to] = DB[to] || []), i = a.findIndex((x) => String(x.id) === id);
        if (i >= 0) a[i] = data; else a.push(data);
        return;
      }
      const a = (DB[t] = DB[t] || []), i = a.findIndex((x) => String(x.id) === id);
      if (i >= 0) a[i] = data; else a.push(data);
    }
  }
  // отмена действия (ui.js → uiUndo): текущие записи таблицы и возврат записи к прежнему виду (null — удалить)
  window.sbRows = (t) => rowsOf(t);
  window.sbApply = (t, id, j) => {
    if (j != null) return dbPut(t, id, JSON.parse(j));
    if (t === 'kv') { delete DB[id]; return; }
    dbRemove(t, id);
    if (t === 'people') DB.left = (DB.left || []).filter((x) => String(x.id) !== id);
  };
  function dbRemove(t, id) {
    if (OBJ[t]) { if (DB[OBJ[t]]) delete DB[OBJ[t]][id]; }
    else if (t !== 'kv') DB[t] = (DB[t] || []).filter((x) => String(x.id) !== id);
    if (t === 'people') DB.left = (DB.left || []).filter((x) => String(x.id) !== id);
  }

  // ───────── свои изменения: сверка, соседние вкладки, отправка ─────────
  // Сайт меняет DB и вызывает save() → sbPush(). Сверка (flushLocal) находит изменённые записи (DB ↔ LOCAL),
  // сразу передаёт их соседним вкладкам, а отправка в облако идёт через 0,5 с пачкой.
  let needFlush = false, flushTimer = null;
  function flushLocal() {
    clearTimeout(flushTimer); flushTimer = null; needFlush = false;
    const ch = [];
    // «только просмотр»: данные лагеря не меняются (откатываются), сверяем только комментарии и сообщения
    // история — последней: правки без своей записи в истории описываются автоматически (uiHistAuto)
    const auto = [];
    (window.sbRole === 'viewer' ? TABLES.filter((t) => SOCIAL.has(t)) : TABLES).forEach((t) => {
      if (t === 'hist') {
        if (auto.length && !window.__histMark && window.uiHistAuto) { try { const e = uiHistAuto(auto); if (e) uiLog(e.a, e.d); } catch (x) { console.warn('история', x); } }
        window.__histMark = false;
        // «было → стало» этого действия — для кнопки «Отменить» в истории
        if (auto.length && window.uiUndoKeep) { try { uiUndoKeep(auto); } catch (x) { console.warn('отмена', x); } }
        window.__histNew = [];
      }
      const cur = rowsOf(t), prev = LOCAL[t] || new Map();
      cur.forEach((j, id) => { if (prev.get(id) !== j) { ch.push([t, id, j]); PEER.delete(K(t, id)); if (!SOCIAL.has(t) && !(t === 'kv' && id === 'hist')) auto.push([t, id, prev.get(id), j]); } });
      if (!NODEL.has(t)) prev.forEach((j, id) => { if (!cur.has(id)) { ch.push([t, id, null]); PEER.delete(K(t, id)); if (!SOCIAL.has(t)) auto.push([t, id, j, null]); } });
      LOCAL[t] = cur;
    });
    if (ch.length) {
      if (!ready) ch.forEach((c) => PRE.set(K(c[0], c[1]), c));
      post({ k: 'chg', ch });
      // сверку мог вызвать приход чужой правки (а не таймер sbPush) — своё всё равно должно уйти в облако
      if (pushing) again = true; else if (ready && !pushTimer) schedulePush();
    }
    return ch.length;
  }
  function schedulePush() {
    if (!ready) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(doPush, 500);
    badge('pending');
  }
  function sbPush() {
    lsSet(LS_DIRTY, '1');
    needFlush = true;
    clearTimeout(flushTimer);
    flushTimer = setTimeout(() => { flushLocal(); schedulePush(); }, 25);
  }
  async function pushTable(t) {
    if (!avail[t] || (window.sbRole === 'viewer' && !SOCIAL.has(t))) return;   // просмотр: данные лагеря не отправляем
    const cur = LOCAL[t] || new Map(), prev = SNAP[t] || (SNAP[t] = new Map()), up = [], del = [];
    // отправляем только своё: изменённое в соседней вкладке отправит она сама
    cur.forEach((j, id) => { if (prev.get(id) !== j && !PEER.has(K(t, id))) up.push([id, j]); });
    if (!NODEL.has(t)) prev.forEach((j, id) => { if (!cur.has(id) && !PEER.has(K(t, id))) del.push(id); });
    if (!up.length && !del.length) return;
    // отмечаем как отправленное заранее: эхо своей же отправки из облака — не чужая правка
    const now = Date.now();
    up.forEach(([id, j]) => { const k = K(t, id), was = prev.get(id); INFLIGHT.set(k, was); RECENT.set(k, { anc: was, at: now }); prev.set(id, j); });
    del.forEach((id) => { const k = K(t, id), was = prev.get(id); INFLIGHT.set(k, was); RECENT.set(k, { anc: was, at: now, del: true }); prev.delete(id); });
    try {
      for (let i = 0; i < up.length; i += 400) { const { error } = await sb.from(T(t)).upsert(up.slice(i, i + 400).map(([id, j]) => ({ id, data: JSON.parse(j) })), t === 'hist' ? { onConflict: 'id', ignoreDuplicates: true } : undefined); if (error) throw error; }
      for (let i = 0; i < del.length; i += 200) { const { error } = await sb.from(T(t)).delete().in('id', del.slice(i, i + 200)); if (error) throw error; }
      const at = Date.now();
      up.forEach(([id]) => { const r = RECENT.get(K(t, id)); if (r) r.at = at; });
      del.forEach((id) => { const r = RECENT.get(K(t, id)); if (r) r.at = at; });
    } catch (e) {
      // не ушло — возвращаем прежнюю отметку (если облако за это время не прислало новую версию)
      const S_ = SNAP[t] || new Map();
      up.forEach(([id, j]) => { const k = K(t, id), w = INFLIGHT.get(k); if (S_.get(id) === j) { if (w === undefined) S_.delete(id); else S_.set(id, w); } RECENT.delete(k); });
      del.forEach((id) => { const k = K(t, id), w = INFLIGHT.get(k); if (!S_.has(id) && w !== undefined) S_.set(id, w); RECENT.delete(k); });
      throw e;
    } finally {
      up.forEach(([id]) => INFLIGHT.delete(K(t, id)));
      del.forEach((id) => INFLIGHT.delete(K(t, id)));
    }
  }
  async function doPush() {
    clearTimeout(pushTimer); pushTimer = null;
    if (pushing) { again = true; return; }
    pushing = true;
    try {
      do { again = false; flushLocal(); for (const t of TABLES) await pushTable(t); } while (again || needFlush);
      pushFailed = false; lastPushAt = new Date().toISOString();
      // флаг «есть неотправленное» общий для вкладок: снимаем, только если и у соседних всё отправлено
      if (!PEER.size) lsSet(LS_DIRTY, '0');
      persistSoon(); badge('ok');
    } catch (e) { pushFailed = true; badge('err', e.message || String(e)); }
    finally { pushing = false; }
  }
  // своё, ещё не дошедшее до облака (для соседней вкладки — при её открытии и при закрытии этой)
  function ownPending() {
    const ch = [];
    if (!ready) return ch;
    TABLES.forEach((t) => {
      if (!avail[t]) return;
      const L_ = LOCAL[t] || new Map(), S_ = SNAP[t] || new Map();
      L_.forEach((j, id) => { if (S_.get(id) !== j && !PEER.has(K(t, id))) ch.push([t, id, j]); });
      if (!NODEL.has(t)) S_.forEach((_, id) => { if (!L_.has(id) && !PEER.has(K(t, id))) ch.push([t, id, null]); });
    });
    return ch;
  }
  // режим «только просмотр»: вернуть данные лагеря, как были (комментарии и сообщения — не трогаем)
  window.sbRevert = function () {
    let n = 0;
    TABLES.forEach((t) => {
      if (SOCIAL.has(t)) return;
      const L_ = LOCAL[t] || new Map(), cur = rowsOf(t);
      cur.forEach((j, id) => {
        const l = L_.get(id);
        if (l === j) return;
        n++;
        if (l !== undefined) dbPut(t, id, JSON.parse(l));
        else if (t === 'kv') delete DB[id];
        else dbRemove(t, id);
      });
      L_.forEach((l, id) => { if (!cur.has(id)) { dbPut(t, id, JSON.parse(l)); n++; } });
    });
    return n;
  };

  // ───────── соседние вкладки этого браузера ─────────
  const TAB = Math.random().toString(36).slice(2) + Date.now().toString(36);
  const LS_MSG = LS + '_msg';
  let bc = null, msgN = 0;
  try { bc = new BroadcastChannel(LS + '_tabs'); bc.onmessage = (e) => onPeer(e.data); } catch (e) { bc = null; }
  if (!bc) window.addEventListener('storage', (e) => { if (e.key === LS_MSG && e.newValue) { try { onPeer(JSON.parse(e.newValue)); } catch (x) {} } });
  function post(m) {
    m.from = TAB; m.n = ++msgN;
    try { if (bc) bc.postMessage(m); else lsSet(LS_MSG, JSON.stringify(m)); } catch (e) { console.warn('sync: вкладки', e); }
  }
  function onPeer(m) {
    if (!m || m.from === TAB) return;
    if (m.k === 'hello') { const ch = ownPending(); if (ch.length) post({ k: 'chg', ch }); return; }
    if ((m.k === 'chg' || m.k === 'bye') && Array.isArray(m.ch)) applyPeer(m.ch, m.k === 'bye');
  }
  // изменения из соседней вкладки: применяем к своей копии; в облако их отправляет та вкладка,
  // а если она закрылась, не успев (bye), — эта
  function applyPeer(list, take) {
    if (needFlush) flushLocal();             // своё несверенное — сначала зафиксировать
    let n = 0, roles = false;
    const now = Date.now();
    list.forEach(([t, id, j]) => {
      if (!TABLES.includes(t)) return;
      const L_ = LOCAL[t] || (LOCAL[t] = new Map()), k = K(t, id), cur = L_.get(id);
      if (j === null) { if (cur !== undefined) { if (t === 'kv') delete DB[id]; else dbRemove(t, id); L_.delete(id); n++; } }
      else if (cur !== j) { dbPut(t, id, JSON.parse(j)); L_.set(id, j); n++; if (t === 'kv' && id === 'roles') roles = true; }
      const S_ = SNAP[t], srv = S_ ? S_.get(id) : undefined;
      if (take || !avail[t] || (j === null ? srv === undefined : srv === j)) PEER.delete(k);
      else PEER.set(k, now);
    });
    if (roles) computeRole();
    if (n) { persistSoon(); notify(); }
    if (take) schedulePush();
  }
  window.sbLive = true;                      // script.js / enclosement.js: свежесть данных обеспечивает sync.js
  TABLES.forEach((t) => (LOCAL[t] = rowsOf(t)));
  post({ k: 'hello' });

  // ───────── приём чужих изменений ─────────
  // Слияние по полям: base — версия, от которой шли обе правки; mine — наша; theirs — пришедшая; sent — что облако
  // знало от нас. Поле, которое меняли только мы, остаётся нашим; только они — берётся их; меняли оба — побеждает
  // более поздняя правка (наша неотправленная — позже пришедшей, наша уже отправленная — раньше).
  const sv = (x) => (x === undefined ? '\u0000' : stab(x));
  function mergeRec(base, mine, theirs, sent) {
    const o = {}, keys = new Set([...Object.keys(base || {}), ...Object.keys(mine || {}), ...Object.keys(theirs || {})]);
    keys.forEach((f) => {
      const A = sv(base && base[f]), M = sv(mine[f]), Th = sv(theirs[f]), P = sv(sent && sent[f]);
      const v = Th === A ? mine[f] : M === A || M === Th || M === P ? theirs[f] : mine[f];
      if (v !== undefined) o[f] = v;
    });
    return o;
  }
  function onRemote(t, p) {
    const id = p.eventType === 'DELETE' ? p.old && p.old.id : p.new && p.new.id;
    if (id == null) return;
    if (t === 'kv' && isAct(id)) { if (id === '~act:m' && p.eventType !== 'DELETE' && window.actSync) actSync(); return; }
    lastPullAt = new Date().toISOString();
    if (needFlush) flushLocal();             // свои несверенные правки — сначала зафиксировать, иначе чужая запись их перекроет
    const S_ = SNAP[t] || (SNAP[t] = new Map()), L_ = LOCAL[t] || (LOCAL[t] = new Map()), k = K(t, id);
    if (p.new && p.new.updated_at) seen(t, p.new.updated_at);
    persistSoon();
    if (p.eventType === 'DELETE') {
      if (!S_.has(id) && !L_.has(id)) return;
      S_.delete(id); PEER.delete(k);         // удаление побеждает правки
      if (L_.has(id)) { L_.delete(id); dbRemove(t, id); }
    } else {
      const j = stab(p.new.data), old = S_.get(id);
      if (old === j) return;                 // эхо своей отправки или ничего нового
      S_.set(id, j);
      if (t === 'kv' && id === 'rating' && avail.rates) return;
      const loc = L_.get(id), r = RECENT.get(k), fresh = !!r && Date.now() - r.at < MERGE_MS, anc = fresh ? r.anc : old;
      let res = j;
      if (loc === undefined) { if (old !== undefined || (fresh && r.del)) res = undefined; }   // мы удалили — удаление уйдёт ещё раз
      else if (loc !== j && loc !== anc) res = anc === undefined ? (loc === old ? j : loc) : stab(mergeRec(JSON.parse(anc), JSON.parse(loc), p.new.data, old === undefined ? null : JSON.parse(old)));
      if (res === undefined) { if (!PEER.has(k)) schedulePush(); }
      else {
        if (res !== loc) { L_.set(id, res); dbPut(t, id, res === j ? p.new.data : JSON.parse(res)); }
        if (res === j) PEER.delete(k);
        else if (!PEER.has(k)) schedulePush();   // слили свою и чужую правки — отправить результат
      }
    }
    if (t === 'kv' && id === 'roles') computeRole();
    // история одной записью (таблицы истории нет): пришедшие события объединены со своими — отправить объединённое
    if (t === 'kv' && id === 'hist' && !avail.hist && ready && window.sbRole !== 'viewer') sbPush();
    notify();
  }
  // перерисовать экран, но не мешать, пока человек печатает в поле
  function notify() {
    clearTimeout(uiTimer);
    uiTimer = setTimeout(() => {
      const a = document.activeElement;
      if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'file') { pendingUI = true; return; }
      pendingUI = false;
      if (window.onSbData) window.onSbData();
    }, 300);
  }
  document.addEventListener('focusout', () => { if (pendingUI) setTimeout(notify, 500); });

  // ───────── загрузка из облака ─────────
  // постранично (не больше 1000 строк за запрос); since — только изменённые позже этого времени
  async function fetchRows(t, cols, since) {
    let all = [], from = 0;
    for (;;) {
      let q = sb.from(T(t)).select(cols);
      if (since) q = q.gt('updated_at', since);
      const { data, error } = await q.order('id').range(from, from + 999);
      if (error) throw error;
      all = all.concat(t === 'kv' ? data.filter((r) => !isAct(r.id)) : data);
      if (data.length < 1000) return all;
      from += 1000;
    }
  }
  let hasTs = true;                                   // есть ли в базе столбец updated_at (supabase/incremental_sync.sql)
  // история: на компьютер — только последние HIST_KEEP событий (since — и все новее отметки)
  async function fetchHist(since) {
    if (since) return fetchRows('hist', 'id,data,updated_at', since);
    const { data, error } = await sb.from(T('hist')).select('id,data,updated_at').order('updated_at', { ascending: false }).range(0, HIST_KEEP - 1);
    if (error) throw error;
    return data || [];
  }
  async function fetchAll(t) {
    if (t === 'hist') { const R = await fetchHist(); delete TS[t]; R.forEach((r) => seen(t, r.updated_at)); return R; }
    if (hasTs) {
      try { const R = await fetchRows(t, 'id,data,updated_at'); delete TS[t]; R.forEach((r) => seen(t, r.updated_at)); return R; }
      catch (e) { if (!/updated_at/.test(e.message || '')) throw e; hasTs = false; }
    }
    return fetchRows(t, 'id,data');
  }
  // запас по времени: запись, сохранённая чуть раньше, могла стать видна чуть позже
  const back = (at) => new Date(new Date(at).getTime() - 120000).toISOString();
  // быстрый вход: локальная копия совпадает с облаком на момент прошлой синхронизации —
  // скачиваем только изменённые строки и список номеров (чтобы заметить удалённые)
  async function bootQuick() {
    const ch = {}, ids = {};
    for (const t of TABLES) {
      if (!TS[t]) {                                   // для таблицы нет отметки (пустая или новая) — берём целиком
        try { ch[t] = t === 'hist' ? await fetchHist() : await fetchRows(t, 'id,data,updated_at'); ids[t] = t === 'hist' ? null : 'all'; avail[t] = true; }
        catch (e) { if (!OPTIONAL.has(t)) throw e; avail[t] = false; ch[t] = []; ids[t] = null; }
        continue;
      }
      try {
        ch[t] = await fetchRows(t, 'id,data,updated_at', back(TS[t]));
        ids[t] = NODEL.has(t) ? null : new Set((await fetchRows(t, 'id')).map((r) => r.id));
        avail[t] = true;
      } catch (e) { if (!OPTIONAL.has(t)) throw e; avail[t] = false; ch[t] = []; ids[t] = null; }
    }
    SNAP = {};
    let n = 0, base = null;
    try { base = JSON.parse(lsGet(LS_BASE) || 'null'); } catch (e) { base = null; }
    TABLES.forEach((t) => {
      if (!avail[t]) return;
      if (ids[t] === 'all') ids[t] = new Set(ch[t].map((r) => r.id));
      const snap = (SNAP[t] = rowsOf(t));
      // история: облако знает только то, что было в нём при прошлой сверке; остальное своё — отправить
      if (t === 'hist') { const B = (base && base.hist) || {}; snap.forEach((_, id) => { if (B[id] === undefined) snap.delete(id); }); }
      if (ids[t] && t !== 'kv' && ids[t].size) snap.forEach   /* пустой ответ — не повод стереть всё локально */((_, id) => { if (!ids[t].has(id)) { snap.delete(id); dbRemove(t, id); n++; } });
      ch[t].forEach((r) => {
        seen(t, r.updated_at);
        if (t === 'kv' && r.id === 'rating' && avail.rates) return;
        const j = stab(r.data);
        if (snap.get(r.id) === j) return;
        snap.set(r.id, j); dbPut(t, r.id, r.data); n++;
      });
    });
    console.info('sync: быстрый вход, изменений из облака —', n);
  }
  function applyCloud(raw, mode) {
    SNAP = {};
    TABLES.forEach((t) => {
      SNAP[t] = new Map(raw[t].map((r) => [r.id, stab(r.data)]));
      if (mode === 'replace') {
        if (OBJ[t]) { if (t !== 'rates' || avail.rates) DB[OBJ[t]] = {}; }
        else if (!NODEL.has(t)) { DB[t] = []; if (t === 'people') DB.left = []; }
      }
      raw[t].forEach((r) => {
        if (mode === 'merge') {                                   // локальные данные главнее: добавляем только то, чего нет
          if (OBJ[t] ? (DB[OBJ[t]] || {})[r.id] !== undefined : t === 'kv' ? DB[r.id] !== undefined : ((DB[t] || []).some((x) => String(x.id) === r.id) || (t === 'people' && (DB.left || []).some((x) => String(x.id) === r.id)))) return;
        }
        dbPut(t, r.id, r.data);
      });
    });
  }
  // вход с неотправленными изменениями: облако — основа, поверх — только то, что этот компьютер действительно менял
  function merge3(raw) {
    let base = null;
    try { base = JSON.parse(lsGet(LS_BASE) || 'null'); } catch (e) { base = null; }
    if (!base) { console.warn('sync: нет сведений о прошлой синхронизации — берём данные облака'); applyCloud(raw, 'replace'); return false; }
    const local = {};
    TABLES.forEach((t) => (local[t] = rowsOf(t)));
    applyCloud(raw, 'replace');
    let mine = 0, gone = 0;
    TABLES.forEach((t) => {
      const B = base[t] || {}, L = local[t], C = SNAP[t];
      L.forEach((j, id) => { if (B[id] !== hsh(j) && C.get(id) !== j) { dbPut(t, id, JSON.parse(j)); mine++; } });   // изменено или добавлено здесь
      if (!NODEL.has(t)) Object.keys(B).forEach((id) => { if (!L.has(id) && C.has(id)) { dbRemove(t, id); gone++; } });  // удалено здесь
    });
    console.info('sync: свои изменения —', mine, ', свои удаления —', gone);
    return mine + gone > 0;
  }
  function downloadLocalBackup() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lsGet(LS) || '{}'], { type: 'application/json' }));
    a.download = 'turan_local_backup_' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
  }
  // после входа: своя копия сверена с облаком — с неё и считаем дальнейшие изменения
  function resyncLocal() { TABLES.forEach((t) => (LOCAL[t] = rowsOf(t))); PEER.clear(); }
  // вход в облако; если связи нет — повторяем сами (через 5, 15, 30, 60 с и сразу, как появится сеть)
  let booting = false, bootTries = 0, retryTimer = null, lastSilent = false, bootAsked = false;
  const RETRY = [5, 15, 30, 60];
  async function boot(silent) {
    if (booting) return;
    booting = true; bootAsked = true; lastSilent = !!silent;
    clearTimeout(retryTimer); retryTimer = null;
    let res = false;
    try { res = await bootRun(silent); } catch (e) { console.warn('sync: вход', e); badge('err', e.message || String(e)); res = false; }
    finally { booting = false; }
    if (res === false) {
      const s = RETRY[Math.min(bootTries++, RETRY.length - 1)];
      retryTimer = setTimeout(() => boot(lastSilent), s * 1000);
    } else bootTries = 0;
  }
  window.addEventListener('online', () => { if (bootAsked && retryTimer && !booting) { clearTimeout(retryTimer); retryTimer = null; boot(lastSilent); } });
  async function bootRun(silent) {
    badge('load');
    await loadAdmins();
    loadNotice();
    const localHas0 = (DB.people && DB.people.length) || Object.keys(DB.rooms || {}).length;
    if (hasTs && localHas0 && lsGet(LS_SYNC) === '1' && lsGet(LS_DIRTY) !== '1' && Object.keys(TS).length) {
      try {
        await bootQuick();
        lastPullAt = new Date().toISOString();
        computeRole();
        resyncLocal(); PRE.clear();
        ready = true; persist(); notify(); subscribe(); badge('ok');
        if (ownPending().length) schedulePush();      // своё, чего нет в облаке (например, история до создания её таблицы)
        return true;
      } catch (e) { console.warn('sync: быстрый вход не удался, загружаем всё', e); }
    }
    const raw = {};
    try {
      for (const t of TABLES) {
        try { raw[t] = await fetchAll(t); avail[t] = true; }
        catch (e) { if (!OPTIONAL.has(t)) throw e; raw[t] = []; avail[t] = false; console.warn('sync: таблицы ' + t + ' нет в базе — комментарии/сообщения выключены'); }
      }
    } catch (e) { badge('err', e.message || String(e)); return false; }
    // перенос рейтинга из kv в таблицу rates: таблица пуста, а в kv оценки есть
    const kvRating = raw.kv.find((r) => r.id === 'rating');
    let migrate = false;
    if (avail.rates && kvRating) {
      if (!raw.rates.length && window.sbRole !== 'viewer') {
        migrate = true;
        raw.rates = Object.entries((kvRating.data && kvRating.data.v) || {}).map(([id, data]) => ({ id, data }));
      }
      raw.kv = raw.kv.filter((r) => r.id !== 'rating');
    }
    const cloudEmpty = TABLES.every((t) => !raw[t].length);
    const localHas = (DB.people && DB.people.length) || Object.keys(DB.rooms || {}).length;
    const synced = lsGet(LS_SYNC) === '1', dirty = lsGet(LS_DIRTY) === '1';
    let push = false;
    if (cloudEmpty) {
      if (localHas && (silent || confirm('В облаке пока пусто. Загрузить в облако данные из этого браузера?'))) { SNAP = {}; push = true; }
      else SNAP = {};
    } else if (localHas && !synced && !silent) {
      if (!confirm('В облаке уже есть данные. Они ЗАМЕНЯТ данные этого браузера (копия будет скачана). Продолжить?')) { badge('off', 'синхронизация выключена'); return 'off'; }
      downloadLocalBackup(); applyCloud(raw, 'replace');
    } else if (synced && dirty) { push = merge3(raw); }
    else applyCloud(raw, 'replace');
    // браузер ещё ни разу не входил в облако, а сайт уже открыт без связи: сделанное в этой вкладке до входа —
    // новая работа, а не старая копия; основа — облако, эти правки — поверх него и в облако.
    // Если входил раньше, свои правки находит merge3 (по отметке прошлой синхронизации)
    if (PRE.size && !synced) { PRE.forEach(([t, id, j]) => { if (j === null) dbRemove(t, id); else dbPut(t, id, JSON.parse(j)); }); console.info('sync: правки до первого входа —', PRE.size); push = true; }
    PRE.clear();
    if (migrate) {
      try {
        const rows = raw.rates;
        for (let i = 0; i < rows.length; i += 400) { const { error } = await sb.from('rates').upsert(rows.slice(i, i + 400)); if (error) throw error; }
        await sb.from(T('kv')).delete().eq('id', 'rating');
        console.info('sync: рейтинг перенесён в таблицу rates —', rows.length);
      } catch (e) { console.warn('sync: перенос рейтинга не удался, повторим при следующем входе', e); }
    }
    computeRole();
    resyncLocal();
    lastPullAt = new Date().toISOString();
    ready = true; lsSet(LS_SYNC, '1'); persist(); notify();
    subscribe();
    if (push) sbPush(); else if (ownPending().length) schedulePush(); else badge('ok');
    return true;
  }
  function subscribe() {
    if (subscribed) return;
    subscribed = true;
    if (window.actSync) setTimeout(actSync, 0);
    const ch = sb.channel(CAMP.id + '-sync');
    TABLES.filter((t) => avail[t]).forEach((t) => ch.on('postgres_changes', { event: '*', schema: 'public', table: T(t) }, (p) => onRemote(t, p)));
    // список активных сотрудников, загруженный в другом городке: только его описание (~act:m)
    CAMP_LIST.filter((c) => c.id !== CAMP.id).forEach((c) => ch.on('postgres_changes', { event: '*', schema: 'public', table: c.prefix + 'kv', filter: 'id=eq.~act:m' }, (p) => { if (p.new && p.new.id === '~act:m' && window.actSync) actSync(); }));
    ch.subscribe((status) => {
      if (status === 'SUBSCRIBED') { live = true; if (wasSubscribed) boot(true); wasSubscribed = true; }   // после обрыва связи — догружаем пропущенное
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') { live = false; badge('err', status); }
    });
  }

  // ───────── вход ─────────
  function showLogin(msg) {
    let o = document.getElementById('sb-login');
    if (!o) {
      o = document.createElement('div'); o.id = 'sb-login';
      document.body.appendChild(o);
    }
    const prev = document.getElementById('sb-e')?.value || '';
    // <form>: Enter в любом поле — вход
    // экран входа в фирменном стиле ТОО «EURASIA SERVICE SOLUTIONS» (стили — styles.css, раздел «Экран входа»)
    o.innerHTML = `<div class="lg-arc lg-a1"></div><div class="lg-arc lg-a2"></div>
      <div class="lg-wrap">
        <div class="lg-info"><div class="lg-co">ТОО «EURASIA SERVICE SOLUTIONS»</div>
          <div class="lg-adr">ADR</div><div class="lg-sub">Система управления и учёта проживания в вахтовых городках</div><div class="lg-bar"></div>
          <div class="lg-pts">Turan · Permanent · Kerege<br>Расселение · Enclosement · Отчёты</div></div>
        <form class="lg-card" onsubmit="event.preventDefault();sbLogin()">
          <img class="lg-logo" src="${SB_ASSETS}eurasia-logo.png" alt="Eurasia Service Solutions">
          <div class="lg-ttl">Вход в систему</div><div class="lg-hint">Вахтовый городок ${CAMP.name}. Войдите с учётной записью, выданной администратором.</div>
          <label class="lg-f"><span>Почта</span><input id="sb-e" type="email" autocomplete="username" required></label>
          <label class="lg-f"><span>Пароль</span><input id="sb-p" type="password" autocomplete="current-password" required></label>
          <button id="sb-go" type="submit" class="lg-go">Войти</button>
          <div id="sb-m" class="lg-msg">${msg || ''}</div></form></div>
      <div class="lg-ft">© ${new Date().getFullYear()} ТОО «EURASIA SERVICE SOLUTIONS» · ADR</div>`;
    const e = document.getElementById('sb-e');
    e.value = prev;
    (prev ? document.getElementById('sb-p') : e).focus();
    e.addEventListener('input', () => { const k = e.value.trim().toLowerCase(); if (lkLeft(k)) lkShow(k); else { clearInterval(lkTimer); const b = document.getElementById('sb-go'); if (b) b.disabled = false; } });
    const k0 = prev.trim().toLowerCase(); if (k0 && lkLeft(k0)) lkShow(k0);
  }
  let logging = false, booted = false;
  // ограничение попыток входа на этом компьютере (по почте): 5 неверных паролей подряд → пауза 1 минута,
  // каждая следующая неудача удваивает паузу (2, 4, 8 … до 30 минут). Успешный вход сбрасывает счётчик.
  // Защита на сервере — Supabase → Authentication → Rate Limits (см. README).
  const LK_KEY = 'adr_login_lock', LK_FREE = 5, LK_MAX = 30 * 60000;
  const lkAll = () => { try { return JSON.parse(localStorage.getItem(LK_KEY)) || {}; } catch (_) { return {}; } };
  const lkPut = (a) => { try { localStorage.setItem(LK_KEY, JSON.stringify(a)); } catch (_) {} };
  const lkGet = (e) => lkAll()[e] || { n: 0, until: 0 };
  const lkLeft = (e) => Math.max(0, lkGet(e).until - Date.now());
  function lkFail(e) {
    const a = lkAll(), r = a[e] || { n: 0, until: 0 };
    r.n++; r.at = Date.now();
    if (r.n >= LK_FREE) r.until = Date.now() + Math.min(LK_MAX, 60000 * 2 ** (r.n - LK_FREE));
    a[e] = r; lkPut(a); return r;
  }
  const lkOk = (e) => { const a = lkAll(), n = (a[e] || {}).n || 0; delete a[e]; lkPut(a); return n; };
  const lkFmt = (ms) => { const s = Math.ceil(ms / 1000); return s >= 60 ? Math.floor(s / 60) + ' мин ' + String(s % 60).padStart(2, '0') + ' с' : s + ' с'; };
  let lkTimer = null;
  function lkShow(e) {                                // обратный отсчёт на форме, кнопка «Войти» выключена
    clearInterval(lkTimer);
    const tick = () => {
      const left = lkLeft(e), btn = document.getElementById('sb-go'), m = document.getElementById('sb-m');
      if (!btn || !m || (document.getElementById('sb-e')?.value.trim().toLowerCase() || '') !== e) { clearInterval(lkTimer); if (btn && !logging) btn.disabled = false; return; }
      if (!left) { clearInterval(lkTimer); btn.disabled = false; m.textContent = 'Можно попробовать ещё раз.'; return; }
      btn.disabled = true;
      m.textContent = `Слишком много неверных попыток. Вход для ${e} — через ${lkFmt(left)}.`;
    };
    tick(); lkTimer = setInterval(tick, 1000);
  }
  window.__sbLock = { get: lkGet, left: lkLeft, reset: () => lkPut({}) };
  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
  function signedIn(user) {
    if (booted) return;
    booted = true;
    email = String(user?.email || email || '').toLowerCase();
    computeRole();
    const o = document.getElementById('sb-login'); if (o) o.remove();
    boot(false);
  }
  window.sbLogin = async function () {
    if (logging) return;
    const login = document.getElementById('sb-e').value.trim(), password = document.getElementById('sb-p').value;
    if (!login || !password) return showLogin('Введите почту и пароль');
    const key = login.toLowerCase();
    if (lkLeft(key)) return lkShow(key);
    const btn = document.getElementById('sb-go');
    logging = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Вход…'; }
    try {
      email = login.toLowerCase();
      const { data, error } = await withTimeout(sb.auth.signInWithPassword({ email: login, password }), 20000);
      if (booted) return;
      if (error && /invalid/i.test(error.message)) {
        const r = lkFail(key);
        showLogin(r.until > Date.now() ? '' : `Неверная почта или пароль${r.n >= 2 ? ` (попытка ${r.n}; после ${LK_FREE}-й — пауза)` : ''}`);
        if (r.until > Date.now()) lkShow(key);
        return;
      }
      if (error && /rate limit|too many/i.test(error.message)) return showLogin('Сервер временно закрыл вход после множества попыток с этого адреса. Подождите несколько минут.');
      if (error) return showLogin('Не удалось войти: ' + error.message);
      const was = lkOk(key);
      signedIn(data.user);
      if (was) setTimeout(() => window.toast && toast(`Перед входом было неверных паролей: ${was}`), 1500);
    } catch (e) {
      if (booted) return;
      console.warn('sync: вход', e);
      showLogin(e && e.message === 'timeout' ? 'Сервер не ответил за 20 секунд. Попробуйте ещё раз.' : 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.');
    } finally {
      logging = false;
    }
  };
  window.sbLogout = async function () { if (sb) await sb.auth.signOut(); location.reload(); };
  window.sbPush = sbPush;
  // данные другого городка (для Enclosement: кто где живёт / закреплён, и запись прибытий в его список)
  window.sbCamp = {
    ok: () => !!sb && ready,
    fetch: async (prefix, t) => {
      let all = [], from = 0;
      for (;;) {
        const { data, error } = await sb.from(prefix + t).select('id,data').order('id').range(from, from + 999);
        if (error) throw error;
        all = all.concat(data);
        if (data.length < 1000) return all;
        from += 1000;
      }
    },
    upsert: async (prefix, t, rows) => {
      for (let i = 0; i < rows.length; i += 400) { const { error } = await sb.from(prefix + t).upsert(rows.slice(i, i + 400)); if (error) throw error; }
    },
    // число строк таблицы (без скачивания); ошибка — таблицы нет или нет доступа
    count: async (prefix, t) => {
      const { data, count, error } = await sb.from(prefix + t).select('id', { count: 'exact', head: true });
      if (error) throw error;
      return count != null ? count : (data || []).length;
    },
    // последние n событий истории городка (таблица hist)
    hist: async (prefix, n) => {
      const { data, error } = await sb.from(prefix + 'hist').select('id,data').order('updated_at', { ascending: false }).range(0, n - 1);
      if (error) throw error;
      return (data || []).map((r) => r.data).filter((h) => h && h.id);
    },
  };
  // список активных сотрудников (script.js → importAct): ~20 000 строк — частями в kv своего городка
  // (~act:0, ~act:1 … и описание ~act:m). Обычная синхронизация эти записи пропускает (isAct).
  // Читаем описание всех трёх городков и берём самый свежий список: загрузить можно в любом.
  window.sbAct = {
    ok: () => !!sb && ready,
    put: async (meta, L, per) => {
      for (let i = 0; i < meta.parts; i++) {
        const { error } = await sb.from(T('kv')).upsert([{ id: '~act:' + i, data: { v: L.slice(i * per, (i + 1) * per) } }]);
        if (error) throw error;
      }
      const { error } = await sb.from(T('kv')).upsert([{ id: '~act:m', data: { v: meta } }]);   // описание — последним
      if (error) throw error;
    },
    metas: async () => {
      const out = [];
      for (const c of [CAMP, ...CAMP_LIST.filter((x) => x.id !== CAMP.id)]) {
        try {
          const { data, error } = await sb.from(c.prefix + 'kv').select('id,data').eq('id', '~act:m');
          if (!error && data && data[0] && data[0].data) out.push({ prefix: c.prefix, m: data[0].data.v });
        } catch (e) {}
      }
      return out;
    },
    part: async (prefix, i) => {
      const { data, error } = await sb.from(prefix + 'kv').select('id,data').eq('id', '~act:' + i);
      if (error) throw error;
      return data && data[0] && data[0].data ? data[0].data.v : null;
    },
  };
  // резервные копии при закрытии отчёта (supabase/backups.sql): одна строка на городок и день
  const bkErr = (e) => new Error(/relation|does not exist|PGRST205|schema cache/i.test((e && e.message) || '') ? 'NOTABLE' : (e && e.message) || 'ошибка');
  window.sbBackup = {
    save: async (day, data, stat) => {
      if (!sb) throw new Error('нет связи с облаком');
      const row = { id: CAMP.id + '_' + day, camp: CAMP.id, day, data };
      let { error } = await sb.from('backups').upsert([stat ? { ...row, stat } : row]);
      // столбца stat ещё нет (старый backups.sql) — сохраняем копию без сводки
      if (error && stat && /stat/.test(error.message || '')) ({ error } = await sb.from('backups').upsert([row]));
      if (error) throw bkErr(error);
    },
    // сводки дней за период (для «Сводки» и «Койко-дней»): без полной копии, только stat
    stats: async (from, to) => {
      if (!sb) throw new Error('нет связи с облаком');
      let all = [];
      for (let i = 0; ; i += 500) {
        const { data, error } = await sb.from('backups').select('id,camp,day,stat').gte('day', from).lte('day', to).order('day', { ascending: true }).range(i, i + 499);
        if (error) throw /stat/.test(error.message || '') && !/relation|does not exist/.test(error.message || '') ? new Error('NOSTAT') : bkErr(error);
        all = all.concat(data || []);
        if (!data || data.length < 500) return all;
      }
    },
    list: async () => {
      const { data, error } = await sb.from('backups').select('id,camp,day,size,created_by,updated_at').order('day', { ascending: false }).range(0, 299);
      if (error) throw bkErr(error);
      return data || [];
    },
    get: async (id) => {
      const { data, error } = await sb.from('backups').select('data').eq('id', id).single();
      if (error) throw bkErr(error);
      return data && data.data;
    },
  };
  // вызов функции базы (supabase/admin_password.sql): смена пароля и список аккаунтов — только администратору
  window.sbRpc = async (fn, args) => {
    if (!sb || !sb.rpc) throw new Error('нет связи с облаком');
    const { data, error } = await sb.rpc(fn, args || {});
    if (error) throw new Error(/does not exist|PGRST202|Could not find the function/i.test(error.message || '') ? 'NOFN' : error.message);
    return data;
  };
  // объявление владельца (supabase/owner.sql, таблица sys, id 'notice') — полоса вверху у всех; «×» скрывает до нового текста
  let noticeOff = false;
  async function loadNotice() {
    if (!sb || noticeOff) return;
    let v = null;
    try {
      const { data, error } = await sb.from('sys').select('id,data').eq('id', 'notice');
      if (error) { if (/relation|does not exist|PGRST205|schema cache/i.test(error.message || '')) noticeOff = true; return; }
      v = data && data[0] && data[0].data;
    } catch (e) { return; }
    showNotice(v);
  }
  function showNotice(v) {
    let el = document.getElementById('sys-notice');
    const key = v && v.on && v.text ? hsh(v.text + '|' + (v.at || '')) : '';
    if (!key || lsGet('adr-notice-x') === key) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'sys-notice'; document.body.prepend(el); }
    el.className = v.lv === 'warn' || v.lv === 'bad' ? v.lv : '';
    el.textContent = v.text;
    const x = document.createElement('button'); x.type = 'button'; x.title = 'Скрыть'; x.textContent = '×';
    x.onclick = () => { lsSet('adr-notice-x', key); el.remove(); };
    el.appendChild(x);
  }
  window.sbNotice = loadNotice;
  setInterval(() => { if (ready) loadNotice(); }, 120000);
  // журнал ошибок со всех компьютеров (supabase/owner.sql, таблица errlog) — его видит владелец в своём кабинете.
  // Не больше 30 записей за открытие страницы; таблицы нет — молча ничего не отправляем.
  let errOff = false, errSent = 0;
  window.sbErrSend = async (x) => {
    if (!sb || !email || errOff || errSent >= 30) return;
    errSent++;
    try {
      const { error } = await sb.from('errlog').insert([{ email, camp: CAMP.id, page: String(x.p || '').slice(0, 60), kind: x.k, msg: String(x.m || '').slice(0, 500), src: String(x.s || '').slice(0, 200), ua: navigator.userAgent.slice(0, 300) }]);
      if (error && /relation|does not exist|PGRST205|schema cache|permission|policy/i.test(error.message || '')) errOff = true;
    } catch (e) {}
  };
  // состояние синхронизации этого компьютера (вкладка «Администратор» → «Сервер»)
  window.sbStatus = () => ({ cloud: !!sb, ready, live, pushing, pushFailed, booting, dirty: lsGet(LS_DIRTY) === '1', pending: ready ? ownPending().length : 0,
    hasTs, avail: { ...avail }, lastPushAt, lastPullAt, adminsOk, admins: Object.keys(admins) });
  // история: более ранние события из облака (страницами, от новых к старым); null — таблицы истории нет
  window.sbHistMore = async function (from, n) {
    if (!sb || !ready || !avail.hist) return null;
    const { data, error } = await sb.from(T('hist')).select('id,data').order('updated_at', { ascending: false }).range(from, from + n - 1);
    if (error) throw error;
    return (data || []).map((r) => r.data).filter((h) => h && h.id);
  };
  window.sbHistCloud = () => !!(sb && ready && avail.hist);
  // пользователи всех городков (списки «Пользователи и доступ») — для выбора получателя сообщения
  window.sbDirectory = async function () {
    const out = {};
    if (!sb) return out;
    await Promise.all(CAMP_LIST.map(async (c) => {
      try {
        const { data } = await sb.from(c.prefix + 'kv').select('data').eq('id', 'roles').maybeSingle();
        out[c.id] = (data && data.data && data.data.v) || {};
      } catch (e) { out[c.id] = {}; }
    }));
    return out;
  };

  window.addEventListener('beforeunload', (e) => { if (pushTimer || pushing) { e.preventDefault(); e.returnValue = ''; } });
  setInterval(() => {
    const now = Date.now();
    RECENT.forEach((r, k) => { if (now - r.at > 20000) RECENT.delete(k); });
    // соседняя вкладка изменила запись, но за 30 с облако её так и не получило (вкладка зависла или закрылась
    // без прощания) — отправляем сами. Только при живой связи: иначе своя копия может быть неполной.
    if (live && ready) { let took = 0; PEER.forEach((at, k) => { if (now - at > 30000) { PEER.delete(k); took++; } }); if (took) schedulePush(); }
    if (ready && (pushFailed || lsGet(LS_DIRTY) === '1') && !pushing && !pushTimer) doPush();
  }, 15000);

  async function start() {
    if (!window.supabase) return badge('err', 'не загрузилась библиотека Supabase');
    // lock: без межвкладочной блокировки — иначе при двух открытых вкладках (Проживание + Enclosement)
    // вход в supabase-js может зависнуть навсегда
    sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { lock: async (name, timeout, fn) => fn() } });
    sb.auth.onAuthStateChange((ev, session) => {
      if (ev === 'SIGNED_OUT' && ready) location.reload();
      // запасной путь: вход прошёл, а ответ signInWithPassword потерялся — открываем сайт по событию
      if (ev === 'SIGNED_IN' && session && document.getElementById('sb-login')) setTimeout(() => signedIn(session.user), 0);
    });
    let data = null;
    try { ({ data } = await withTimeout(sb.auth.getSession(), 10000)); } catch (e) { data = null; }
    if (data && data.session) signedIn(data.session.user); else showLogin();
  }
  // для тестов
  window.__sbTest = { showLogin, stab, rowsOf, applyCloud, boot, onRemote, pushTable, mergeRec, setClient: (c) => { sb = c; }, snap: () => SNAP, local: () => LOCAL, peer: () => PEER, setReady: (v) => { ready = v; }, setEmail: (e) => { email = e; computeRole(); }, flush: () => doPush(), busy: () => !!(pushTimer || pushing || flushTimer || booting), state: () => ({ ready, pushing, pushFailed, booting, avail: { ...avail } }) };
  if (!window.__SB_NO_START) start();
})();
