-- バトル（英語・数学・社会。社会は word_ids に地方の番号を入れる。先生が開き、ログインしている生徒が参加して、時間内に点数をきそう）
-- Supabase の SQL Editor に貼り付けて Run（何度実行しても大丈夫）。schema.sql と members.sql を先に実行しておくこと。
-- テーブルは直接は読み書きできず、下の関数だけを通して使う。

create table if not exists public.battles (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'ready' check (status in ('ready', 'run', 'closed')),
  mode text not null default 'team' check (mode in ('team', 'solo')),
  teams int not null default 2 check (teams between 2 and 6),
  word_ids int[] not null,
  kinds text[] not null,
  sec int not null check (sec between 30 and 1800),
  hide_last boolean not null default true,
  title text,
  start_at timestamptz,
  end_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.battles enable row level security;
-- 教科（english / math）。あとから足した列
alter table public.battles add column if not exists subject text not null default 'english';

create table if not exists public.battle_players (
  battle_id uuid not null references public.battles (id) on delete cascade,
  user_id uuid not null,
  email text not null,
  team int not null default 0,
  score int not null default 0,
  answered int not null default 0,
  correct int not null default 0,
  streak int not null default 0,
  best_streak int not null default 0,
  joined_at timestamptz not null default now(),
  primary key (battle_id, user_id)
);
alter table public.battle_players enable row level security;
-- ゲーム要素（あとから足した列）
alter table public.battles add column if not exists fun boolean not null default true;
alter table public.battles add column if not exists handicap boolean not null default false;
alter table public.battles add column if not exists finalized boolean not null default false;
-- 生徒同士の対戦ルーム：owner（作った生徒）と合言葉。先生のバトルは owner が null
alter table public.battles add column if not exists owner uuid;
alter table public.battles add column if not exists code text;
-- 一問一答の単元（社会の世界地理・歴史、理科、国語）
alter table public.battles add column if not exists units text[] not null default '{}';
alter table public.battle_players add column if not exists shields int not null default 0;
alter table public.battle_players add column if not exists mult numeric not null default 1;
alter table public.battle_players add column if not exists half_score int;
alter table public.battle_players add column if not exists lucky int not null default 0;
-- 表彰を増やすための記録（ラストスパート・シールド・一番乗り・1問の最高点・種類ごとの正解数）
alter table public.battle_players add column if not exists last_pts int not null default 0;
alter table public.battle_players add column if not exists shield_saves int not null default 0;
alter table public.battle_players add column if not exists first_at timestamptz;
alter table public.battle_players add column if not exists max_add int not null default 0;
alter table public.battle_players add column if not exists kind_correct jsonb not null default '{}'::jsonb;

-- ===== ボス戦・演出・先生の画面（SQLアプリのバトルに合わせて） =====
alter table public.battles drop constraint if exists battles_mode_check;
alter table public.battles add constraint battles_mode_check check (mode in ('team', 'solo', 'raid'));
alter table public.battles add column if not exists boss text not null default 'cpu';      -- cpu / teacher
alter table public.battles add column if not exists level text not null default 'normal';  -- easy / normal / hard
alter table public.battles add column if not exists skin text;                             -- ボスの姿
alter table public.battles add column if not exists gim boolean not null default true;     -- 仕掛け（弱点・怒り・必殺技）
alter table public.battles add column if not exists acts jsonb not null default '[]'::jsonb; -- 先生の技 [{k, at(ミリ秒), v}]
alter table public.battles add column if not exists boss_hp int;                           -- ボスの最大HP（スタート時に決める）
alter table public.battles add column if not exists raid jsonb;                            -- 決着 {win, at, last}
alter table public.battles add column if not exists feed jsonb not null default '[]'::jsonb; -- みんなの活躍（最近の正解 8 件）
alter table public.battle_players add column if not exists last_at timestamptz;            -- 最後に答えた時刻
alter table public.battle_players add column if not exists kind_n jsonb not null default '{}'::jsonb; -- 種類ごとの解いた数
alter table public.battle_players add column if not exists is_teacher boolean not null default false;  -- 先生も解く

-- 1問ごとの記録（ボス戦の計算・振り返り・先生の画面）
create table if not exists public.battle_log (
  id bigint generated always as identity primary key,
  battle_id uuid not null references public.battles (id) on delete cascade,
  user_id uuid not null,
  at timestamptz not null default now(),
  kind text not null,
  ok boolean not null,
  add int not null default 0,
  q text,
  a text
);
alter table public.battle_log enable row level security;
create index if not exists battle_log_battle on public.battle_log (battle_id, at);

-- ===== SQLアプリのクイズバトルのルール（2026-12-07） =====
-- pick：生徒が問題の種類を選ぶ（false＝今までどおり自動でまぜる）
-- bonus：{"ch": 分野の倍率, "speed": スピード, "streak": 連続正解（3連続+5・5連続+10）, "last": ラスト1分×2}
alter table public.battles add column if not exists pick boolean not null default false;
alter table public.battles add column if not exists bonus jsonb not null default '{}'::jsonb;
alter table public.battles add column if not exists last_from timestamptz; -- ラスト1分の始まり（予定の終わり − 1分。のばしても動かない）
alter table public.battle_log add column if not exists ms int;                 -- 問題が出てから答えるまで（ミリ秒）
alter table public.battle_log add column if not exists skip boolean not null default false; -- 飛ばした
alter table public.battle_log add column if not exists ans text;               -- 生徒の答え（振り返り・まちがいの例）
-- 結果を生徒に見せたか（false のあいだ、生徒は自分の点数だけ。先生が「結果を生徒に見せる」で true）
alter table public.battles add column if not exists published boolean not null default true;
-- ボス戦の仕掛けの今の様子 {minion: {hp, max, at}, summons: 呼んだ回数, mdown: 倒した手下の数, hero_used: [使ったヒーロー指名の at]}
alter table public.battles add column if not exists rx jsonb not null default '{}'::jsonb;
-- ボスへのダメージ（ボス戦だけ。手下・防御で点数と変わる。null のときは add）
alter table public.battle_log add column if not exists dmg int;

-- 分野の倍率（むずかしい種類ほど高い）
create or replace function public.battle_kind_mul(p_kind text)
returns numeric language sql immutable as $$
  select case
    when p_kind in ('prob', 'pcond', 'preason', 'pcorr') then 1.5
    when p_kind in ('spell', 'eq', 'signed', 'frac', 'expr', 'listen', 'gfact', 'qa') then 1.2
    else 1 end::numeric;
$$;
-- スピードの基準（この時間で 0、すぐ答えるほど点数の半分まで）
create or replace function public.battle_speed_ref(p_kind text)
returns int language sql immutable as $$
  select case
    when p_kind in ('pcond', 'preason', 'pcorr', 'prob') then 40000
    when p_kind in ('spell', 'eq', 'frac', 'expr', 'qa', 'gfact') then 25000
    when p_kind in ('kuku') then 8000
    else 15000 end;
$$;

-- 強さ（ハンデ用）。教科ごと。1000 がふつう
create table if not exists public.ratings (
  user_id uuid not null,
  subject text not null,
  rating numeric not null default 1000,
  games int not null default 0,
  primary key (user_id, subject)
);
alter table public.ratings enable row level security;

-- アバター・称号（見た目だけ。全教科で共通）
create table if not exists public.profiles (
  user_id uuid primary key,
  avatar text,
  title text,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- 確認テストの合格（Lv と教科ごとの装備になる）
create table if not exists public.unit_passes (
  user_id uuid not null,
  unit text not null,
  best int not null default 0,
  passed_at timestamptz not null default now(),
  primary key (user_id, unit)
);
alter table public.unit_passes enable row level security;

-- バトルの表彰（トロフィー）
create table if not exists public.battle_awards (
  battle_id uuid not null references public.battles (id) on delete cascade,
  key text not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (battle_id, key)
);
alter table public.battle_awards enable row level security;
create index if not exists battle_awards_user on public.battle_awards (user_id);
-- 同率1位は全員表彰する（2026-12-07）：同じ賞を何人でも持てるように、主キーに user_id を入れる
do $$
begin
  if exists (select 1 from pg_constraint c where c.conrelid = 'public.battle_awards'::regclass and c.contype = 'p' and array_length(c.conkey, 1) = 2) then
    alter table public.battle_awards drop constraint battle_awards_pkey;
    alter table public.battle_awards add primary key (battle_id, key, user_id);
  end if;
end $$;

-- 問題の種類ごとの点数
create or replace function public.battle_points(p_kind text)
returns int language sql immutable as $$
  select case p_kind
    -- 英語
    when 'en2ja' then 10 when 'listen' then 15 when 'ja2en' then 15 when 'spell' then 30
    -- 数学（計算）
    when 'kuku' then 10 when 'addsub' then 15 when 'muldiv' then 20 when 'signed' then 20
    when 'eq' then 20 when 'frac' then 20 when 'expr' then 20 when 'prob' then 25
    -- 数学（証明）
    when 'pcond' then 20 when 'preason' then 20 when 'pcorr' then 15
    -- 社会（日本地理）
    when 'gpref' then 15 when 'gcap' then 15 when 'gfact' then 20
    -- 一問一答（社会・理科・国語）
    when 'qa' then 15
    else 0 end;
$$;

-- いまの段階：ready（参加受付）／countdown（開始前の数秒）／run／done（時間切れ）／closed
create or replace function public.battle_phase(b public.battles)
returns text language sql stable as $$
  select case
    when b.status = 'closed' then 'closed'
    when b.status = 'ready' then 'ready'
    when now() < b.start_at then 'countdown'
    when now() < b.end_at then 'run'
    else 'done' end;
$$;

-- ===== ボス戦の計算（サーバーが正しい答えを持つ。生徒も先生も同じ結果を見る） =====
-- 強さごとの数：ボスのふつうの攻撃・HPの係数
create or replace function public.raid_atk(p_level text)
returns numeric language sql immutable as $$
  select case p_level when 'easy' then 4 when 'hard' then 8 else 6 end::numeric;
$$;
create or replace function public.raid_target(p_level text)
returns numeric language sql immutable as $$
  select case p_level when 'easy' then 0.8 when 'hard' then 1.1 else 0.95 end::numeric;
$$;

-- その時刻の弱点（問題の種類）。1分ごとに変わる。先生の「弱点チェンジ」は60秒
create or replace function public.raid_weak(b public.battles, t timestamptz)
returns text language plpgsql stable as $$
declare
  n int := coalesce(array_length(b.kinds, 1), 0);
  m int;
  i int;
  j int;
  a jsonb;
begin
  if not b.gim or n < 2 or b.start_at is null or t < b.start_at then return null; end if;
  select x into a from jsonb_array_elements(b.acts) x
  where x ->> 'k' = 'weak' and (x ->> 'at')::bigint <= extract(epoch from t) * 1000 and (x ->> 'at')::bigint + 60000 > extract(epoch from t) * 1000
  order by (x ->> 'at')::bigint desc limit 1;
  if a is not null and (a ->> 'v') = any (b.kinds) then return a ->> 'v'; end if;
  m := floor(extract(epoch from (t - b.start_at)) / 60)::int;
  i := abs(hashtext(b.id::text || ':' || m)) % n;
  if m > 0 then
    j := abs(hashtext(b.id::text || ':' || (m - 1))) % n;
    if i = j then i := (i + 1) % n; end if;
  end if;
  return b.kinds[i + 1];
end $$;

-- 封印（その種類は20秒間、答えても点が入らない）。先生の封印、CPU のボスは45秒から90秒ごと（弱点の種類は封印しない）
create or replace function public.raid_seal(b public.battles, t timestamptz)
returns jsonb language plpgsql stable as $$
declare
  n int := coalesce(array_length(b.kinds, 1), 0);
  tm bigint := (extract(epoch from t) * 1000)::bigint;
  a jsonb;
  s numeric;
  k int;
  f timestamptz;
  v text;
begin
  if not b.gim or n < 3 or b.start_at is null or t < b.start_at then return null; end if;
  select x into a from jsonb_array_elements(b.acts) x
  where x ->> 'k' = 'seal' and (x ->> 'at')::bigint <= tm and (x ->> 'at')::bigint + 20000 > tm
  order by (x ->> 'at')::bigint desc limit 1;
  if a is not null and (a ->> 'v') = any (b.kinds) then return jsonb_build_object('k', a ->> 'v', 'until', (a ->> 'at')::bigint + 20000); end if;
  if b.boss = 'teacher' then return null; end if;
  s := extract(epoch from (t - b.start_at)) - 45;
  if s < 0 then return null; end if;
  k := floor(s / 90)::int;
  f := b.start_at + make_interval(secs => 45 + k * 90);
  if t >= f + interval '20 seconds' then return null; end if;
  v := b.kinds[abs(hashtext(b.id::text || ':seal:' || k)) % n + 1];
  if v = public.raid_weak(b, f) then v := b.kinds[array_position(b.kinds, v) % n + 1]; end if;
  return jsonb_build_object('k', v, 'until', (extract(epoch from (f + interval '20 seconds')) * 1000)::bigint);
end $$;

-- ヒーロー指名（先生）：その生徒の30秒以内の次の正解は3倍。{u, at, until} か null
create or replace function public.raid_hero(b public.battles, t timestamptz)
returns jsonb language plpgsql stable as $$
declare
  tm bigint := (extract(epoch from t) * 1000)::bigint;
  a jsonb;
begin
  if not b.gim then return null; end if;
  select x into a from jsonb_array_elements(b.acts) x
  where x ->> 'k' = 'hero' and (x ->> 'at')::bigint <= tm and (x ->> 'at')::bigint + 30000 > tm
  order by (x ->> 'at')::bigint desc limit 1;
  if a is null or coalesce(b.rx -> 'hero_used', '[]'::jsonb) @> jsonb_build_array((a ->> 'at')::bigint) then return null; end if;
  return jsonb_build_object('u', a ->> 'v', 'at', (a ->> 'at')::bigint, 'until', (a ->> 'at')::bigint + 30000);
end $$;

-- 先生がボスのときの技の「エネルギー」（先生も解いているときだけ）：先生の点数 − 使った技
create or replace function public.raid_cost(p_k text)
returns int language sql immutable as $$
  select case p_k when 'atk' then 20 when 'big' then 60 when 'heal' then 30 when 'guard' then 30 when 'weak' then 20
    when 'seal' then 30 when 'summon' then 40 when 'hero' then 30 else 0 end;
$$;
create or replace function public.raid_energy(b public.battles)
returns int language sql stable as $$
  select case when b.boss = 'teacher' and exists (select 1 from public.battle_players where battle_id = b.id and is_teacher) then
    greatest(0, (select coalesce(sum(score), 0) from public.battle_players where battle_id = b.id and is_teacher)::int
      - (select coalesce(sum(public.raid_cost(x ->> 'k')), 0) from jsonb_array_elements(b.acts) x)::int) end;
$$;

-- ボス戦の今の様子
create or replace function public.raid_state(b public.battles)
returns jsonb language plpgsql stable as $$
declare
  t timestamptz;
  n int;
  v_max numeric;
  v_dmg numeric;
  party numeric := 100;
  v_wrong int;
  at_k timestamptz;
  k int := 0;
  base numeric := public.raid_atk(b.level);
  hit numeric;
  big boolean;
  flinch boolean;
  rage_at timestamptz;
  atks jsonb := '[]'::jsonb;
  a jsonb;
  a_at timestamptz;
  guard boolean;
  hits int := 0;
  boss_hit numeric := 0;
  v_next timestamptz;
  v_next_big boolean := false;
begin
  if b.mode <> 'raid' or b.start_at is null then return null; end if;
  t := least(now(), b.end_at);
  if b.raid ? 'at' then t := least(t, (b.raid ->> 'at')::timestamptz); end if;
  select count(*) into n from public.battle_players where battle_id = b.id and not is_teacher;
  n := greatest(n, 1);
  v_max := greatest(coalesce(b.boss_hp, 100), 1);
  select coalesce(sum(coalesce(l.dmg, l.add)), 0) into v_dmg from public.battle_log l where l.battle_id = b.id and l.at <= t and l.ok;
  -- 先生がボスのときの「回復」：1回で最大HPの6%
  if b.boss = 'teacher' then
    v_dmg := greatest(0, v_dmg - round(v_max * 0.06) * (select count(*) from jsonb_array_elements(b.acts) x where x ->> 'k' = 'heal' and (x ->> 'at')::bigint <= extract(epoch from t) * 1000));
  end if;
  select count(*) into v_wrong from public.battle_log l join public.battle_players p on p.battle_id = l.battle_id and p.user_id = l.user_id
  where l.battle_id = b.id and l.at <= t and not l.ok and not p.is_teacher;
  -- 先生の技（CPU ボスのとき：攻撃・回復。先生ボスのとき：攻撃・必殺技）
  for a in select x from jsonb_array_elements(b.acts) x order by (x ->> 'at')::bigint loop
    a_at := to_timestamp((a ->> 'at')::bigint / 1000.0);
    if b.boss = 'cpu' then
      if a_at > t then continue; end if;
      if a ->> 'k' = 'hit' then boss_hit := boss_hit + round(v_max * 0.06); end if;
      if a ->> 'k' = 'heal' then party := party + 15; end if;
    else
      if a ->> 'k' = 'atk' and a_at <= t then
        guard := false;
        party := party - 8;
        atks := atks || jsonb_build_object('at', a ->> 'at', 'dmg', 8, 'big', false, 'flinch', false, 'by', 'teacher');
      elsif a ->> 'k' = 'big' then
        a_at := a_at + interval '10 seconds';
        if a_at > t then
          v_next := a_at; v_next_big := true;
        else
          flinch := (select coalesce(sum(coalesce(dmg, add)), 0) from public.battle_log where battle_id = b.id and at >= a_at - interval '10 seconds' and at < a_at) >= 15 * n;
          hit := case when flinch then 10 else 20 end;
          party := party - hit;
          atks := atks || jsonb_build_object('at', (extract(epoch from a_at) * 1000)::bigint, 'dmg', hit, 'big', true, 'flinch', flinch, 'by', 'teacher');
        end if;
      end if;
    end if;
  end loop;
  -- CPU のボス：30秒ごとに攻撃（怒ると20秒ごと）。3回に1回くらい必殺技（×2.5、10秒前から予告。予告の間にみんなで 15×人数 のダメージでひるんで半分）
  if b.boss = 'cpu' then
    at_k := b.start_at + interval '30 seconds';
    loop
      k := k + 1;
      big := b.gim and abs(hashtext(b.id::text || ':big:' || k)) % 3 = 0;
      if at_k > t then v_next := at_k; v_next_big := big; exit; end if;
      if rage_at is null and b.gim and (select coalesce(sum(coalesce(dmg, add)), 0) from public.battle_log where battle_id = b.id and at <= at_k) + boss_hit >= v_max / 2 then
        rage_at := at_k;
      end if;
      hit := base;
      flinch := false;
      if big then
        hit := base * 2.5;
        flinch := (select coalesce(sum(coalesce(dmg, add)), 0) from public.battle_log where battle_id = b.id and at >= at_k - interval '10 seconds' and at < at_k) >= 15 * n;
        if flinch then hit := hit / 2; end if;
      end if;
      -- 先生の「防御」：15秒間ダメージ半分
      if exists (select 1 from jsonb_array_elements(b.acts) x where x ->> 'k' = 'guard'
        and to_timestamp((x ->> 'at')::bigint / 1000.0) <= at_k and to_timestamp((x ->> 'at')::bigint / 1000.0) + interval '15 seconds' > at_k) then
        hit := hit / 2;
      end if;
      hit := round(hit);
      party := party - hit;
      hits := hits + 1;
      atks := atks || jsonb_build_object('at', (extract(epoch from at_k) * 1000)::bigint, 'dmg', hit, 'big', big, 'flinch', flinch, 'by', 'cpu');
      at_k := at_k + case when rage_at is not null then interval '20 seconds' else interval '30 seconds' end;
      exit when k > 200;
    end loop;
  end if;
  -- まちがいの反撃（1回 10÷人数）
  party := least(100, party - v_wrong * 10.0 / n);
  return jsonb_build_object(
    'max', v_max, 'dmg', least(v_max, v_dmg + boss_hit), 'hp', greatest(0, v_max - v_dmg - boss_hit),
    'party', greatest(0, round(party)), 'n', n, 'wrong', v_wrong,
    'atks', (select coalesce(jsonb_agg(x), '[]'::jsonb) from (select x from jsonb_array_elements(atks) with ordinality e(x, o) order by o desc limit 6) s),
    'next_at', case when v_next is not null then (extract(epoch from v_next) * 1000)::bigint end, 'next_big', v_next_big,
    'weak', public.raid_weak(b, t),
    'rage', rage_at is not null,
    'seal', case when b.raid is null then public.raid_seal(b, t) end,
    'minion', case when b.raid is null then b.rx -> 'minion' end,
    'mdown', coalesce((b.rx ->> 'mdown')::int, 0),
    'hero', (select h || jsonb_build_object('name', (select p.email from public.battle_players p where p.battle_id = b.id and p.user_id::text = h ->> 'u'))
      from (select public.raid_hero(b, t) h) x where h is not null and b.raid is null),
    'guard', case when b.boss = 'teacher' and b.raid is null then (select max((x ->> 'at')::bigint) + 15000 from jsonb_array_elements(b.acts) x where x ->> 'k' = 'guard'
      and (x ->> 'at')::bigint + 15000 > extract(epoch from t) * 1000 and (x ->> 'at')::bigint <= extract(epoch from t) * 1000) end,
    'energy', public.raid_energy(b),
    'win', case when b.raid ? 'win' then (b.raid ->> 'win')::boolean end,
    'last', b.raid ->> 'last'
  );
end $$;

-- 決着したら記録して、1.5秒後に終える（だれが呼んでもよい。何度呼んでも同じ）
create or replace function public.raid_check(p_id uuid, p_last uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  b public.battles;
  st jsonb;
begin
  select * into b from public.battles where id = p_id for update;
  if not found or b.mode <> 'raid' or b.status <> 'run' or b.raid is not null or now() < b.start_at then return; end if;
  st := public.raid_state(b);
  if (st ->> 'hp')::numeric <= 0 then
    update public.battles set raid = jsonb_build_object('win', true, 'at', now(), 'last', (select email from public.battle_players where battle_id = p_id and user_id = p_last)),
      end_at = least(end_at, now() + interval '1.5 seconds') where id = p_id;
  elsif (st ->> 'party')::numeric <= 0 then
    update public.battles set raid = jsonb_build_object('win', false, 'at', now()), end_at = least(end_at, now() + interval '1.5 seconds') where id = p_id;
  end if;
end $$;

-- 生徒1人の「1分あたりの点」（最近5回のバトルの平均。ボスの強さの自動調整に使う）
create or replace function public.raid_dpm(p_user uuid, p_subject text)
returns numeric language sql stable as $$
  select avg(x.score / greatest(x.sec / 60.0, 0.5)) from (
    select p.score, b.sec from public.battle_players p join public.battles b on b.id = p.battle_id
    where p.user_id = p_user and b.subject = p_subject and b.status = 'closed' and p.answered > 0 and not p.is_teacher
    order by b.created_at desc limit 5) x;
$$;

-- バトルの中身＋参加者の一覧（最後の1分を隠す設定のときは、点数を隠す）
create or replace function public.battle_view(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  b public.battles;
  v_phase text;
  v_hidden boolean;
  v_me uuid := auth.uid();
begin
  select * into b from public.battles where id = p_id;
  if not found then return null; end if;
  v_phase := public.battle_phase(b);
  v_hidden := b.hide_last and v_phase = 'run' and now() > b.end_at - interval '60 seconds';
  -- 結果発表の前（先生が見せるまで）は、ほかの人の点数を出さない
  if v_phase = 'done' and not b.published and not public.is_admin() then v_hidden := true; end if;
  return jsonb_build_object(
    'id', b.id, 'subject', b.subject, 'status', b.status, 'fun', b.fun, 'handicap', b.handicap,
    'room', b.owner is not null, 'owner_me', b.owner = v_me, 'code', b.code, 'phase', v_phase, 'mode', b.mode, 'teams', b.teams,
    'word_ids', to_jsonb(b.word_ids), 'units', to_jsonb(b.units), 'kinds', to_jsonb(b.kinds), 'sec', b.sec, 'hide_last', b.hide_last, 'title', b.title,
    'start_at', b.start_at, 'end_at', b.end_at, 'now', now(), 'hidden', v_hidden,
    'pick', b.pick, 'bonus', b.bonus, 'last_from', b.last_from, 'published', b.published,
    'boss', b.boss, 'level', b.level, 'skin', b.skin, 'gim', b.gim, 'acts', b.acts, 'raid_result', b.raid,
    'raid', case when b.mode = 'raid' and v_phase <> 'ready' then public.raid_state(b) end,
    'feed', case when v_hidden then '[]'::jsonb else b.feed end,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id, 'email', p.email, 'team', p.team, 'me', p.user_id = v_me,
        'avatar', (select pr.avatar from public.profiles pr where pr.user_id = p.user_id),
        'lv', public.xp_level(public.xp_total(p.user_id)),
        'title', (select pr.title from public.profiles pr where pr.user_id = p.user_id),
        'score', case when v_hidden and p.user_id <> v_me then null else p.score end,
        'answered', case when v_hidden and p.user_id <> v_me then null else p.answered end,
        'correct', case when v_hidden and p.user_id <> v_me then null else p.correct end,
        'best_streak', case when v_hidden and p.user_id <> v_me then null else p.best_streak end,
        'half_score', case when v_phase in ('done', 'closed') and not (v_hidden and p.user_id <> v_me) then p.half_score end,
        'mult', p.mult,
        'teacher', p.is_teacher,
        'idle_ms', case when v_phase = 'run' then (extract(epoch from (now() - coalesce(p.last_at, b.start_at))) * 1000)::int end,
        'streak', case when v_hidden and p.user_id <> v_me then null else p.streak end,
        'shields', case when p.user_id = v_me then p.shields end,
        -- 表彰用（終わってから見せる）
        'stats', case when v_phase in ('done', 'closed') and not v_hidden then jsonb_build_object(
          'lucky', p.lucky, 'last_pts', p.last_pts, 'shield_saves', p.shield_saves,
          'first_ms', (extract(epoch from (p.first_at - b.start_at)) * 1000)::int, 'max_add', p.max_add, 'kinds', p.kind_correct) end
      ) order by p.joined_at)
      from public.battle_players p where p.battle_id = b.id), '[]'::jsonb)
  );
