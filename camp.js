// camp.js — настройки городка. Один код на все городки: Туран, Перманент, Кереге.
// Городок выбирается в index.html / enclosement.html: window.CAMP_ID = 'permanent' перед этим файлом.
// Без CAMP_ID — Туран.
(function () {
  const CAMPS = {
    turan: {
      name: 'TURAN', title: 'Turan Camp', mk: 'T',
      ls: 'turan3',          // ключ данных в памяти браузера
      prefix: '',            // таблицы Supabase: rooms, people, …
      // Импорт ADR: листы-блоки, этажи рядом (смещения колонок), формат номера комнаты
      sheet: /^[ABC]\d+$/i, offs: [0, 15, 30], room: /^\d{3}$/,
      empCol: 4, col5: 'Employee Number',
      assign: [[10, 'A'], [12, 'B']],
      single: /^[BC]/i,      // блоки B и C — одноместное заселение: мест в системе 2, но «свободна» — только пустая
      order: ['A1', 'A2', 'A3', 'B1', 'C1', 'A4', 'A5', 'A6', 'B2', 'C2', 'A7', 'A8', 'A9', 'B3', 'C3', 'A10', 'A11', 'A12', 'B4', 'C4'],
    },
    permanent: {
      name: 'PERMANENT', title: 'Permanent Camp', mk: 'P',
      ls: 'permanent3', prefix: 'permanent_',
      sheet: /^[ABC]\d+(\.\d+)?$/i, offs: [0, 15], room: /^\d{1,3}$/,
      floors: false,         // этажей нет: комнаты блока делятся на 2 ровных ряда по номерам
      empCol: null, dateCol: 4, col5: 'Ключ',     // в шаблоне Перманента вместо таб. № — колонка «Ключ» (дата)
      cntCol: 6,             // «Number for total amount control»: 0 — Excel не считает место занятым
      assign: [[10, 'A'], [12, 'B']],
      order: null,
    },
    kerege: {
      name: 'KEREGE', title: 'Kerege Camp', mk: 'K',
      ls: 'kerege3', prefix: 'kerege_',
      sheet: /^\d[A-Z]$/i, offs: [0], room: /^\d{1,3}$/, auto: true,   // крылья и колонки — по шапке каждого листа (adrWings)
      floors: false,
      empCol: 4, col5: 'Employee Number',
      posCol: 8,              // должность
      planCol: 9,             // Booking Plan: «Имя Фамилия» одной ячейкой
      assign: [],
      order: null,
    },
  };
  // все городки — для сообщений между ними
  window.CAMP_LIST = Object.entries(CAMPS).map(([id, c]) => ({ id, name: c.name, title: c.title, prefix: c.prefix }));
  const id = CAMPS[window.CAMP_ID] ? window.CAMP_ID : 'turan';
  const C = (window.CAMP = Object.assign({ id }, CAMPS[id]));
  // демо (demo/index.html): тот же городок, но свои данные в памяти браузера — без облака и без настоящей базы
  if (window.CAMP_DEMO) { C.ls = 'demo_' + C.ls; C.demo = true; }
  document.title = document.title.replace('Turan Camp', C.title);
  document.addEventListener('DOMContentLoaded', () => {
    const mk = document.getElementById('camp-mk'), tx = document.getElementById('camp-tx');
    if (mk) mk.textContent = C.mk;
    if (tx) tx.innerHTML = C.name + ' <span>CAMP</span>';
  });
})();
