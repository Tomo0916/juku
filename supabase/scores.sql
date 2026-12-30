-- 成績アップ（定期テストの 目標 → 当日の手ごたえ → 結果 → 次の対策）。案B：紙に書いたあと、生徒が要点だけ入力する。
-- Supabase の SQL Editor に貼り付けて Run（何度実行しても大丈夫）。schema.sql と members.sql を先に実行しておくこと。
-- 生徒は自分のシートだけを関数経由で読み書きする。テーブルを直接読む・書く権限は渡さない。

create table if not exists public.score_tests (
  id bigserial primary key,
  name text not null,                 -- 例：2学期 期末テスト
  test_date date,
  created_at timestamptz not null default now()
);

create table if not exists public.score_sheets (
  test_id bigint not null references public.score_tests (id) on delete cascade,
  user_id uuid not null,
  email text not null,
  target jsonb not null default '{}'::jsonb,      -- ① 目標点 {"数学": 80, …}
  predicted jsonb not null default '{}'::jsonb,   -- ② 予想点
  feel text not null default '',                  -- ② 手ごたえ（◎○△×）
  actual jsonb not null default '{}'::jsonb,      -- ③ 結果
  causes jsonb not null default '{}'::jsonb,      -- ③ ミスの原因の数 {"calc": 2, …}
  keep_text text not null default '',             -- ④ 続けること
  change_text text not null default '',           -- ④ 変えること
  practice_text text not null default '',         -- ④ 塾で練習したいこと
  next_goal int,                                  -- ④ 次の目標（5教科の合計）
  paper jsonb not null default '{}'::jsonb,       -- 先生が紙の提出をチェック {"1": true, …}
  teacher_comment text not null default '',
  updated_at timestamptz not null default now(),
  primary key (test_id, user_id)
);

alter table public.score_tests enable row level security;
alter table public.score_sheets enable row level security;
revoke all on public.score_tests from anon, authenticated;
revoke all on public.score_sheets from anon, authenticated;