end $$;

-- 生徒：いま開かれているバトル（3時間以内に作られ、終わっていないもの）
create or replace function public.battle_current()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  select id into v_id from public.battles
  where status <> 'closed' and owner is null and created_at > now() - interval '3 hours'
  order by created_at desc limit 1;
  if v_id is null then return null; end if;
  return public.battle_view(v_id);
end $$;

create or replace function public.battle_get(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  return public.battle_view(p_id);
end $$;

-- 生徒：参加する（チーム戦なら、人数のいちばん少ないチームに入る）
create or replace function public.battle_join(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  b public.battles;
  v_team int := 0;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  select * into b from public.battles where id = p_id for update;
  if not found or b.status = 'closed' then raise exception 'このバトルは終わりました'; end if;
  if not exists (select 1 from public.battle_players where battle_id = p_id and user_id = auth.uid()) then
    if b.mode = 'team' and public.is_admin() then
      v_team := -1; -- 先生は、どのチームにも入らない「ライバル」
    elsif b.mode = 'team' then
      -- 人数のいちばん少ないチームへ。同じなら、強さ（ratings）の合計が低いチームへ
      select t into v_team from generate_series(0, b.teams - 1) t
      order by (select count(*) from public.battle_players p where p.battle_id = p_id and p.team = t and not p.is_teacher),
        (select coalesce(sum(coalesce(r.rating, 1000)), 0) from public.battle_players p left join public.ratings r on r.user_id = p.user_id and r.subject = b.subject where p.battle_id = p_id and p.team = t), t
      limit 1;
    end if;
    -- 始まってから入ったボス戦：その人の分だけボスのHPを足す
    if b.mode = 'raid' and b.status = 'run' and b.boss_hp is not null and not public.is_admin() then
      update public.battles set boss_hp = boss_hp + round(coalesce(public.raid_dpm(auth.uid(), b.subject), 60) * greatest(0, extract(epoch from (b.end_at - greatest(now(), b.start_at))) / 60.0) * public.raid_target(b.level))
      where id = p_id;
    end if;
    insert into public.battle_players (battle_id, user_id, email, team, mult, is_teacher)
    values (p_id, auth.uid(), lower(auth.jwt() ->> 'email'), v_team,
      case when b.handicap then
        round(least(1.3, greatest(0.7, 1000 / coalesce((select rating from public.ratings r where r.user_id = auth.uid() and r.subject = b.subject), 1000))), 2)
      else 1 end, public.is_admin());
  end if;
  return public.battle_view(p_id);
end $$;

-- 生徒：1問答えるごとに呼ぶ。点数はサーバーで計算する（3問連続正解ごとに +5）
drop function if exists public.battle_answer(uuid, text, boolean);
drop function if exists public.battle_answer(uuid, text, boolean, text, text);
create or replace function public.battle_answer(p_id uuid, p_kind text, p_correct boolean, p_q text default null, p_a text default null,
  p_ms int default null, p_skip boolean default false, p_ans text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  b public.battles;
  p public.battle_players;
  v_add numeric := 0;
  v_lucky boolean := false;
  v_last boolean := false;
  v_got boolean := false;
  v_used boolean := false;
  v_end_zone boolean;
  v_weak boolean := false;
  v_base numeric;
  v_speed int := 0;
  v_sb int := 0;
  v_mul numeric := 1;
  v_last1 boolean := false;
  v_dmg int;
  v_hero boolean := false;
  v_sealed jsonb;
  v_h jsonb;
  v_rx jsonb;
  v_tomin int;
  v_mhp int;
  v_total numeric;
  v_max numeric;
  v_sum int;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  select * into b from public.battles where id = p_id;
  -- 通信の遅れを考えて、終了後3秒までは受け付ける
  if not found or b.status <> 'run' or now() < b.start_at or now() > b.end_at + interval '3 seconds' then
    return null;
  end if;
  -- ボス戦は決着したら受け付けない
  if b.raid is not null then return null; end if;
  if not (p_kind = any (b.kinds)) then return null; end if;
  select * into p from public.battle_players where battle_id = p_id and user_id = auth.uid() for update;
  if not found then return null; end if;
  -- 折り返し地点の点数（大逆転賞に使う）
  if p.half_score is null and now() >= b.start_at + (b.end_at - b.start_at) / 2 then p.half_score := p.score; end if;
  v_end_zone := now() > b.end_at - interval '30 seconds';
  -- 飛ばした：点も反撃もなし。連続正解は 0 に戻る（シールドは使わない）
  if p_skip then
    update public.battle_players set streak = 0, last_at = now() where battle_id = p_id and user_id = auth.uid();
    insert into public.battle_log (battle_id, user_id, kind, ok, add, q, a, ms, skip)
    values (p_id, auth.uid(), left(p_kind, 20), false, 0, left(p_q, 200), left(p_a, 100), p_ms, true);
    return jsonb_build_object('add', 0, 'streak', 0, 'skip', true);
  end if;
  -- ボス戦の封印：その種類は点が入らない（連続正解はそのまま）
  if b.mode = 'raid' then
    v_sealed := public.raid_seal(b, now());
    if v_sealed is not null and v_sealed ->> 'k' = p_kind then
      update public.battle_players set last_at = now() where battle_id = p_id and user_id = auth.uid();
      return jsonb_build_object('add', 0, 'streak', p.streak, 'sealed', true);
    end if;
  end if;
  -- ラスト1分×2（ボーナス）：予定の終わり（のばす前）から1分
  v_last1 := coalesce((b.bonus ->> 'last')::boolean, false) and now() > coalesce(b.last_from, b.end_at - interval '60 seconds');
  if p_correct then
    p.streak := p.streak + 1;
    v_base := public.battle_points(p_kind);
    if coalesce((b.bonus ->> 'ch')::boolean, false) then v_mul := public.battle_kind_mul(p_kind); v_base := v_base * v_mul; end if;
    if coalesce((b.bonus ->> 'speed')::boolean, false) and p_ms is not null then
      v_speed := round(v_base * 0.5 * greatest(0, 1 - greatest(p_ms, 0)::numeric / public.battle_speed_ref(p_kind)));
    end if;
    if coalesce((b.bonus ->> 'streak')::boolean, false) then
      v_sb := case when p.streak >= 5 then 10 when p.streak >= 3 then 5 else 0 end;
    else
      v_sb := case when p.streak % 3 = 0 then 5 else 0 end;
    end if;
    v_add := round(v_base) + v_speed + v_sb;
    if v_last1 then v_last := true; v_add := v_add * 2; end if;
    if b.fun then
      -- ラッキー問題（10%で2倍）・ラストチャンス（最後の30秒は2倍。ラスト1分×2のボーナスがあるときはそちら）・5連続ごとにシールド
      if random() < 0.1 then v_lucky := true; v_add := v_add * 2; p.lucky := p.lucky + 1; end if;
      if v_end_zone and not v_last1 then v_last := true; v_add := v_add * 2; end if;
      if p.streak % 5 = 0 and p.shields < 2 then v_got := true; p.shields := p.shields + 1; end if;
    end if;
    -- ボス戦：弱点の種類はダメージ2倍
    if b.mode = 'raid' and p_kind = public.raid_weak(b, now()) then v_weak := true; v_add := v_add * 2; end if;
    -- ヒーロー指名：30秒以内の次の正解は3倍（1回だけ）
    if b.mode = 'raid' then
      v_h := public.raid_hero(b, now());
      if v_h is not null and v_h ->> 'u' = auth.uid()::text then v_hero := true; v_add := v_add * 3; end if;
    end if;
    v_add := round(v_add * p.mult);
  else
    if b.fun and p.shields > 0 then
      v_used := true; p.shields := p.shields - 1; -- シールド：連続正解が切れない
    else
      p.streak := 0;
    end if;
  end if;
  update public.battle_players set
    score = score + v_add,
    answered = answered + 1,
    correct = correct + case when p_correct then 1 else 0 end,
    streak = p.streak,
    best_streak = greatest(best_streak, p.streak),
    shields = p.shields,
    lucky = p.lucky,
    half_score = p.half_score,
    last_pts = last_pts + case when v_end_zone then v_add else 0 end,
    shield_saves = shield_saves + case when v_used then 1 else 0 end,
    first_at = case when p_correct and first_at is null then now() else first_at end,
    max_add = greatest(max_add, v_add),
    kind_correct = case when p_correct then jsonb_set(kind_correct, array[left(p_kind, 20)], to_jsonb(coalesce((kind_correct ->> left(p_kind, 20))::int, 0) + 1)) else kind_correct end,
    kind_n = jsonb_set(kind_n, array[left(p_kind, 20)], to_jsonb(coalesce((kind_n ->> left(p_kind, 20))::int, 0) + 1)),
    last_at = now()
  where battle_id = p_id and user_id = auth.uid();
  -- ボス戦：ボスへのダメージ（防御・手下）。手下を呼ぶ（CPU のボス：HPが 3/4 と 3/10 を切ったとき）
  if b.mode = 'raid' and p_correct then
    select * into b from public.battles where id = p_id for update;
    v_rx := b.rx;
    v_dmg := v_add;
    if b.boss = 'teacher' and p.is_teacher then v_dmg := 0; end if;
    if b.boss = 'teacher' and exists (select 1 from jsonb_array_elements(b.acts) x where x ->> 'k' = 'guard'
      and (x ->> 'at')::bigint <= extract(epoch from now()) * 1000 and (x ->> 'at')::bigint + 15000 > extract(epoch from now()) * 1000) then
      v_dmg := ceil(v_dmg / 2.0);
    end if;
    if v_hero then v_rx := jsonb_set(v_rx, '{hero_used}', coalesce(v_rx -> 'hero_used', '[]'::jsonb) || jsonb_build_array((v_h ->> 'at')::bigint)); end if;
    if v_rx -> 'minion' is not null and jsonb_typeof(v_rx -> 'minion') = 'object' and v_dmg > 0 then
      v_tomin := v_dmg - floor(v_dmg / 2.0)::int;
      v_dmg := floor(v_dmg / 2.0)::int;
      v_mhp := (v_rx -> 'minion' ->> 'hp')::int - v_tomin;
      if v_mhp <= 0 then
        v_rx := (v_rx - 'minion') || jsonb_build_object('mdown', coalesce((v_rx ->> 'mdown')::int, 0) + 1, 'mdown_at', (extract(epoch from now()) * 1000)::bigint);
      else
        v_rx := jsonb_set(v_rx, '{minion,hp}', to_jsonb(v_mhp));
      end if;
    end if;
    v_max := greatest(coalesce(b.boss_hp, 100), 1);
    v_sum := coalesce((v_rx ->> 'summons')::int, 0);
    if b.boss = 'cpu' and b.gim and v_rx -> 'minion' is null and v_sum < 2 then
      v_total := (select coalesce(sum(coalesce(l.dmg, l.add)), 0) from public.battle_log l where l.battle_id = p_id and l.ok) + v_dmg
        + round(v_max * 0.06) * (select count(*) from jsonb_array_elements(b.acts) x where x ->> 'k' = 'hit');
      if v_max - v_total <= v_max * (case when v_sum = 0 then 0.75 else 0.3 end) and v_total < v_max then
        v_rx := v_rx || jsonb_build_object('minion', jsonb_build_object('hp', greatest(10, round(v_max * 0.12)), 'max', greatest(10, round(v_max * 0.12)), 'at', (extract(epoch from now()) * 1000)::bigint), 'summons', v_sum + 1);
      end if;
    end if;
    if v_rx is distinct from b.rx then update public.battles set rx = v_rx where id = p_id; end if;
  end if;
  insert into public.battle_log (battle_id, user_id, kind, ok, add, q, a, ms, ans, dmg)
  values (p_id, auth.uid(), left(p_kind, 20), p_correct, v_add, left(p_q, 200), left(p_a, 100), p_ms, case when p_correct then null else left(p_ans, 100) end, case when b.mode = 'raid' and p_correct then v_dmg end);
  -- みんなの活躍（最近の正解 8 件。最後の1分を隠す設定のときは、その間は出さない）
  if p_correct and not (b.hide_last and now() > b.end_at - interval '60 seconds') then
    update public.battles set feed = (
      select coalesce(jsonb_agg(e order by o), '[]'::jsonb) from jsonb_array_elements(
        jsonb_build_array(jsonb_build_object('n', p.email, 'k', p_kind, 'add', v_add, 's', p.streak, 'w', v_weak, 'at', (extract(epoch from now()) * 1000)::bigint)) || feed
      ) with ordinality x(e, o) where o <= 8)
    where id = p_id;
  end if;
  if b.mode = 'raid' then perform public.raid_check(p_id, auth.uid()); end if;
  return jsonb_build_object('add', v_add, 'streak', p.streak, 'lucky', v_lucky, 'last', v_last, 'shield_got', v_got, 'shield_used', v_used, 'shields', p.shields, 'weak', v_weak, 'hero', v_hero, 'dmg', v_dmg,
    'base', round(coalesce(v_base, 0)), 'mul', v_mul, 'speed', v_speed, 'sb', v_sb);
end $$;

-- ---------- 講師用 ----------
drop function if exists public.admin_battle_create(text, int, int[], text[], int, boolean, text);
drop function if exists public.admin_battle_create(text, int, int[], text[], int, boolean, text, text);
drop function if exists public.admin_battle_create(text, int, int[], text[], int, boolean, text, text, boolean, boolean);
drop function if exists public.admin_battle_create(text, int, int[], text[], int, boolean, text, text, boolean, boolean, text[]);
drop function if exists public.admin_battle_create(text, int, int[], text[], int, boolean, text, text, boolean, boolean, text[], text, text, text, boolean);
drop function if exists public.admin_battle_create(text, int, int[], text[], int, boolean, text, text, boolean, boolean, text[], text, text, text, boolean, boolean, jsonb);
create or replace function public.admin_battle_create(p_mode text, p_teams int, p_ids int[], p_kinds text[], p_sec int, p_hide_last boolean, p_title text, p_subject text default 'english', p_fun boolean default true, p_handicap boolean default false, p_units text[] default '{}',
  p_boss text default 'cpu', p_level text default 'normal', p_skin text default null, p_gim boolean default true, p_pick boolean default false, p_bonus jsonb default '{}', p_hold boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  if p_subject = 'english' and coalesce(array_length(p_ids, 1), 0) < 4 then raise exception '単語が少なすぎます'; end if;
  if coalesce(array_length(p_kinds, 1), 0) = 0 then raise exception '問題の種類を選んでください'; end if;
  update public.battles set status = 'closed' where status <> 'closed' and owner is null;
  insert into public.battles (mode, teams, word_ids, kinds, sec, hide_last, title, subject, fun, handicap, units, boss, level, skin, gim, pick, bonus, published)
  values (p_mode, p_teams, coalesce(p_ids, '{}'), p_kinds, p_sec, case when p_mode = 'raid' then false else p_hide_last end, p_title, coalesce(p_subject, 'english'), coalesce(p_fun, true), coalesce(p_handicap, false), coalesce(p_units, '{}'),
    case when p_boss = 'teacher' then 'teacher' else 'cpu' end, case when p_level in ('easy', 'hard') then p_level else 'normal' end, left(p_skin, 20), coalesce(p_gim, true),
    coalesce(p_pick, false), jsonb_build_object('ch', coalesce((p_bonus ->> 'ch')::boolean, false), 'speed', coalesce((p_bonus ->> 'speed')::boolean, false), 'streak', coalesce((p_bonus ->> 'streak')::boolean, false), 'last', coalesce((p_bonus ->> 'last')::boolean, false)),
    not coalesce(p_hold, false))
  returning id into v_id;
  -- 古いバトル（1年より前）は消す（表彰の記録も一緒に消える）
  delete from public.battles where created_at < now() - interval '365 days';
  return v_id;
end $$;

-- スタート（5秒のカウントダウンのあと始まる）
create or replace function public.admin_battle_start(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  update public.battles
  set status = 'run', start_at = now() + interval '5 seconds', end_at = now() + interval '5 seconds' + make_interval(secs => sec),
    last_from = now() + interval '5 seconds' + make_interval(secs => sec) - interval '60 seconds'
  where id = p_id and status = 'ready';
  -- ボス戦：参加者それぞれの「1分あたりの点」（最近5回。記録のない人はみんなの真ん中、だれもなければ 60）× 分 × 強さ
  update public.battles b set boss_hp = greatest(50, round(public.raid_target(b.level) * b.sec / 60.0 * (
    select coalesce(sum(coalesce(d.v, (select percentile_cont(0.5) within group (order by d2.v) from (
      select public.raid_dpm(p2.user_id, b.subject) v from public.battle_players p2 where p2.battle_id = b.id and not p2.is_teacher) d2), 60)), 60)
    from (select public.raid_dpm(p.user_id, b.subject) v from public.battle_players p where p.battle_id = b.id and not p.is_teacher) d)))
  where b.id = p_id and b.mode = 'raid';
  return public.battle_view(p_id);
end $$;

-- 時間切れを待たずに終える
create or replace function public.admin_battle_finish(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  update public.battles set end_at = least(end_at, now()) where id = p_id and status = 'run';
  return public.battle_view(p_id);
end $$;

-- チームを変える
create or replace function public.admin_battle_move(p_id uuid, p_user uuid, p_team int)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  update public.battle_players set team = p_team where battle_id = p_id and user_id = p_user;
  return public.battle_view(p_id);
end $$;

-- 閉じる（生徒のホームからバトルの案内が消える）
create or replace function public.admin_battle_close(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  update public.battles set status = 'closed', published = true where id = p_id;
end $$;

-- 結果を生徒に見せる
create or replace function public.admin_battle_publish(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  update public.battles set published = true where id = p_id;
  return public.battle_view(p_id);
end $$;

-- 時間をのばす（遊んでいる間だけ。ラスト1分×2の始まり last_from は動かさない）
create or replace function public.admin_battle_extend(p_id uuid, p_sec int default 60)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  update public.battles set end_at = end_at + make_interval(secs => least(greatest(p_sec, 10), 600))
  where id = p_id and status = 'run' and now() < end_at and raid is null;
  return public.battle_view(p_id);
end $$;

-- 講師：先生の技（ボス戦）。待ち時間はサーバーでも確かめる
create or replace function public.admin_battle_act(p_id uuid, p_k text, p_v text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  b public.battles;
  v_cd int;
  v_now bigint := floor(extract(epoch from now()) * 1000)::bigint;
  v_e int;
  v_max numeric;
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  select * into b from public.battles where id = p_id for update;
  if not found or b.mode <> 'raid' or b.status <> 'run' or now() < b.start_at or now() > b.end_at or b.raid is not null then raise exception 'いまは使えません'; end if;
  -- CPU のボス：先生はクラスの味方（攻撃・回復・防御・弱点チェンジ）。先生がボス：攻撃・必殺技・回復・防御・弱点チェンジ・封印・手下・ヒーロー指名
  if b.boss = 'cpu' then
    v_cd := case p_k when 'hit' then 30 when 'heal' then 60 when 'guard' then 60 when 'weak' then 60 else null end;
  else
    v_cd := case p_k when 'atk' then 30 when 'big' then 120 when 'heal' then 60 when 'guard' then 60 when 'weak' then 30
      when 'seal' then 60 when 'summon' then 90 when 'hero' then 60 else null end;
  end if;
  if v_cd is null then raise exception 'このボスでは使えません'; end if;
  if p_k in ('weak', 'seal', 'summon', 'hero') and not b.gim then raise exception '「ボスの仕掛け」がオフです'; end if;
  if exists (select 1 from jsonb_array_elements(b.acts) x where x ->> 'k' = p_k and (x ->> 'at')::bigint > v_now - v_cd * 1000) then raise exception 'まだ使えません'; end if;
  if p_k in ('weak', 'seal') and not (p_v = any (b.kinds)) then raise exception '問題の種類を選んでください'; end if;
  if p_k = 'seal' and p_v = public.raid_weak(b, now()) then raise exception '弱点の種類は封印できません'; end if;
  if p_k = 'hero' and not exists (select 1 from public.battle_players where battle_id = p_id and user_id::text = p_v and not is_teacher) then raise exception '生徒を選んでください'; end if;
  if p_k = 'summon' and b.rx -> 'minion' is not null then raise exception '手下がまだいます'; end if;
  -- 先生も解いているときは、技にエネルギー（先生の点数）がいる
  v_e := public.raid_energy(b);
  if v_e is not null and v_e < public.raid_cost(p_k) then raise exception 'エネルギーが足りません（あと %）', public.raid_cost(p_k) - v_e; end if;
  update public.battles set acts = acts || jsonb_build_array(jsonb_build_object('k', p_k, 'at', v_now, 'v', p_v)) where id = p_id;
  if p_k = 'summon' then
    v_max := greatest(coalesce(b.boss_hp, 100), 1);
    update public.battles set rx = rx || jsonb_build_object('minion', jsonb_build_object('hp', greatest(10, round(v_max * 0.12)), 'max', greatest(10, round(v_max * 0.12)), 'at', v_now),
      'summons', coalesce((rx ->> 'summons')::int, 0) + 1) where id = p_id;
  end if;
  perform public.raid_check(p_id);
  return public.battle_view(p_id);
end $$;

-- 講師：チームを実力（強さ）で組み直す（強い順に、ヘビのように 0,1,2,2,1,0…）
create or replace function public.admin_battle_rebalance(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  b public.battles;
  r record;
  i int := 0;
  t int;
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  select * into b from public.battles where id = p_id;
  if not found or b.mode <> 'team' or b.status <> 'ready' then return public.battle_view(p_id); end if;
  for r in select p.user_id from public.battle_players p left join public.ratings ra on ra.user_id = p.user_id and ra.subject = b.subject
    where p.battle_id = p_id order by coalesce(ra.rating, 1000) desc, random() loop
    t := i % (2 * b.teams);
    if t >= b.teams then t := 2 * b.teams - 1 - t; end if;
    update public.battle_players set team = t where battle_id = p_id and user_id = r.user_id;
    i := i + 1;
  end loop;
  return public.battle_view(p_id);
end $$;

-- 講師：バトルの記録のまとめ（種類ごとの正解率・みんながつまずいた問題）
create or replace function public.admin_battle_stats(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  return jsonb_build_object(
    'kinds', coalesce((select jsonb_object_agg(kind, jsonb_build_object('n', n, 'ok', ok)) from (
      select kind, count(*) n, count(*) filter (where ok) ok from public.battle_log where battle_id = p_id and not skip group by kind) k), '{}'::jsonb),
    -- まちがいの例（名前は出さない。同じ答えはまとめて人数）
    'miss', coalesce((select jsonb_agg(m) from (
      select jsonb_build_object('q', l.q, 'a', l.a, 'kind', l.kind, 'miss', count(*) filter (where not l.ok and not l.skip), 'n', count(*) filter (where not l.skip),
        'wrong', coalesce((select jsonb_agg(jsonb_build_object('ans', w.ans, 'n', w.n) order by w.n desc) from (
          select l2.ans, count(*) n from public.battle_log l2
          where l2.battle_id = p_id and l2.q = l.q and not l2.ok and not l2.skip and l2.ans is not null and l2.ans <> ''
          group by l2.ans order by count(*) desc limit 4) w), '[]'::jsonb)) m
      from public.battle_log l join public.battle_players p on p.battle_id = l.battle_id and p.user_id = l.user_id
      where l.battle_id = p_id and l.q is not null and not p.is_teacher
      group by l.q, l.a, l.kind having count(*) filter (where not l.ok and not l.skip) >= 1
      order by count(*) filter (where not l.ok and not l.skip) desc, count(*) desc limit 8) s), '[]'::jsonb)
  );
end $$;

-- ボス図鑑：自分が戦ったボス（姿ごとに、戦った回数・たおした回数）
create or replace function public.boss_book_mine()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(skin, jsonb_build_object('n', n, 'win', w)), '{}'::jsonb) from (
    select coalesce(b.skin, case when b.boss = 'teacher' then 'maou' else 'dragon' end) skin,
      count(*) n, count(*) filter (where coalesce((b.raid ->> 'win')::boolean, false)) w
    from public.battle_players p join public.battles b on b.id = p.battle_id
    where p.user_id = auth.uid() and b.mode = 'raid' and b.start_at is not null and (b.raid is not null or b.end_at < now())
    group by 1) s;
$$;

-- 講師：いちばん新しいバトル（閉じたものも含む）
create or replace function public.admin_battle_latest()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  select id into v_id from public.battles where status <> 'closed' and owner is null order by created_at desc limit 1;
  if v_id is null then return null; end if;
  return public.battle_view(v_id);
end $$;

-- 講師：表彰を記録する（結果画面を開いたときに、先生の画面が送る。何度送っても同じ）
create or replace function public.admin_battle_awards(p_id uuid, p_awards jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  a jsonb;
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  for a in select * from jsonb_array_elements(p_awards) loop
    if exists (select 1 from public.battle_players where battle_id = p_id and user_id = (a ->> 'user_id')::uuid) then
      insert into public.battle_awards (battle_id, key, user_id)
      values (p_id, left(a ->> 'key', 20), (a ->> 'user_id')::uuid)
      on conflict do nothing;
    end if;
  end loop;
end $$;

-- 講師：結果を強さ（ハンデ用）に反映する（1回だけ）
create or replace function public.admin_battle_finalize(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  b public.battles;
  v_avg numeric;
  p record;
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  select * into b from public.battles where id = p_id for update;
  if not found or b.finalized or b.status <> 'run' or now() < b.end_at then return; end if;
  select avg(score) into v_avg from public.battle_players where battle_id = p_id and answered > 0 and not is_teacher;
  if coalesce(v_avg, 0) > 0 then
    for p in select user_id, score from public.battle_players where battle_id = p_id and answered > 0 and not is_teacher loop
      insert into public.ratings (user_id, subject, rating, games)
      values (p.user_id, b.subject, round(0.75 * 1000 + 0.25 * least(3000, p.score / v_avg * 1000)), 1)
      on conflict (user_id, subject) do update
        set rating = round(0.75 * public.ratings.rating + 0.25 * least(3000, p.score / v_avg * 1000)), games = public.ratings.games + 1;
    end loop;
  end if;
  -- バトルで解いた問題も「学習の記録」に入れる（先生の「生徒の様子」・毎日の目標に数える）
  insert into public.activity (user_id, email, subject, kind, correct, total, created_at)
  select bp.user_id, bp.email, b.subject, 'battle', least(bp.correct, bp.answered), bp.answered, b.end_at
  from public.battle_players bp
  where bp.battle_id = p_id and bp.answered > 0 and not bp.is_teacher
    and not exists (select 1 from public.activity ac where ac.user_id = bp.user_id and ac.kind = 'battle' and ac.created_at = b.end_at);
  update public.battles set finalized = true where id = p_id;
end $$;

-- 自分のアバター・称号・これまでの表彰
-- XP とレベル（2026-12-14 先生と決めた「案2」）。記録からいつでも同じ値を計算する（別の表は持たない）
--   正解 1問 +1（練習もバトルも。activity の correct）・バトルに参加 +20・表彰 1つ +30・単元ボス（確認テスト）合格 +50・学習した日 +10
--   次のレベルまで「今のレベル × 100」。Lv.L になるのに 100 × L(L-1)/2
create or replace function public.xp_parts(p_user uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'correct', (select coalesce(sum(correct), 0) from public.activity where user_id = p_user),
    'battles', (select count(*) from public.battle_players bp join public.battles b on b.id = bp.battle_id
                where bp.user_id = p_user and bp.answered > 0 and not bp.is_teacher and b.end_at is not null and b.end_at < now()),
    'awards', (select count(*) from public.battle_awards where user_id = p_user),
    'passes', (select count(*) from public.unit_passes where user_id = p_user),
    'days', (select count(distinct (created_at at time zone 'Asia/Tokyo')::date) from public.activity where user_id = p_user)
  );
$$;
create or replace function public.xp_total(p_user uuid)
returns int language sql stable security definer set search_path = public as $$
  select ((x ->> 'correct')::int + 20 * (x ->> 'battles')::int + 30 * (x ->> 'awards')::int + 50 * (x ->> 'passes')::int + 10 * (x ->> 'days')::int)
  from (select public.xp_parts(p_user) x) t;
$$;
create or replace function public.xp_level(p_xp int)
returns int language sql immutable as $$
  select greatest(1, floor((1 + sqrt(1 + 8.0 * greatest(p_xp, 0) / 100)) / 2)::int);
$$;
-- 自分の XP（内訳つき）
create or replace function public.xp_mine()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_parts jsonb;
  v_xp int;
  v_lv int;
  v_base int;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  v_parts := public.xp_parts(auth.uid());
  v_xp := public.xp_total(auth.uid());
  v_lv := public.xp_level(v_xp);
  v_base := 100 * v_lv * (v_lv - 1) / 2;
  return jsonb_build_object('xp', v_xp, 'lv', v_lv, 'cur', v_xp - v_base, 'need', 100 * v_lv, 'parts', v_parts);
end $$;

create or replace function public.profile_mine()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  return jsonb_build_object(
    'avatar', (select avatar from public.profiles where user_id = auth.uid()),
    'title', (select title from public.profiles where user_id = auth.uid()),
    'awards', coalesce((select jsonb_object_agg(key, n) from (
      select key, count(*) n from public.battle_awards where user_id = auth.uid() group by key) t), '{}'::jsonb),
    'passes', coalesce((select jsonb_object_agg(unit, best) from public.unit_passes where user_id = auth.uid()), '{}'::jsonb)
  );
end $$;

-- 確認テストの結果（8割以上で合格。いちばん良い点を残す）
create or replace function public.check_result(p_unit text, p_correct int, p_total int)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  if p_total < 5 or p_correct < 0 or p_correct > p_total or p_unit !~ '^[a-z0-9_:-]{1,40}$' then return false; end if;
  if p_correct * 10 < p_total * 8 then return false; end if;
  insert into public.unit_passes (user_id, unit, best) values (auth.uid(), p_unit, round(p_correct * 100.0 / p_total))
  on conflict (user_id, unit) do update set best = greatest(public.unit_passes.best, excluded.best);
  return true;
end $$;

-- アバター・称号を保存する（形がおかしいものは受け付けない）
create or replace function public.profile_save(p_avatar text, p_title text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  if p_avatar is not null and (length(p_avatar) > 800 or p_avatar !~ '^2:[0-9a-n,]*:([0-9a-zA-Z_-]{128}){2}$') then raise exception 'アバターの形がおかしいです'; end if;
  if p_title is not null and p_title !~ '^[a-z0-9_]{1,30}$' then raise exception '称号の形がおかしいです'; end if;
  insert into public.profiles (user_id, avatar, title, updated_at) values (auth.uid(), p_avatar, p_title, now())
  on conflict (user_id) do update set avatar = excluded.avatar, title = excluded.title, updated_at = now();
end $$;

-- ---------- 生徒同士の対戦ルーム ----------
drop function if exists public.room_create(text, text[], int[], int, text);
create or replace function public.room_create(p_subject text, p_kinds text[], p_ids int[], p_sec int, p_title text, p_units text[] default '{}')
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_code text;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  if p_sec not between 30 and 600 then raise exception '時間がおかしいです'; end if;
  if coalesce(array_length(p_kinds, 1), 0) = 0 then raise exception '問題の種類を選んでください'; end if;
  -- 自分が前に作ったルームは閉じる
  update public.battles set status = 'closed' where owner = auth.uid() and status <> 'closed';
  loop
    v_code := lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from public.battles where code = v_code and status <> 'closed' and created_at > now() - interval '3 hours');
  end loop;
  insert into public.battles (mode, teams, word_ids, kinds, sec, hide_last, title, subject, fun, handicap, owner, code, units)
  values ('solo', 2, coalesce(p_ids, '{}'), p_kinds, p_sec, false, left(p_title, 60), p_subject, true, false, auth.uid(), v_code, coalesce(p_units, '{}'))
  returning id into v_id;
  return public.battle_join(v_id);
end $$;

-- 合言葉でルームに入る
create or replace function public.room_join(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  select id into v_id from public.battles
  where code = p_code and owner is not null and status <> 'closed' and created_at > now() - interval '3 hours'
  order by created_at desc limit 1;
  if v_id is null then raise exception 'その合言葉のルームは見つかりません'; end if;
  if (select count(*) from public.battle_players where battle_id = v_id) >= 8
     and not exists (select 1 from public.battle_players where battle_id = v_id and user_id = auth.uid()) then
    raise exception 'このルームは満員です（8人まで）';
  end if;
  return public.battle_join(v_id);
end $$;

create or replace function public.room_start(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.battles where id = p_id and owner = auth.uid()) then raise exception 'ルームを作った人だけがスタートできます'; end if;
  update public.battles
  set status = 'run', start_at = now() + interval '4 seconds', end_at = now() + interval '4 seconds' + make_interval(secs => sec)
  where id = p_id and status = 'ready';
  return public.battle_view(p_id);
end $$;

create or replace function public.room_close(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.battles set status = 'closed' where id = p_id and owner = auth.uid();
end $$;

-- 自分が参加している、開いているルーム（アプリを開き直したとき用）
create or replace function public.room_mine()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  select b.id into v_id from public.battles b join public.battle_players p on p.battle_id = b.id and p.user_id = auth.uid()
  where b.owner is not null and b.status <> 'closed' and b.created_at > now() - interval '1 hour'
    and (b.end_at is null or b.end_at > now() - interval '10 minutes')
  order by b.created_at desc limit 1;
  if v_id is null then return null; end if;
  return public.battle_view(v_id);
end $$;

-- ======================================================================
-- 学習の記録・宿題（先生が生徒の様子を見る）
-- ======================================================================
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  subject text not null,
  spec jsonb not null,
  due date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.assignments enable row level security;

create table if not exists public.activity (
  id bigserial primary key,
  user_id uuid not null,
  email text not null,
  subject text not null,
  kind text not null,
  correct int not null default 0,
  total int not null default 0,
  ms int,
  assignment_id uuid references public.assignments (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.activity enable row level security;
create index if not exists activity_user_time on public.activity (user_id, created_at desc);

-- 生徒：練習が1回終わるごとに記録する
create or replace function public.log_activity(p_subject text, p_kind text, p_correct int, p_total int, p_ms int, p_assignment uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  if p_total not between 1 and 500 or p_correct not between 0 and p_total then return; end if;
  insert into public.activity (user_id, email, subject, kind, correct, total, ms, assignment_id)
  values (auth.uid(), lower(auth.jwt() ->> 'email'), left(p_subject, 20), left(p_kind, 30), p_correct, p_total, p_ms,
    (select id from public.assignments where id = p_assignment));
end $$;

-- 生徒：自分の記録（毎日の目標・連続記録に使う）。日本時間の日付ごと
create or replace function public.activity_mine(p_days int default 60)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  return coalesce((
    select jsonb_object_agg(d, n) from (
      select to_char(created_at at time zone 'Asia/Tokyo', 'YYYY-MM-DD') d, sum(total) n
      from public.activity where user_id = auth.uid() and created_at > now() - make_interval(days => least(p_days, 400))
      group by 1) t), '{}'::jsonb);
end $$;

-- 生徒：いま出ている宿題と、自分がやったかどうか
create or replace function public.assignments_mine()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'subject', a.subject, 'spec', a.spec, 'due', a.due,
      'done', exists (select 1 from public.activity x where x.assignment_id = a.id and x.user_id = auth.uid()))
      order by a.created_at desc)
    from public.assignments a where a.active), '[]'::jsonb);
end $$;

-- 講師：宿題を出す・しまう・一覧（だれがやったか）
create or replace function public.admin_assignment_create(p_title text, p_subject text, p_spec jsonb, p_due date)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  insert into public.assignments (title, subject, spec, due) values (left(p_title, 80), p_subject, p_spec, p_due) returning id into v_id;
  return v_id;
end $$;

create or replace function public.admin_assignment_close(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  update public.assignments set active = false where id = p_id;
end $$;

create or replace function public.admin_assignment_list()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'subject', a.subject, 'spec', a.spec, 'due', a.due, 'active', a.active, 'created_at', a.created_at,
      'done', coalesce((select jsonb_agg(distinct x.email) from public.activity x where x.assignment_id = a.id), '[]'::jsonb))
      order by a.active desc, a.created_at desc)
    from public.assignments a where a.created_at > now() - interval '90 days'), '[]'::jsonb);
end $$;

-- 講師：生徒ごとの学習の記録（最近 p_days 日）
create or replace function public.admin_activity_summary(p_days int default 7)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(t)::jsonb order by t.total desc) from (
      select x.email,
        sum(x.total) total,
        sum(x.correct) correct,
        count(distinct to_char(x.created_at at time zone 'Asia/Tokyo', 'YYYY-MM-DD')) days,
        max(x.created_at) last_at,
        jsonb_object_agg(x.subject, x.n) filter (where x.subject is not null) by_subject
      from (
        select email, subject, sum(total) over (partition by email, subject) n, total, correct, created_at
        from public.activity where created_at > now() - make_interval(days => least(p_days, 120))
      ) x
      group by x.email) t), '[]'::jsonb);
end $$;

-- 講師：生徒1人の、種類ごとの正解率（苦手を見つける）
create or replace function public.admin_activity_detail(p_email text, p_days int default 30)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  return coalesce((
    select jsonb_agg(row_to_json(t)::jsonb order by t.subject, t.total desc) from (
      select subject, kind, sum(total) total, sum(correct) correct, max(created_at) last_at
      from public.activity where lower(email) = lower(p_email) and created_at > now() - make_interval(days => least(p_days, 400))
      group by subject, kind) t), '[]'::jsonb);
end $$;

-- 講師：これまでのバトル（先生が開いたもの）
create or replace function public.admin_battle_history()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', b.id, 'subject', b.subject, 'title', b.title, 'mode', b.mode, 'created_at', b.created_at, 'sec', b.sec,
      'players', (select count(*) from public.battle_players p where p.battle_id = b.id),
      'top', (select jsonb_agg(jsonb_build_object('email', p.email, 'score', p.score, 'team', p.team) order by p.score desc)
              from (select * from public.battle_players p where p.battle_id = b.id order by score desc limit 3) p),
      'awards', (select jsonb_agg(jsonb_build_object('key', a.key, 'email', p.email))
                 from public.battle_awards a join public.battle_players p on p.battle_id = a.battle_id and p.user_id = a.user_id where a.battle_id = b.id)
    ) order by b.created_at desc)
    from (select * from public.battles where owner is null and start_at is not null order by created_at desc limit 50) b), '[]'::jsonb);
end $$;

revoke all on function public.battle_view(uuid) from public, anon, authenticated;
revoke all on function public.battle_phase(public.battles) from public, anon;

-- ============================================================
-- ヨット（ひとりで遊んだ点数とランキング）
-- ============================================================
create table if not exists public.yacht_scores (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid(),
  email text not null,
  score int not null,
  quiz_ok int not null default 0,
  quiz_n int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.yacht_scores enable row level security;
create index if not exists yacht_scores_time on public.yacht_scores (created_at desc);

create or replace function public.yacht_submit(p_score int, p_quiz_ok int, p_quiz_n int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  -- ヨットの最高点は 323 点（1〜6 で 105＋ボーナス 35、チョイス 30、フォーダイス 30、フルハウス 28、S 15、B 30、ヨット 50）
  if p_score not between 0 and 323 or p_quiz_n not between 0 and 100 or p_quiz_ok not between 0 and p_quiz_n then return; end if;
  insert into public.yacht_scores (user_id, email, score, quiz_ok, quiz_n)
  values (auth.uid(), lower(auth.jwt() ->> 'email'), p_score, p_quiz_ok, p_quiz_n);
end $$;

-- ランキング：1人いちばんよい点だけ（今週 or これまで）、上位 20 人
create or replace function public.yacht_ranking(p_period text default 'week')
returns table (email text, avatar text, score int, quiz_ok int, quiz_n int, me boolean)
language sql stable security definer set search_path = public as $$
  select s.email, (select pr.avatar from public.profiles pr where pr.user_id = s.user_id), s.score, s.quiz_ok, s.quiz_n, s.user_id = auth.uid()
  from (
    select distinct on (user_id) user_id, email, score, quiz_ok, quiz_n
    from public.yacht_scores
    where public.is_allowed()
      and (p_period <> 'week' or created_at >= date_trunc('week', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')
    order by user_id, score desc, quiz_ok desc, created_at
  ) s
  order by s.score desc, s.quiz_ok desc
  limit 20;
$$;

grant execute on function public.yacht_submit(int, int, int) to authenticated;
grant execute on function public.yacht_ranking(text) to authenticated;

-- ============================================================
-- みんなでヨット（合言葉のルームで順番に振る）
-- サイコロはサーバーで振る（ずるができないように）。点数もサーバーで計算する。
-- ============================================================
create table if not exists public.yacht_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  owner uuid not null default auth.uid(),
  status text not null default 'wait', -- wait / play / done / closed
  turn int not null default 0, -- 何人目の番か（seat）
  round int not null default 1, -- 何ターン目か（1〜12）
  dice int[] not null default '{1,1,1,1,1}',
  held boolean[] not null default '{f,f,f,f,f}',
  rolls int not null default 0, -- この番で振った回数
  -- 見ている人の確率クイズ用：直前に振り直したときの場面（振る前の目と残した目）
  scene_dice int[],
  scene_held boolean[],
  scene_no int not null default 0,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
alter table public.yacht_rooms enable row level security;
create index if not exists yacht_rooms_code on public.yacht_rooms (code, created_at desc);

create table if not exists public.yacht_room_players (
  room_id uuid not null references public.yacht_rooms (id) on delete cascade,
  user_id uuid not null,
  email text not null,
  seat int not null,
  sheet jsonb not null default '{}'::jsonb,
  quiz_ok int not null default 0,
  quiz_n int not null default 0,
  quiz_seen int not null default 0, -- 答えたクイズの scene_no（同じ場面で2回数えない）
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.yacht_room_players enable row level security;

-- 役の点数（アプリの engine.ts と同じ決まり）
create or replace function public.yacht_score(p_cat text, d int[])
returns int language plpgsql immutable as $$
declare
  c int[] := array[0, 0, 0, 0, 0, 0];
  s int := 0;
  v int;
  mx int;
  f int;
begin
  foreach v in array d loop c[v] := c[v] + 1; s := s + v; end loop;
  mx := (select max(x) from unnest(c) x);
  f := array_position(array['ones', 'twos', 'threes', 'fours', 'fives', 'sixes'], p_cat);
  if f is not null then return c[f] * f; end if;
  case p_cat
    when 'choice' then return s;
    when 'four' then return case when mx >= 4 then s else 0 end;
    when 'full' then return case when 3 = any (c) and 2 = any (c) then s else 0 end;
    when 'sstr' then return case when (c[1] > 0 and c[2] > 0 and c[3] > 0 and c[4] > 0) or (c[2] > 0 and c[3] > 0 and c[4] > 0 and c[5] > 0) or (c[3] > 0 and c[4] > 0 and c[5] > 0 and c[6] > 0) then 15 else 0 end;
    when 'bstr' then return case when (c[1] > 0 and c[2] > 0 and c[3] > 0 and c[4] > 0 and c[5] > 0) or (c[2] > 0 and c[3] > 0 and c[4] > 0 and c[5] > 0 and c[6] > 0) then 30 else 0 end;
    when 'yacht' then return case when mx = 5 then 50 else 0 end;
    else raise exception '欄の名前がおかしいです';
  end case;
end $$;

create or replace function public.yacht_room_view(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  r public.yacht_rooms;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  select * into r from public.yacht_rooms where id = p_id;
  if r.id is null then return null; end if;
  return jsonb_build_object(
    'id', r.id, 'code', r.code, 'status', r.status, 'host', r.owner = auth.uid(),
    'turn', r.turn, 'round', r.round, 'dice', to_jsonb(r.dice), 'held', to_jsonb(r.held), 'rolls', r.rolls,
    'scene', case when r.scene_no > 0 then jsonb_build_object('no', r.scene_no, 'dice', to_jsonb(r.scene_dice), 'held', to_jsonb(r.scene_held)) end,
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', p.user_id, 'email', p.email, 'seat', p.seat, 'sheet', p.sheet,
        'quiz_ok', p.quiz_ok, 'quiz_n', p.quiz_n, 'quiz_seen', p.quiz_seen, 'me', p.user_id = auth.uid(),
        'avatar', (select pr.avatar from public.profiles pr where pr.user_id = p.user_id)
      ) order by p.seat)
      from public.yacht_room_players p where p.room_id = r.id), '[]'::jsonb)
  );
end $$;

-- ルームを作る（4けたの合言葉）
create or replace function public.yacht_room_create()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_code text;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  update public.yacht_rooms set status = 'closed' where owner = auth.uid() and status in ('wait', 'play');
  loop
    v_code := lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when not exists (select 1 from public.yacht_rooms where code = v_code and status <> 'closed' and created_at > now() - interval '3 hours');
  end loop;
  insert into public.yacht_rooms (code) values (v_code) returning id into v_id;
  insert into public.yacht_room_players (room_id, user_id, email, seat) values (v_id, auth.uid(), lower(auth.jwt() ->> 'email'), 0);
  return public.yacht_room_view(v_id);
end $$;

-- 合言葉で入る（始まる前だけ・6人まで。もう入っているなら、そのまま見る）
create or replace function public.yacht_room_join(p_code text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.yacht_rooms;
  n int;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  select * into r from public.yacht_rooms
  where code = p_code and status <> 'closed' and created_at > now() - interval '3 hours'
  order by created_at desc limit 1;
  if r.id is null then raise exception 'その合言葉のルームはありません'; end if;
  if exists (select 1 from public.yacht_room_players where room_id = r.id and user_id = auth.uid()) then
    return public.yacht_room_view(r.id);
  end if;
  if r.status <> 'wait' then raise exception 'もう始まっています'; end if;
  select count(*) into n from public.yacht_room_players where room_id = r.id;
  if n >= 6 then raise exception '6人でいっぱいです'; end if;
  insert into public.yacht_room_players (room_id, user_id, email, seat)
  values (r.id, auth.uid(), lower(auth.jwt() ->> 'email'), (select coalesce(max(seat), -1) + 1 from public.yacht_room_players where room_id = r.id));
  update public.yacht_rooms set updated_at = now() where id = r.id;
  return public.yacht_room_view(r.id);
end $$;

-- 自分が入っている、いちばん新しいルーム（画面を開き直したとき用）
create or replace function public.yacht_room_mine()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if not public.is_allowed() then return null; end if;
  select r.id into v_id from public.yacht_rooms r join public.yacht_room_players p on p.room_id = r.id
  where p.user_id = auth.uid() and r.status in ('wait', 'play') and r.created_at > now() - interval '3 hours'
  order by r.created_at desc limit 1;
  if v_id is null then return null; end if;
  return public.yacht_room_view(v_id);
end $$;

-- はじめる（作った人だけ）。順番は入った順
create or replace function public.yacht_room_start(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  if not exists (select 1 from public.yacht_rooms where id = p_id and owner = auth.uid() and status = 'wait') then
    return public.yacht_room_view(p_id);
  end if;
  -- 抜けた人がいても順番がとばないように、入った順に 0,1,2… とつけ直す
  update public.yacht_room_players p set seat = s.n
  from (select user_id, row_number() over (order by joined_at) - 1 as n from public.yacht_room_players where room_id = p_id) s
  where p.room_id = p_id and p.user_id = s.user_id;
  update public.yacht_rooms set status = 'play', turn = 0, round = 1, rolls = 0, held = '{f,f,f,f,f}', scene_no = 0, updated_at = now()
  where id = p_id;
  return public.yacht_room_view(p_id);
end $$;

-- 振る（自分の番だけ・1つの番で3回まで）。held は残す目
create or replace function public.yacht_room_roll(p_id uuid, p_held boolean[])
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.yacht_rooms;
  v_seat int;
  d int[];
  h boolean[];
  i int;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  select * into r from public.yacht_rooms where id = p_id for update;
  select seat into v_seat from public.yacht_room_players where room_id = p_id and user_id = auth.uid();
  if r.status <> 'play' or v_seat is distinct from r.turn then raise exception 'いまはあなたの番ではありません'; end if;
  if r.rolls >= 3 then raise exception 'もう3回振りました'; end if;
  -- 1回目は全部振る
  h := case when r.rolls = 0 or p_held is null or array_length(p_held, 1) <> 5 then '{f,f,f,f,f}'::boolean[] else p_held end;
  d := r.dice;
  for i in 1..5 loop
    if not h[i] then d[i] := 1 + floor(random() * 6)::int; end if;
  end loop;
  update public.yacht_rooms set
    dice = d, held = h, rolls = r.rolls + 1, updated_at = now(),
    -- 1〜4個残して振り直したときは、見ている人のクイズの場面にする
    scene_dice = case when r.rolls >= 1 and (select count(*) from unnest(h) x where x) between 1 and 4 then r.dice else scene_dice end,
    scene_held = case when r.rolls >= 1 and (select count(*) from unnest(h) x where x) between 1 and 4 then h else scene_held end,
    scene_no = case when r.rolls >= 1 and (select count(*) from unnest(h) x where x) between 1 and 4 then scene_no + 1 else scene_no end
  where id = p_id;
  return public.yacht_room_view(p_id);
end $$;

-- 次の人の番へ（全員12欄うまったら終わり）
create or replace function public.yacht_room_next(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  n int;
  r public.yacht_rooms;
begin
  select * into r from public.yacht_rooms where id = p_id;
  select count(*) into n from public.yacht_room_players where room_id = p_id;
  if r.turn + 1 >= n then
    if r.round >= 12 then
      update public.yacht_rooms set status = 'done', rolls = 0, updated_at = now() where id = p_id;
      return;
    end if;
    update public.yacht_rooms set turn = 0, round = r.round + 1, rolls = 0, held = '{f,f,f,f,f}', updated_at = now() where id = p_id;
  else
    update public.yacht_rooms set turn = r.turn + 1, rolls = 0, held = '{f,f,f,f,f}', updated_at = now() where id = p_id;
  end if;
end $$;

-- 欄に点を書く（自分の番・1回以上振ったあと）
create or replace function public.yacht_room_score(p_id uuid, p_cat text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.yacht_rooms;
  p public.yacht_room_players;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  select * into r from public.yacht_rooms where id = p_id for update;
  select * into p from public.yacht_room_players where room_id = p_id and user_id = auth.uid();
  if r.status <> 'play' or p.seat is distinct from r.turn then raise exception 'いまはあなたの番ではありません'; end if;
  if r.rolls < 1 then raise exception '先にサイコロを振ってください'; end if;
  if p.sheet ? p_cat then raise exception 'その欄はもう使いました'; end if;
  update public.yacht_room_players set sheet = sheet || jsonb_build_object(p_cat, public.yacht_score(p_cat, r.dice))
  where room_id = p_id and user_id = auth.uid();
  perform public.yacht_room_next(p_id);
  return public.yacht_room_view(p_id);
end $$;

-- 作った人が、止まっている人の番を代わりに進める（振っていれば点の高い欄、振っていなければ空いている欄に0点）
create or replace function public.yacht_room_skip(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.yacht_rooms;
  p public.yacht_room_players;
  v_cat text;
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  select * into r from public.yacht_rooms where id = p_id and owner = auth.uid() for update;
  if r.id is null or r.status <> 'play' then raise exception 'できません'; end if;
  select * into p from public.yacht_room_players where room_id = p_id and seat = r.turn;
  select c into v_cat from unnest(array['ones', 'twos', 'threes', 'fours', 'fives', 'sixes', 'choice', 'four', 'full', 'sstr', 'bstr', 'yacht']) with ordinality as t(c, o)
  where not (p.sheet ? c)
  order by case when r.rolls > 0 then public.yacht_score(c, r.dice) else 0 end desc, o
  limit 1;
  update public.yacht_room_players set sheet = sheet || jsonb_build_object(v_cat, case when r.rolls > 0 then public.yacht_score(v_cat, r.dice) else 0 end)
  where room_id = p_id and seat = r.turn;
  perform public.yacht_room_next(p_id);
  return public.yacht_room_view(p_id);
end $$;

-- 見ている人の確率クイズの結果（同じ場面は1回だけ数える）
create or replace function public.yacht_room_quiz(p_id uuid, p_no int, p_ok boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  update public.yacht_room_players set quiz_n = quiz_n + 1, quiz_ok = quiz_ok + case when p_ok then 1 else 0 end, quiz_seen = p_no
  where room_id = p_id and user_id = auth.uid() and quiz_seen < p_no
    and p_no <= (select scene_no from public.yacht_rooms where id = p_id);
end $$;

-- 抜ける（始まる前だけ）／作った人が閉じる
create or replace function public.yacht_room_leave(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_allowed() then raise exception 'メンバーのみ'; end if;
  if exists (select 1 from public.yacht_rooms where id = p_id and owner = auth.uid()) then
    update public.yacht_rooms set status = 'closed' where id = p_id;
  else
    delete from public.yacht_room_players p using public.yacht_rooms r
    where p.room_id = p_id and p.user_id = auth.uid() and r.id = p_id and r.status = 'wait';
  end if;
end $$;

-- ---------- 今日の単元（先生が配る。生徒のホームの「次にやること」に出る。2026-12-14） ----------
create table if not exists public.today_unit (
  id int primary key default 1 check (id = 1),
  subject text,
  unit text,
  label text,
  set_at timestamptz
);
insert into public.today_unit (id) values (1) on conflict do nothing;
alter table public.today_unit enable row level security; -- 直接は読めない（下の関数から）

-- 今日（日本時間）配った単元。きのう以前のものは出さない
create or replace function public.today_unit_get()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.is_allowed() and t.unit is not null and (t.set_at at time zone 'Asia/Tokyo')::date = (now() at time zone 'Asia/Tokyo')::date
    then jsonb_build_object('subject', t.subject, 'unit', t.unit, 'label', t.label, 'at', t.set_at) end
  from public.today_unit t where t.id = 1;
$$;

-- 講師：今日の単元を配る（p_unit が null ならやめる）
create or replace function public.admin_today_unit_set(p_subject text, p_unit text, p_label text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception '講師のみ'; end if;
  update public.today_unit set subject = left(p_subject, 20), unit = left(p_unit, 60), label = left(p_label, 80),
    set_at = case when p_unit is null then null else now() end
  where id = 1;
  return public.today_unit_get();
end $$;

-- 単元ごとの自分の練習（練習の星に使う）：{unit: {n: 回数, best: いちばんよかった正解率%}}。5問以上の練習だけ数える
create or replace function public.unit_stats_mine()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.is_allowed() then coalesce((
    select jsonb_object_agg(kind, jsonb_build_object('n', n, 'best', best)) from (
      select kind, count(*) n, max(round(correct * 100.0 / total)) best
      from public.activity where user_id = auth.uid() and total >= 5 and kind not in ('battle', 'daily', 'mix')
      group by kind) t), '{}'::jsonb) else '{}'::jsonb end;
$$;
