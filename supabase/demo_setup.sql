-- ДЕМО-ПРОЕКТ: вся база ADR в НОВОМ (пустом) проекте Supabase — для презентаций.
-- В рабочем проекте НЕ запускать.
-- Supabase → SQL Editor → New query → вставить весь файл → Run. Повторный запуск безопасен.
-- Файл собран из supabase/*.sql (порядок ниже) + базовые таблицы Турана. Строки «вставить администратора/владельца»
-- закомментированы: демо работает без них (у всех вошедших полный доступ).

-- 0. Базовые таблицы Турана (в рабочем проекте они были созданы вручную до этих скриптов)
do $$
declare t text;
begin
  foreach t in array array['rooms','people','assign','book','enc','kv'] loop
    execute format('create table if not exists public.%I (id text primary key, data jsonb not null, updated_at timestamptz default now())', t);
    execute format('alter table public.%I enable row level security', t);
    begin execute format('alter publication supabase_realtime add table public.%I', t); exception when duplicate_object then null; end;
  end loop;
end $$;


-- ═══════════ roles_comments_messages.sql ═══════════
-- Turan Camp: аккаунт «только просмотр», комментарии к комнатам и сообщения.
-- Выполнить ОДИН раз: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Повторный запуск безопасен.

-- 1. Новые таблицы (того же вида, что остальные: id + data)
create table if not exists public.comments (id text primary key, data jsonb not null, updated_at timestamptz default now());
create table if not exists public.msgs     (id text primary key, data jsonb not null, updated_at timestamptz default now());

-- 2. Кто «только просмотр». Роли хранятся в kv (id = 'roles'): {"v": {"почта": {"role": "editor"|"viewer", "name": "..."}}}
--    Список пуст → у всех полный доступ. Список заполнен → кого в нём нет, тот только смотрит.
create or replace function public.turan_is_viewer() returns boolean
language sql stable security definer set search_path = public as $$
  with r as (select coalesce((select data->'v' from public.kv where id = 'roles'), '{}'::jsonb) as v),
       me as (select lower(coalesce(auth.jwt()->>'email', '')) as e)
  select case
    when (select v from r) = '{}'::jsonb then false
    else coalesce((select v from r)->(select e from me)->>'role', 'viewer') = 'viewer'
  end
$$;
grant execute on function public.turan_is_viewer() to authenticated;

-- 3. Доступ. Все таблицы — только для вошедших; данные лагеря просмотр менять не может,
--    комментарии и сообщения — могут все.
do $$
declare t text;
begin
  foreach t in array array['rooms','people','assign','book','enc','kv','comments','msgs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists turan_auth_all on public.%I', t);
    execute format('create policy turan_auth_all on public.%I for all to authenticated using (true) with check (true)', t);
  end loop;
  foreach t in array array['rooms','people','assign','book','enc','kv'] loop
    execute format('drop policy if exists turan_viewer_no_insert on public.%I', t);
    execute format('drop policy if exists turan_viewer_no_update on public.%I', t);
    execute format('drop policy if exists turan_viewer_no_delete on public.%I', t);
    execute format('create policy turan_viewer_no_insert on public.%I as restrictive for insert to authenticated with check (not public.turan_is_viewer())', t);
    execute format('create policy turan_viewer_no_update on public.%I as restrictive for update to authenticated using (not public.turan_is_viewer()) with check (not public.turan_is_viewer())', t);
    execute format('create policy turan_viewer_no_delete on public.%I as restrictive for delete to authenticated using (not public.turan_is_viewer())', t);
  end loop;
end $$;

-- 4. Обновления в реальном времени для новых таблиц
do $$
begin
  begin alter publication supabase_realtime add table public.comments; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.msgs;     exception when duplicate_object then null; end;
end $$;


-- ═══════════ rating_rows.sql ═══════════
-- Turan Camp: рейтинг жильцов — каждая оценка отдельной строкой (вместо одной большой записи в kv).
-- Выполнить ОДИН раз: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Повторный запуск безопасен. Существующие оценки сайт перенесёт сам при первом входе с полным доступом.

create table if not exists public.rates (id text primary key, data jsonb not null, updated_at timestamptz default now());

alter table public.rates enable row level security;
drop policy if exists turan_auth_all on public.rates;
create policy turan_auth_all on public.rates for all to authenticated using (true) with check (true);
-- «только просмотр» не может ставить и менять оценки
drop policy if exists turan_viewer_no_insert on public.rates;
drop policy if exists turan_viewer_no_update on public.rates;
drop policy if exists turan_viewer_no_delete on public.rates;
create policy turan_viewer_no_insert on public.rates as restrictive for insert to authenticated with check (not public.turan_is_viewer());
create policy turan_viewer_no_update on public.rates as restrictive for update to authenticated using (not public.turan_is_viewer()) with check (not public.turan_is_viewer());
create policy turan_viewer_no_delete on public.rates as restrictive for delete to authenticated using (not public.turan_is_viewer());

do $$
begin
  begin alter publication supabase_realtime add table public.rates; exception when duplicate_object then null; end;
end $$;


-- ═══════════ camps_permanent_kerege.sql ═══════════
-- Городки Перманент и Кереге: свои таблицы в том же проекте Supabase (данные Турана не затрагиваются).
-- Выполнить ОДИН раз: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Повторный запуск безопасен. Нужен уже выполненный roles_comments_messages.sql и rating_rows.sql.

-- 1. Таблицы: permanent_rooms, permanent_people, … и kerege_rooms, kerege_people, …
do $$
declare p text; t text;
begin
  foreach p in array array['permanent_', 'kerege_'] loop
    foreach t in array array['rooms','people','assign','book','enc','kv','comments','msgs'] loop
      execute format('create table if not exists public.%I (id text primary key, data jsonb not null, updated_at timestamptz default now())', p || t);
    end loop;
  end loop;
end $$;

-- 2. «Только просмотр» в городке: список ролей — в его kv (id = 'roles').
--    Список пуст → у всех полный доступ. Заполнен → кого в нём нет, тот только смотрит.
create or replace function public.camp_is_viewer(prefix text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; e text := lower(coalesce(auth.jwt()->>'email', ''));
begin
  execute format('select data->''v'' from public.%I where id = ''roles''', prefix || 'kv') into v;
  v := coalesce(v, '{}'::jsonb);
  if v = '{}'::jsonb then return false; end if;
  return coalesce(v->e->>'role', 'viewer') = 'viewer';
end $$;
grant execute on function public.camp_is_viewer(text) to authenticated;

-- 3. Доступ: только для вошедших; данные городка меняет только «полный доступ» этого городка,
--    комментарии и сообщения — все.
do $$
declare p text; t text;
begin
  foreach p in array array['permanent_', 'kerege_'] loop
    foreach t in array array['rooms','people','assign','book','enc','kv','comments','msgs'] loop
      execute format('alter table public.%I enable row level security', p || t);
      execute format('drop policy if exists turan_auth_all on public.%I', p || t);
      execute format('create policy turan_auth_all on public.%I for all to authenticated using (true) with check (true)', p || t);
    end loop;
    foreach t in array array['rooms','people','assign','book','enc','kv'] loop
      execute format('drop policy if exists turan_viewer_no_insert on public.%I', p || t);
      execute format('drop policy if exists turan_viewer_no_update on public.%I', p || t);
      execute format('drop policy if exists turan_viewer_no_delete on public.%I', p || t);
      execute format('create policy turan_viewer_no_insert on public.%I as restrictive for insert to authenticated with check (not public.camp_is_viewer(%L))', p || t, p);
      execute format('create policy turan_viewer_no_update on public.%I as restrictive for update to authenticated using (not public.camp_is_viewer(%L)) with check (not public.camp_is_viewer(%L))', p || t, p, p);
      execute format('create policy turan_viewer_no_delete on public.%I as restrictive for delete to authenticated using (not public.camp_is_viewer(%L))', p || t, p);
    end loop;
  end loop;
end $$;

-- 4. Рейтинг общий на все городки: ставить оценки может тот, у кого полный доступ хотя бы в одном городке
create or replace function public.any_camp_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select not public.turan_is_viewer() or not public.camp_is_viewer('permanent_') or not public.camp_is_viewer('kerege_')
$$;
grant execute on function public.any_camp_editor() to authenticated;
drop policy if exists turan_viewer_no_insert on public.rates;
drop policy if exists turan_viewer_no_update on public.rates;
drop policy if exists turan_viewer_no_delete on public.rates;
create policy turan_viewer_no_insert on public.rates as restrictive for insert to authenticated with check (public.any_camp_editor());
create policy turan_viewer_no_update on public.rates as restrictive for update to authenticated using (public.any_camp_editor()) with check (public.any_camp_editor());
create policy turan_viewer_no_delete on public.rates as restrictive for delete to authenticated using (public.any_camp_editor());

-- 5. Обновления в реальном времени
do $$
declare p text; t text;
begin
  foreach p in array array['permanent_', 'kerege_'] loop
    foreach t in array array['rooms','people','assign','book','enc','kv','comments','msgs'] loop
      begin execute format('alter publication supabase_realtime add table public.%I', p || t); exception when duplicate_object then null; end;
    end loop;
  end loop;
end $$;


-- ═══════════ enc_cross_camp.sql ═══════════
-- Enclosement между городками: при импорте листа прибытия/отправления люди, которые живут или закреплены
-- в другом ВГ, сразу записываются в Enclosement того городка. Для этого писать в enc любого городка
-- может тот, у кого полный доступ хотя бы в одном городке.
-- Выполнить ОДИН раз: Supabase → SQL Editor → New query → вставить весь файл → Run. Повторный запуск безопасен.
-- Нужны уже выполненные roles_comments_messages.sql, rating_rows.sql и camps_permanent_kerege.sql.
do $$
declare t text;
begin
  foreach t in array array['enc', 'permanent_enc', 'kerege_enc'] loop
    execute format('drop policy if exists turan_viewer_no_insert on public.%I', t);
    execute format('drop policy if exists turan_viewer_no_update on public.%I', t);
    execute format('drop policy if exists turan_viewer_no_delete on public.%I', t);
    execute format('create policy turan_viewer_no_insert on public.%I as restrictive for insert to authenticated with check (public.any_camp_editor())', t);
    execute format('create policy turan_viewer_no_update on public.%I as restrictive for update to authenticated using (public.any_camp_editor()) with check (public.any_camp_editor())', t);
    execute format('create policy turan_viewer_no_delete on public.%I as restrictive for delete to authenticated using (public.any_camp_editor())', t);
  end loop;
end $$;


-- ═══════════ history_rows.sql ═══════════
-- История изменений: каждое событие — отдельная строка (вместо одной записи в kv на 100 последних событий).
-- Выполнить ОДИН раз: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Повторный запуск безопасен. Таблицы для всех трёх городков: hist (Туран), permanent_hist, kerege_hist.
-- Пока файл не выполнен, сайт работает по-старому (история — в kv). После выполнения прежние записи
-- сайт перенесёт сам при первом входе.
--
-- Записи можно только добавлять: изменить или удалить событие нельзя никому (ни через сайт, ни через API).
-- «Кто» (data.u) база проставляет сама по аккаунту, который отправил запись, — подделать автора нельзя.

do $$
declare p text;
begin
  foreach p in array array['', 'permanent_', 'kerege_'] loop
    execute format('create table if not exists public.%I (id text primary key, data jsonb not null, updated_at timestamptz default now())', p || 'hist');
    execute format('create index if not exists %I on public.%I (updated_at desc)', p || 'hist_updated_at', p || 'hist');
    execute format('alter table public.%I enable row level security', p || 'hist');
    -- читать и добавлять — все вошедшие (и «только просмотр»: их комментарии тоже попадают в историю)
    execute format('drop policy if exists hist_select on public.%I', p || 'hist');
    execute format('drop policy if exists hist_insert on public.%I', p || 'hist');
    execute format('create policy hist_select on public.%I for select to authenticated using (true)', p || 'hist');
    execute format('create policy hist_insert on public.%I for insert to authenticated with check (true)', p || 'hist');
    -- политик на update и delete нет — значит, менять и удалять события нельзя
  end loop;
end $$;

-- автор события — по аккаунту, который его отправил (старые записи без автора остаются без автора)
create or replace function public.hist_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.data->>'u', '') <> '' then
    new.data := jsonb_set(new.data, '{u}', to_jsonb(lower(coalesce(auth.jwt()->>'email', new.data->>'u'))));
  end if;
  new.updated_at := now();
  return new;
end $$;

do $$
declare p text;
begin
  foreach p in array array['', 'permanent_', 'kerege_'] loop
    execute format('drop trigger if exists hist_stamp on public.%I', p || 'hist');
    execute format('create trigger hist_stamp before insert on public.%I for each row execute function public.hist_stamp()', p || 'hist');
    begin
      execute format('alter publication supabase_realtime add table public.%I', p || 'hist');
    exception when duplicate_object then null;
    end;
  end loop;
end $$;


-- ═══════════ incremental_sync.sql ═══════════
-- Быстрая загрузка: сайт скачивает из облака только то, что изменилось с прошлого раза.
-- Для этого у каждой строки есть время последнего изменения (updated_at), которое база ставит сама.
-- Выполнить ОДИН раз: Supabase → SQL Editor → New query → вставить весь файл → Run.
-- Повторный запуск безопасен. Пока скрипт не выполнен, сайт работает как раньше (скачивает всё).

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare p text; t text; n text;
begin
  foreach p in array array['', 'permanent_', 'kerege_'] loop
    foreach t in array array['rooms','people','assign','book','enc','kv','comments','msgs'] loop
      n := p || t;
      if to_regclass('public.' || n) is null then continue; end if;
      execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', n);
      execute format('drop trigger if exists touch_updated_at on public.%I', n);
      execute format('create trigger touch_updated_at before insert or update on public.%I for each row execute function public.touch_updated_at()', n);
      execute format('create index if not exists %I on public.%I (updated_at)', n || '_updated_at_idx', n);
    end loop;
  end loop;
  -- общие таблицы всех городков
  foreach n in array array['rates'] loop
    if to_regclass('public.' || n) is null then continue; end if;
    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', n);
    execute format('drop trigger if exists touch_updated_at on public.%I', n);
    execute format('create trigger touch_updated_at before insert or update on public.%I for each row execute function public.touch_updated_at()', n);
    execute format('create index if not exists %I on public.%I (updated_at)', n || '_updated_at_idx', n);
  end loop;
end $$;


-- ═══════════ admin_role.sql ═══════════
-- Администратор: полный доступ во всех трёх городках, вкладка «Администратор», управление пользователями.
-- Выполнить ОДИН раз: Supabase → SQL Editor → New query → вставить весь файл → вписать свою почту в шаге 5 → Run.
-- Повторный запуск безопасен. Нужны уже выполненные roles_comments_messages.sql и camps_permanent_kerege.sql.
--
-- Список администраторов — таблица admins. С сайта её можно только читать: правил на запись нет,
-- поэтому ни редактор, ни сам администратор не может добавить, изменить или снять администратора через сайт.
-- Изменить список можно только здесь, в SQL Editor (владелец проекта Supabase).

-- 1. Таблица администраторов (id — почта маленькими буквами)
create table if not exists public.admins (id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
alter table public.admins enable row level security;
drop policy if exists admins_read on public.admins;
create policy admins_read on public.admins for select to authenticated using (true);
-- политик insert / update / delete нет — с сайта запись запрещена

-- 2. Вошедший — администратор?
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where id = lower(coalesce(auth.jwt()->>'email', '')))
$$;
grant execute on function public.is_admin() to authenticated;

-- 3. Администратор никогда не «только просмотр» — ни в Туране, ни в Перманенте, ни в Кереге
create or replace function public.turan_is_viewer() returns boolean
language sql stable security definer set search_path = public as $$
  with r as (select coalesce((select data->'v' from public.kv where id = 'roles'), '{}'::jsonb) as v),
       me as (select lower(coalesce(auth.jwt()->>'email', '')) as e)
  select case
    when public.is_admin() then false
    when (select v from r) = '{}'::jsonb then false
    else coalesce((select v from r)->(select e from me)->>'role', 'viewer') = 'viewer'
  end
$$;
create or replace function public.camp_is_viewer(prefix text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare v jsonb; e text := lower(coalesce(auth.jwt()->>'email', ''));
begin
  if public.is_admin() then return false; end if;
  execute format('select data->''v'' from public.%I where id = ''roles''', prefix || 'kv') into v;
  v := coalesce(v, '{}'::jsonb);
  if v = '{}'::jsonb then return false; end if;
  return coalesce(v->e->>'role', 'viewer') = 'viewer';
end $$;

-- 4. Список пользователей и ролей (kv, id = 'roles') меняет только администратор — когда он назначен
create or replace function public.roles_admin_only() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.id, old.id) = 'roles' and exists (select 1 from public.admins) and not public.is_admin() then
    raise exception 'Пользователей и роли меняет только администратор';
  end if;
  return coalesce(new, old);
end $$;
do $$
declare p text;
begin
  foreach p in array array['', 'permanent_', 'kerege_'] loop
    execute format('drop trigger if exists roles_admin_only on public.%I', p || 'kv');
    execute format('create trigger roles_admin_only before insert or update or delete on public.%I for each row execute function public.roles_admin_only()', p || 'kv');
  end loop;
end $$;

-- 5. Назначить администратора: впишите почту, с которой входите на сайт (маленькими буквами), и имя
-- insert into public.admins (id, data) values ('ВАША_ПОЧТА@example.com', '{"name": "Администратор"}')
-- on conflict (id) do update set data = excluded.data;


-- ═══════════ admin_password.sql ═══════════
-- Смена пароля аккаунта с сайта (вкладка «Администратор» → «Аккаунты и пароли»), без писем на почту.
-- Выполнить ОДИН раз: Supabase → SQL Editor → New query → вставить весь файл → Run. Повторный запуск безопасен.
-- Нужен уже выполненный admin_role.sql (таблица admins и функция is_admin).
--
-- Менять пароли может только администратор. Пароль другого администратора с сайта не меняется — только в Supabase.
-- После supabase/owner.sql пароли меняет только владелец (функция заменяется там).
-- Пароль хранится только «отпечатком» (bcrypt), как при обычной смене пароля; в историю сайта он не записывается.

create extension if not exists pgcrypto with schema extensions;

-- 1. Новый пароль аккаунту (по почте-логину). После смены все входы этого аккаунта на других компьютерах завершаются.
create or replace function public.admin_set_password(p_email text, p_password text) returns text
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
  me text := lower(coalesce(auth.jwt()->>'email', ''));
  uid uuid;
begin
  if not public.is_admin() then
    raise exception 'Менять пароли может только администратор';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Пароль — не короче 8 символов';
  end if;
  if e <> me and exists (select 1 from public.admins where id = e) then
    raise exception 'Пароль другого администратора меняется только в Supabase';
  end if;
  select id into uid from auth.users where lower(email) = e limit 1;
  if uid is null then
    raise exception 'Нет такого аккаунта: %', e;
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = uid;
  -- завершить входы этого аккаунта (кроме себя): старый «пропуск» перестаёт действовать
  if e <> me then
    begin
      delete from auth.sessions where user_id = uid;
    exception when others then null;
    end;
    begin
      delete from auth.refresh_tokens where user_id = uid::text;
    exception when others then null;
    end;
  end if;
  return 'ok';
end $$;
revoke all on function public.admin_set_password(text, text) from public, anon;
grant execute on function public.admin_set_password(text, text) to authenticated;

-- 2. Список аккаунтов (почта, когда создан, последний вход) — только администратору
create or replace function public.admin_users() returns table (email text, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_admin() then
    raise exception 'Только администратор';
  end if;
  return query select lower(u.email)::text, u.created_at, u.last_sign_in_at from auth.users u where u.email is not null order by 1;
end $$;
revoke all on function public.admin_users() from public, anon;
grant execute on function public.admin_users() to authenticated;


-- ═══════════ backups.sql ═══════════
-- Резервные копии при закрытии отчёта дня (все три городка, одна таблица).
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run. Нужен admin_role.sql (функции is_admin, camp_is_viewer).
--
-- Кнопка «Закрыть отчёт за …» сама сохраняет сюда копию базы городка (без истории — она хранится отдельно).
-- Одна копия на городок и день (повторное закрытие того же дня — заменяет её). Полная копия хранится 45 дней,
-- краткая сводка дня (stat: кто ночевал, места, заезды и выезды — для «Сводки» и «Койко-дней») — 400 дней.
-- Скрипт можно выполнять повторно (уже созданная таблица дополняется столбцом stat).
-- Записать копию может только «полный доступ» своего городка; скачать — только администратор
-- (вкладка «Администратор» → «Резервные копии»); удалить или изменить вручную с сайта — никто.

create table if not exists public.backups (
  id          text primary key,                  -- <городок>_<день>, например turan_2026-12-11
  camp        text not null check (camp in ('turan', 'permanent', 'kerege')),
  day         date not null,
  data        jsonb not null,
  stat        jsonb,
  size        integer,
  created_by  text not null default lower(coalesce(auth.jwt()->>'email', '')),
  updated_at  timestamptz not null default now()
);
alter table public.backups add column if not exists stat jsonb;
create index if not exists backups_camp_day on public.backups (camp, day desc);

alter table public.backups enable row level security;
drop policy if exists backups_sel on public.backups;
drop policy if exists backups_ins on public.backups;
drop policy if exists backups_upd on public.backups;
create policy backups_sel on public.backups for select to authenticated using (public.is_admin());
create policy backups_ins on public.backups for insert to authenticated
  with check (not public.camp_is_viewer(case camp when 'turan' then '' else camp || '_' end));
create policy backups_upd on public.backups for update to authenticated
  using (not public.camp_is_viewer(case camp when 'turan' then '' else camp || '_' end))
  with check (not public.camp_is_viewer(case camp when 'turan' then '' else camp || '_' end));
-- политики на удаление нет: удалить копию с сайта нельзя

-- автор и время ставит сама база; у копий старше 45 дней остаётся только сводка, старше 400 дней — удаляются
create or replace function public.backups_stamp() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- очистка старой копии (остаётся только сводка) — автор и время не меняются
  if tg_op = 'UPDATE' and new.data = '{}'::jsonb and old.data <> '{}'::jsonb then
    new.created_by := old.created_by; new.updated_at := old.updated_at; new.size := 0;
    return new;
  end if;
  new.created_by := lower(coalesce(auth.jwt()->>'email', new.created_by, ''));
  new.updated_at := now();
  new.size := octet_length(new.data::text);
  return new;
end $$;
drop trigger if exists backups_stamp on public.backups;
create trigger backups_stamp before insert or update on public.backups for each row execute function public.backups_stamp();

create or replace function public.backups_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.backups set data = '{}'::jsonb where camp = new.camp and day < new.day - 45 and data <> '{}'::jsonb;
  delete from public.backups where camp = new.camp and day < new.day - 400;
  return null;
end $$;
drop trigger if exists backups_trim on public.backups;
create trigger backups_trim after insert on public.backups for each row execute function public.backups_trim();

revoke all on public.backups from anon;
grant select, insert, update on public.backups to authenticated;


-- ═══════════ owner.sql ═══════════
-- Владелец системы — выше администратора. Отдельный кабинет владельца (owner.html): сервер, база, память,
-- данные всех трёх городков, пользователи, ошибки со всех компьютеров.
-- Выполнить ОДИН раз: Supabase → SQL Editor → New query → вставить весь файл → вписать свою почту в шаге 7 → Run.
-- Повторный запуск безопасен. Нужны уже выполненные admin_role.sql и admin_password.sql.
--
-- Владелец один (или несколько — по строке на почту). Кто владелец — видит только сам владелец:
-- остальные не могут даже прочитать таблицу owner. С сайта её не изменить никому — только здесь, в SQL Editor.

-- 1. Таблица владельца (id — почта маленькими буквами). Читать свою строку может только сам владелец.
create table if not exists public.owner (id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
alter table public.owner enable row level security;
drop policy if exists owner_read on public.owner;
create policy owner_read on public.owner for select to authenticated using (id = lower(coalesce(auth.jwt()->>'email', '')));
-- политик insert / update / delete нет — с сайта запись запрещена

-- 2. Вошедший — владелец?
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.owner where id = lower(coalesce(auth.jwt()->>'email', '')))
$$;
grant execute on function public.is_owner() to authenticated;

-- 3. Владелец — выше всех: везде, где нужен администратор, проходит и владелец
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_owner() or exists (select 1 from public.admins where id = lower(coalesce(auth.jwt()->>'email', '')))
$$;
grant execute on function public.is_admin() to authenticated;

-- Список администраторов меняет владелец (из кабинета); остальные — по-прежнему только читают
drop policy if exists admins_owner_ins on public.admins;
drop policy if exists admins_owner_upd on public.admins;
drop policy if exists admins_owner_del on public.admins;
create policy admins_owner_ins on public.admins for insert to authenticated with check (public.is_owner());
create policy admins_owner_upd on public.admins for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy admins_owner_del on public.admins for delete to authenticated using (public.is_owner());

-- 4. Пароли с сайта меняет только владелец (администратор — нет). Пароль другого владельца — только он сам.
create or replace function public.admin_set_password(p_email text, p_password text) returns text
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  e text := lower(trim(coalesce(p_email, '')));
  me text := lower(coalesce(auth.jwt()->>'email', ''));
  uid uuid;
begin
  if not public.is_owner() then
    raise exception 'Пароли меняет только владелец';
  end if;
  if length(coalesce(p_password, '')) < 8 then
    raise exception 'Пароль — не короче 8 символов';
  end if;
  if e <> me and exists (select 1 from public.owner where id = e) then
    raise exception 'Пароль владельца меняется только им самим';
  end if;
  select id into uid from auth.users where lower(email) = e limit 1;
  if uid is null then
    raise exception 'Нет такого аккаунта: %', e;
  end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = uid;
  if e <> me then
    begin
      delete from auth.sessions where user_id = uid;
    exception when others then null;
    end;
    begin
      delete from auth.refresh_tokens where user_id = uid::text;
    exception when others then null;
    end;
  end if;
  return 'ok';
end $$;
revoke all on function public.admin_set_password(text, text) from public, anon;
grant execute on function public.admin_set_password(text, text) to authenticated;

-- 5. Журнал ошибок со всех компьютеров: пишет любой вошедший (сайт сам), читает и очищает только владелец
create table if not exists public.errlog (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  email       text not null default lower(coalesce(auth.jwt()->>'email', '')),
  camp        text,
  page        text,
  kind        text,
  msg         text check (length(msg) <= 500),
  src         text check (length(src) <= 200),
  n           integer not null default 1,
  ua          text check (length(ua) <= 300)
);
create index if not exists errlog_at on public.errlog (at desc);
alter table public.errlog enable row level security;
drop policy if exists errlog_ins on public.errlog;
drop policy if exists errlog_sel on public.errlog;
drop policy if exists errlog_del on public.errlog;
create policy errlog_ins on public.errlog for insert to authenticated with check (email = lower(coalesce(auth.jwt()->>'email', '')));
create policy errlog_sel on public.errlog for select to authenticated using (public.is_owner());
create policy errlog_del on public.errlog for delete to authenticated using (public.is_owner());
-- старше 30 дней удаляются при каждой новой записи
create or replace function public.errlog_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.errlog where at < now() - interval '30 days';
  return null;
end $$;
drop trigger if exists errlog_trim on public.errlog;
create trigger errlog_trim after insert on public.errlog for each statement execute function public.errlog_trim();

-- 6. Состояние сервера для кабинета: размер базы, таблицы, аккаунты, подключения — только владельцу
create or replace function public.owner_stats() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare r jsonb;
begin
  if not public.is_owner() then
    raise exception 'Только владелец';
  end if;
  select jsonb_build_object(
    'db_size', pg_database_size(current_database()),
    'pg', split_part(version(), ',', 1),
    'conn', (select count(*) from pg_stat_activity where datname = current_database()),
    'conn_max', current_setting('max_connections')::int,
    'tables', (select coalesce(jsonb_agg(jsonb_build_object('t', c.relname, 'size', pg_total_relation_size(c.oid), 'rows', greatest(c.reltuples, 0)::bigint) order by pg_total_relation_size(c.oid) desc), '[]'::jsonb)
               from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'),
    'users', (select coalesce(jsonb_agg(jsonb_build_object('e', lower(u.email), 'created', u.created_at, 'last', u.last_sign_in_at) order by u.last_sign_in_at desc nulls last), '[]'::jsonb)
              from auth.users u where u.email is not null),
    'at', now()
  ) into r;
  return r;
end $$;
revoke all on function public.owner_stats() from public, anon;
grant execute on function public.owner_stats() to authenticated;

-- 6а. Сервер изнутри (вкладка «Сервер» кабинета): база, таблицы, индексы, запросы, подключения, настройки,
-- безопасность (RLS), realtime, хранилище файлов, медленные запросы. Каждый раздел отдельно: если какой-то
-- недоступен на тарифе — остальные всё равно приходят. Только владельцу.
create or replace function public.owner_server() returns jsonb
language plpgsql security definer set search_path = public, auth, storage, extensions as $$
declare r jsonb := '{}'::jsonb; x jsonb;
begin
  if not public.is_owner() then raise exception 'Только владелец'; end if;
  begin
    select jsonb_build_object('db', current_database(), 'size', pg_database_size(current_database()), 'ver', version(),
      'start', pg_postmaster_start_time(), 'now', now(), 'tz', current_setting('TimeZone'),
      'xid_age', (select age(datfrozenxid) from pg_database where datname = current_database())) into x;
    r := r || jsonb_build_object('db', x);
  exception when others then r := r || jsonb_build_object('db_err', sqlerrm); end;
  begin
    select to_jsonb(d) - 'datid' - 'datname' into x from pg_stat_database d where datname = current_database();
    r := r || jsonb_build_object('dbstat', x);
  exception when others then r := r || jsonb_build_object('dbstat_err', sqlerrm); end;
  begin
    select coalesce(jsonb_agg(jsonb_build_object('t', c.relname, 'total', pg_total_relation_size(c.oid), 'table', pg_relation_size(c.oid),
        'idx', pg_indexes_size(c.oid), 'live', s.n_live_tup, 'dead', s.n_dead_tup, 'seq', s.seq_scan, 'iscan', s.idx_scan,
        'ins', s.n_tup_ins, 'upd', s.n_tup_upd, 'del', s.n_tup_del, 'vac', greatest(s.last_vacuum, s.last_autovacuum),
        'an', greatest(s.last_analyze, s.last_autoanalyze), 'rls', c.relrowsecurity,
        'pol', (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname),
        'rt', exists (select 1 from pg_publication_tables pt where pt.pubname = 'supabase_realtime' and pt.schemaname = 'public' and pt.tablename = c.relname))
        order by pg_total_relation_size(c.oid) desc), '[]'::jsonb)
      into x from pg_class c join pg_namespace n on n.oid = c.relnamespace left join pg_stat_user_tables s on s.relid = c.oid
      where n.nspname = 'public' and c.relkind = 'r';
    r := r || jsonb_build_object('tables', x);
  exception when others then r := r || jsonb_build_object('tables_err', sqlerrm); end;
  begin
    select coalesce(jsonb_agg(jsonb_build_object('i', s.indexrelname, 't', s.relname, 'size', pg_relation_size(s.indexrelid), 'scans', s.idx_scan) order by pg_relation_size(s.indexrelid) desc), '[]'::jsonb)
      into x from pg_stat_user_indexes s where s.schemaname = 'public';
    r := r || jsonb_build_object('indexes', x);
  exception when others then r := r || jsonb_build_object('indexes_err', sqlerrm); end;
  begin
    select coalesce(jsonb_agg(jsonb_build_object('pid', a.pid, 'user', a.usename, 'app', a.application_name, 'state', a.state,
        'since', coalesce(a.query_start, a.backend_start), 'wait', a.wait_event_type, 'q', left(a.query, 300), 'backend', a.backend_type) order by a.query_start nulls last), '[]'::jsonb)
      into x from pg_stat_activity a where a.datname = current_database() and a.pid <> pg_backend_pid();
    r := r || jsonb_build_object('activity', x, 'locks_wait', (select count(*) from pg_locks where not granted),
      'conn_max', current_setting('max_connections')::int);
  exception when others then r := r || jsonb_build_object('activity_err', sqlerrm); end;
  begin
    select coalesce(jsonb_agg(jsonb_build_object('n', name, 'v', setting, 'u', unit)), '[]'::jsonb) into x from pg_settings
      where name in ('max_connections', 'shared_buffers', 'work_mem', 'maintenance_work_mem', 'effective_cache_size', 'statement_timeout',
        'idle_in_transaction_session_timeout', 'max_wal_size', 'autovacuum', 'TimeZone', 'server_version', 'ssl');
    r := r || jsonb_build_object('settings', x);
  exception when others then r := r || jsonb_build_object('settings_err', sqlerrm); end;
  begin
    select coalesce(jsonb_agg(jsonb_build_object('n', extname, 'v', extversion) order by extname), '[]'::jsonb) into x from pg_extension;
    r := r || jsonb_build_object('ext', x);
  exception when others then null; end;
  begin
    select coalesce(jsonb_agg(jsonb_build_object('n', p.proname, 'def', p.prosecdef) order by p.proname), '[]'::jsonb) into x
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public';
    r := r || jsonb_build_object('funcs', x);
    select coalesce(jsonb_agg(jsonb_build_object('n', t.tgname, 't', c.relname) order by c.relname), '[]'::jsonb) into x
      from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and not t.tgisinternal;
    r := r || jsonb_build_object('triggers', x);
  exception when others then null; end;
  begin
    execute $q$select coalesce(jsonb_agg(jsonb_build_object('b', bucket_id, 'n', n, 'size', sz)), '[]'::jsonb) from
      (select bucket_id, count(*) n, sum(coalesce((metadata->>'size')::bigint, 0)) sz from storage.objects group by bucket_id) s$q$ into x;
    r := r || jsonb_build_object('storage', x);
  exception when others then r := r || jsonb_build_object('storage', '[]'::jsonb); end;
  begin
    execute $q$select coalesce(jsonb_agg(jsonb_build_object('q', left(query, 300), 'calls', calls, 'ms', round(total_exec_time::numeric, 1),
        'mean', round(mean_exec_time::numeric, 2), 'rows', rows) order by total_exec_time desc), '[]'::jsonb)
      from (select * from extensions.pg_stat_statements where dbid = (select oid from pg_database where datname = current_database())
        order by total_exec_time desc limit 15) s$q$ into x;
    r := r || jsonb_build_object('slow', x);
  exception when others then r := r || jsonb_build_object('slow_err', sqlerrm); end;
  begin
    execute $q$select coalesce(jsonb_agg(jsonb_build_object('e', lower(u.email), 'created', s.created_at, 'upd', coalesce(to_jsonb(s)->>'refreshed_at', s.updated_at::text),
        'ua', to_jsonb(s)->>'user_agent', 'ip', to_jsonb(s)->>'ip') order by coalesce(to_jsonb(s)->>'refreshed_at', s.updated_at::text) desc), '[]'::jsonb)
      from auth.sessions s join auth.users u on u.id = s.user_id$q$ into x;
    r := r || jsonb_build_object('sessions', x);
  exception when others then r := r || jsonb_build_object('sessions_err', sqlerrm); end;
  begin
    select coalesce(jsonb_agg(jsonb_build_object('e', lower(email), 'until', banned_until)), '[]'::jsonb) into x from auth.users where banned_until > now();
    r := r || jsonb_build_object('banned', x);
  exception when others then null; end;
  return r;
end $$;
revoke all on function public.owner_server() from public, anon;
grant execute on function public.owner_server() to authenticated;

-- 6б. Управление аккаунтами: завершить все входы, заблокировать / разблокировать. Владельца — нельзя.
create or replace function public.owner_kick(p_email text) returns integer
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid; n integer := 0; e text := lower(trim(coalesce(p_email, '')));
begin
  if not public.is_owner() then raise exception 'Только владелец'; end if;
  if exists (select 1 from public.owner where id = e) then raise exception 'Входы владельца так не завершаются'; end if;
  select id into uid from auth.users where lower(email) = e limit 1;
  if uid is null then raise exception 'Нет такого аккаунта: %', e; end if;
  delete from auth.sessions where user_id = uid; get diagnostics n = row_count;
  begin delete from auth.refresh_tokens where user_id = uid::text; exception when others then null; end;
  return n;
end $$;
create or replace function public.owner_ban(p_email text, p_days integer) returns text
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid; e text := lower(trim(coalesce(p_email, '')));
begin
  if not public.is_owner() then raise exception 'Только владелец'; end if;
  if exists (select 1 from public.owner where id = e) then raise exception 'Владельца заблокировать нельзя'; end if;
  select id into uid from auth.users where lower(email) = e limit 1;
  if uid is null then raise exception 'Нет такого аккаунта: %', e; end if;
  if coalesce(p_days, 0) <= 0 then
    update auth.users set banned_until = null where id = uid;
    return 'unbanned';
  end if;
  update auth.users set banned_until = now() + make_interval(days => p_days) where id = uid;
  delete from auth.sessions where user_id = uid;
  begin delete from auth.refresh_tokens where user_id = uid::text; exception when others then null; end;
  return 'banned';
end $$;
revoke all on function public.owner_kick(text) from public, anon;
revoke all on function public.owner_ban(text, integer) from public, anon;
grant execute on function public.owner_kick(text) to authenticated;
grant execute on function public.owner_ban(text, integer) to authenticated;

-- 6в. Объявление для всех пользователей (полоса вверху сайта во всех городках). Читают все, меняет только владелец.
create table if not exists public.sys (id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now());
alter table public.sys enable row level security;
drop policy if exists sys_read on public.sys;
drop policy if exists sys_ins on public.sys;
drop policy if exists sys_upd on public.sys;
drop policy if exists sys_del on public.sys;
create policy sys_read on public.sys for select to authenticated using (true);
create policy sys_ins on public.sys for insert to authenticated with check (public.is_owner());
create policy sys_upd on public.sys for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy sys_del on public.sys for delete to authenticated using (public.is_owner());

-- 7. Назначить владельца: впишите почту, с которой входите на сайт (маленькими буквами), и имя
-- insert into public.owner (id, data) values ('ВАША_ПОЧТА@example.com', '{"name": "Владелец"}')
-- on conflict (id) do update set data = excluded.data;