-- 点数の表（教科名 → 0〜100 の整数）だけを残す
create or replace function public.score_clean_points(p jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(k, least(100, greatest(0, (v #>> '{}')::numeric))::int), '{}'::jsonb)
  from jsonb_each(coalesce(p, '{}'::jsonb)) as e(k, v)
  where k in ('国語', '社会', '数学', '理科', '英語') and jsonb_typeof(v) = 'number';
$$;

-- ミスの原因（決まった6つ → 0〜99 の整数）だけを残す
create or replace function public.score_clean_causes(p jsonb)
returns jsonb language sql immutable set search_path = public as $$
  select coalesce(jsonb_object_agg(k, least(99, greatest(0, (v #>> '{}')::numeric))::int), '{}'::jsonb)
  from jsonb_each(coalesce(p, '{}'::jsonb)) as e(k, v)
  where k in ('calc', 'read', 'memory', 'method', 'time', 'check') and jsonb_typeof(v) = 'number';
$$;

-- 生徒：テストの一覧と、自分のシート
create or replace function public.score_my_sheets()
returns table (test_id bigint, name text, test_date date, target jsonb, predicted jsonb, feel text, actual jsonb, causes jsonb,
  keep_text text, change_text text, practice_text text, next_goal int, paper jsonb, teacher_comment text, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  return query
    select t.id, t.name, t.test_date, s.target, s.predicted, s.feel, s.actual, s.causes,
      s.keep_text, s.change_text, s.practice_text, s.next_goal, s.paper, s.teacher_comment, s.updated_at
    from public.score_tests t
    left join public.score_sheets s on s.test_id = t.id and s.user_id = auth.uid()
    order by t.test_date desc nulls last, t.id desc
    limit 50;
end $$;

-- 生徒：自分のシートを保存する（先生のコメントと紙のチェックは変えられない）
create or replace function public.score_sheet_save(p_test_id bigint, p_target jsonb, p_predicted jsonb, p_feel text, p_actual jsonb, p_causes jsonb,
  p_keep text, p_change text, p_practice text, p_next_goal int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  if not exists (select 1 from public.score_tests where id = p_test_id) then raise exception 'テストがありません'; end if;
  insert into public.score_sheets as s (test_id, user_id, email, target, predicted, feel, actual, causes, keep_text, change_text, practice_text, next_goal, updated_at)
  values (p_test_id, auth.uid(), lower(auth.jwt() ->> 'email'),
    public.score_clean_points(p_target), public.score_clean_points(p_predicted), left(coalesce(p_feel, ''), 4),
    public.score_clean_points(p_actual), public.score_clean_causes(p_causes),
    left(coalesce(p_keep, ''), 400), left(coalesce(p_change, ''), 400), left(coalesce(p_practice, ''), 400),
    case when p_next_goal between 0 and 500 then p_next_goal end, now())
  on conflict (test_id, user_id) do update set
    target = excluded.target, predicted = excluded.predicted, feel = excluded.feel, actual = excluded.actual, causes = excluded.causes,
    keep_text = excluded.keep_text, change_text = excluded.change_text, practice_text = excluded.practice_text,
    next_goal = excluded.next_goal, email = excluded.email, updated_at = now();
end $$;

-- 先生：テストを作る・名前と日付を直す（p_id が null なら新しく作る）
create or replace function public.admin_score_test_save(p_id bigint, p_name text, p_date date)
returns bigint language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'テスト名を入れてください'; end if;
  if p_id is null then
    insert into public.score_tests (name, test_date) values (left(trim(p_name), 60), p_date) returning id into v_id;
  else
    update public.score_tests set name = left(trim(p_name), 60), test_date = p_date where id = p_id returning id into v_id;
  end if;
  return v_id;
end $$;

-- 先生：まだだれも書いていないテストだけ消せる（生徒の記録は消さない）
create or replace function public.admin_score_test_delete(p_id bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  if exists (select 1 from public.score_sheets where test_id = p_id) then raise exception 'もう記入した生徒がいるので消せません'; end if;
  delete from public.score_tests where id = p_id;
end $$;

-- 先生：テスト一覧
create or replace function public.admin_score_tests()
returns table (id bigint, name text, test_date date, sheets bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  return query
    select t.id, t.name, t.test_date, (select count(*) from public.score_sheets s where s.test_id = t.id)
    from public.score_tests t order by t.test_date desc nulls last, t.id desc limit 50;
end $$;

-- 先生：1つのテストの全員分（メンバー全員。まだ書いていない生徒も出す）
create or replace function public.admin_score_sheets(p_test_id bigint)
returns table (email text, user_id uuid, target jsonb, predicted jsonb, feel text, actual jsonb, causes jsonb,
  keep_text text, change_text text, practice_text text, next_goal int, paper jsonb, teacher_comment text, updated_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  return query
    select lower(a.email), u.id, s.target, s.predicted, s.feel, s.actual, s.causes,
      s.keep_text, s.change_text, s.practice_text, s.next_goal, s.paper, s.teacher_comment, s.updated_at
    from public.allowed_users a
    left join auth.users u on lower(u.email) = lower(a.email)
    left join public.score_sheets s on s.test_id = p_test_id and s.user_id = u.id
    where not a.is_admin
    order by lower(a.email);
end $$;

-- 先生：コメントと紙の提出チェック（まだ書いていない生徒でも、行を作って残せる）
create or replace function public.admin_score_comment(p_test_id bigint, p_user_id uuid, p_comment text, p_paper jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_email text;
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  select lower(email) into v_email from auth.users where id = p_user_id;
  if v_email is null then raise exception '生徒が見つかりません'; end if;
  insert into public.score_sheets as s (test_id, user_id, email, paper, teacher_comment)
  values (p_test_id, p_user_id, v_email, coalesce(p_paper, '{}'::jsonb), left(coalesce(p_comment, ''), 600))
  on conflict (test_id, user_id) do update set paper = coalesce(p_paper, s.paper), teacher_comment = left(coalesce(p_comment, ''), 600);
end $$;

revoke all on function public.score_clean_points(jsonb) from public, anon;
revoke all on function public.score_clean_causes(jsonb) from public, anon;
revoke all on function public.score_my_sheets() from public, anon;
revoke all on function public.score_sheet_save(bigint, jsonb, jsonb, text, jsonb, jsonb, text, text, text, int) from public, anon;
revoke all on function public.admin_score_test_save(bigint, text, date) from public, anon;
revoke all on function public.admin_score_test_delete(bigint) from public, anon;
revoke all on function public.admin_score_tests() from public, anon;
revoke all on function public.admin_score_sheets(bigint) from public, anon;
revoke all on function public.admin_score_comment(bigint, uuid, text, jsonb) from public, anon;
grant execute on function public.score_my_sheets() to authenticated;
grant execute on function public.score_sheet_save(bigint, jsonb, jsonb, text, jsonb, jsonb, text, text, text, int) to authenticated;
grant execute on function public.admin_score_test_save(bigint, text, date) to authenticated;
grant execute on function public.admin_score_test_delete(bigint) to authenticated;
grant execute on function public.admin_score_tests() to authenticated;
grant execute on function public.admin_score_sheets(bigint) to authenticated;
grant execute on function public.admin_score_comment(bigint, uuid, text, jsonb) to authenticated;
