// demo.js — демо-версия для презентаций (demo/index.html, demo/enclosement.html).
// Тот же код сайта, но: без облака (sync.js не подключается), данные — вымышленные, хранятся только в этом
// браузере под своим ключом (CAMP.ls = 'demo_turan3'), настоящую базу не видят и не трогают.
// При первом открытии создаётся набор: комнаты, жильцы, закрепления, справочник, брони, заезды на сегодня,
// блокировки, уборка/ремонт, рейтинг, комментарии. «Данные» → «Сбросить демо» / «Заполнить демо-данными» — набор заново.
(function () {
  if (!window.CAMP || !CAMP.demo) return;
  // без sync.js — свои номера записей и «пользователь»
  let last = 0;
  window.newId = () => { let n = Date.now() * 1000 + Math.floor(Math.random() * 1000); if (n <= last) n = last + 1; return (last = n); };
  window.sbEmail = 'demo@demo.kz';

  const NM = ['Айдар', 'Нурлан', 'Ерлан', 'Данияр', 'Аскар', 'Бауыржан', 'Марат', 'Руслан', 'Тимур', 'Арман', 'Дмитрий', 'Сергей', 'Алексей', 'Иван', 'Ольга',
    'Айгерим', 'Дана', 'Мадина', 'Сауле', 'Гульнара', 'Юлия', 'Андрей', 'Кайрат', 'Серик', 'Ержан', 'Асель', 'Жанна', 'Максим', 'Павел', 'Алия'];
  const SU = ['Абенов', 'Беков', 'Сейткали', 'Жаксылыков', 'Демидов', 'Петренко', 'Смирных', 'Ким', 'Цой', 'Ахметов', 'Нурланов', 'Омаров', 'Садыков', 'Тулегенов',
    'Утемисов', 'Касымов', 'Баймуханов', 'Есенов', 'Мухамеджанов', 'Оспанов', 'Кузьмин', 'Литвинов', 'Жумабеков', 'Искаков', 'Рахимов', 'Шарипов', 'Волков', 'Карпов', 'Тлеуов', 'Мусин'];
  const FEM = new Set(['Ольга', 'Айгерим', 'Дана', 'Мадина', 'Сауле', 'Гульнара', 'Юлия', 'Асель', 'Жанна', 'Алия']);
  const fsur = (n, s) => (FEM.has(n) && /(ов|ев|ин)$/.test(s) ? s + 'а' : s);
  const CO = ['ТОО «Демо Строй»', 'ТОО «Степь Сервис»', 'АО «Пример Майнинг»', 'ТОО «Север Логистик»', 'ИП Тестов'];
  const DEP = ['Обогатительная фабрика', 'Горный участок', 'Геология', 'Энергетика'];

  function seed() {
    const t = uiOpDay(), D = (n) => uiAddDays(t, n);
    const db = { rooms: {}, people: [], assign: [], hist: [], book: [], enc: [], staff: [], comments: [], rating: {}, depts: DEP.slice(), companies: CO.slice() };
    let i = 0, id = 1;
    const nid = () => Date.now() * 1000 + id++;
    const person = (k) => { const n = NM[(k * 13) % NM.length]; return { name: n, sur: fsur(n, SU[(k * 7 + Math.floor(k / 30)) % SU.length]), emp: String(20000 + k), comp: CO[k % CO.length] }; };   // имя + фамилия почти не повторяются
    const blocks = ['A1', 'A2', 'A3', 'B1', 'C1'];
    blocks.forEach((b, bi) => {
      for (let f = 1; f <= 3; f++) for (let n = 1; n <= 12; n++) {
        const key = b + '|' + (f * 100 + n), dept = DEP[(bi + f) % DEP.length];
        db.rooms[key] = { key, b, n: f * 100 + n, f, dept };
        const single = /^[BC]/.test(b);
        const cnt = n % 5 === 0 ? 0 : single ? 1 : n % 3 === 0 ? 1 : 2;    // часть комнат пустые, часть — с одним местом
        for (let s = 0; s < cnt; s++) {
          i++;
          const p = person(i), shift = i % 2 ? 'A' : 'B';
          db.people.push({ id: nid(), key, ...p, dept, shift, in: D(-(i % 12) - 1), out: D((i % 14) + 1), at: new Date().toISOString() });
          if (i % 4) {                                                   // у большинства есть закрепление и запись в справочнике
            db.assign.push({ id: nid(), key, ...p, shift });
            db.staff.push({ e: p.emp, n: p.name, s: p.sur, c: p.comp, k: key, w: CAMP.id, x: '' });
          }
        }
      }
    });
    // выезд сегодня — чтобы в Enclosement были отправления
    db.people.slice(0, 4).forEach((p) => (p.out = t));
    // закреплены, но сейчас не проживают (на вахте отдыха); один — в декрете
    for (let k = 0; k < 6; k++) {
      const p = person(500 + k), key = 'A2|' + (100 + (k % 3) * 100 + 5);
      db.assign.push({ id: nid(), key, ...p, shift: k % 2 ? 'A' : 'B' });
      db.staff.push({ e: p.emp, n: p.name, s: p.sur, c: p.comp, k: key, w: CAMP.id, x: k === 0 ? 'декрет' : '' });
    }
    // уборка и ремонт
    const R = (k) => db.rooms[k];
    R('A1|105').st = { s: 'clean', r: 'генеральная уборка', at: new Date().toISOString(), u: 'demo@demo.kz' };
    R('A3|210').st = { s: 'repair', r: 'течёт кран', at: new Date().toISOString(), u: 'demo@demo.kz' };
    // заезды на сегодня (Enclosement): один — с закреплённой комнатой, для одного держат место
    const arr = [person(601), person(602), person(603), person(604), person(605)];
    R('A1|110').blk = [{ r: 'держим для сменщика', p: { name: arr[0].name, sur: arr[0].sur, emp: arr[0].emp, comp: arr[0].comp }, at: new Date().toISOString(), u: 'demo@demo.kz' }];
    R('A2|312').blk = [{ r: 'резерв для руководства', to: D(5), at: new Date().toISOString(), u: 'demo@demo.kz' }];
    db.assign.push({ id: nid(), key: 'A3|105', ...arr[1], shift: 'A' });
    arr.forEach((p, k) => db.enc.push({ id: nid(), n: k + 1, type: 'in', date: t, ...p, out: D(14) }));
    db.people.slice(0, 4).forEach((p, k) => db.enc.push({ id: nid(), n: k + 1, type: 'out', date: t, name: p.name, sur: p.sur, emp: p.emp, comp: p.comp, block: p.key.split('|')[0], room: p.key.split('|')[1] }));
    // брони: на человека и на компанию
    const b1 = person(701), b2 = person(702);
    db.book.push({ id: nid(), key: 'A1|210', ...b1, dept: R('A1|210').dept, shift: 'A', from: D(2), to: D(16), by: 'demo@demo.kz', at: new Date().toISOString() });
    db.book.push({ id: nid(), key: 'A3|310', ...b2, dept: R('A3|310').dept, shift: 'B', from: D(1), to: D(10), by: 'demo@demo.kz', at: new Date().toISOString() });
    db.book.push({ id: nid(), key: 'A2|210', name: CO[2], sur: '', emp: '', comp: CO[2], co: true, dept: R('A2|210').dept, shift: '', from: D(3), to: D(20), by: 'demo@demo.kz', at: new Date().toISOString() });
    // рейтинг и комментарии
    [[5, 5, 'аккуратный'], [9, 2, 'шумел ночью'], [14, 4, '']].forEach(([k, s, note]) => {
      const p = db.people[k]; db.rating[(normE(p.emp) ? 'e' + normE(p.emp) : 'n' + p.name + ' ' + p.sur)] = { s, note, name: p.name, sur: p.sur, emp: p.emp, comp: p.comp, dept: p.dept, upd: t };
    });
    db.comments.push({ id: nid(), key: 'A1|102', text: 'Не работает розетка у окна', by: 'demo@demo.kz', at: new Date().toISOString(), done: false });
    db.comments.push({ id: nid(), key: 'B1|204', text: 'Заменить лампу в коридоре', by: 'demo@demo.kz', at: new Date().toISOString(), done: true });
    db.hist.push({ id: 'h' + nid(), at: new Date().toISOString(), u: 'demo@demo.kz', a: 'Демо', d: 'Созданы демо-данные' });
    db.nid = id;
    return db;
  }
  const normE = (e) => String(e || '').replace(/\D/g, '').replace(/^0+/, '');

  const K = CAMP.ls, CLOUD = !!(window.SB_CFG && SB_CFG.url && SB_CFG.key);
  const fresh = () => {
    const db = seed();
    if (window.uiRk) { const R = {}; Object.values(db.rating).forEach((v) => (R[uiRk(v)] = v)); db.rating = R; }   // ключ рейтинга — как на сайте
    return db;
  };
  // без облака: при первом открытии — сразу демо-данные. С облаком данные приходят из демо-проекта Supabase,
  // а заполнить его — кнопкой «Заполнить демо-данными» (один раз, с любого компьютера).
  let has = false;
  try { has = !!localStorage.getItem(K); } catch (e) {}
  if (!has && !CLOUD) try { localStorage.setItem(K, JSON.stringify(fresh())); } catch (e) { console.error('демо-данные', e); }
  // заменить всё демо-данными: через обычное сохранение — с облаком изменения уйдут и на другие компьютеры
  window.demoReset = () => {
    if (typeof DB === 'undefined' || typeof save !== 'function') return;
    if (window.sbRole === 'viewer') return alert('Режим просмотра: заполнить демо может только аккаунт с полным доступом');
    if (!confirm('Заменить все данные демо новым набором вымышленных данных?' + (CLOUD ? ' Изменится и в облаке демо — у всех.' : ''))) return;
    const n = fresh(), keep = { roles: DB.roles };              // роли пользователей демо не трогаем
    Object.keys(DB).forEach((k) => { if (!(k in keep)) delete DB[k]; });
    Object.assign(DB, n);
    if (keep.roles) DB.roles = keep.roles;
    try { DBV++; } catch (x) {}
    save();
    if (typeof refresh === 'function') refresh(); else if (typeof render === 'function') render();
    if (typeof toast === 'function') toast('Демо-данные созданы заново');
  };
  // другая вкладка демо (Проживание ↔ Enclosement) сохранила данные — перечитать
  if (!CLOUD) window.addEventListener('storage', (e) => {
    if (e.key !== K || !e.newValue || typeof DB === 'undefined') return;
    try {
      const n = JSON.parse(e.newValue);
      Object.keys(DB).forEach((k) => delete DB[k]); Object.assign(DB, n);
      try { DBV++; } catch (x) {}
      if (typeof refresh === 'function') refresh(); else if (typeof render === 'function') render();
    } catch (x) {}
  });
  // кнопка «Заполнить демо-данными» — вверху раздела «Данные» (плашки на экране нет: демо выглядит как рабочий сайт)
  document.addEventListener('DOMContentLoaded', () => {
    if (typeof pData !== 'function') return;
    const orig = pData;
    pData = function () {
      orig.apply(this, arguments);
      if (typeof canEdit === 'function' && !canEdit()) return;
      const m = document.getElementById('main');
      if (!m || m.querySelector('.demo-card')) return;
      m.insertAdjacentHTML('afterbegin', `<div class="card tight demo-card"><div class="row" style="margin:0"><b>Демо</b><span class="mu">данные вымышленные${CLOUD ? ', отдельная демо-база' : ', только в этом браузере'}</span>
        <button class="b s" style="margin-left:auto" onclick="demoReset()">${CLOUD ? 'Заполнить демо-данными' : 'Сбросить демо'}</button></div></div>`);
    };
  });
})();
