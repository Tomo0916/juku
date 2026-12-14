# juku（学習アプリ・旧 englishwords）— Claude 向けメモ

- 利用者（先生）は GUI 派。手順は画面操作で、細かく書く。返答は日本語
- 変更は `claude/…` ブランチに push してプルリクエストを作る。main に直接 push しない
- **PR は Claude がマージしてよい**（2026-11-30 先生の許可）。build と lint を通してから `gh api -X PUT repos/Tomo0916/juku/pulls/<n>/merge -f merge_method=merge`。結果だけ報告する
- PR を作る前に、前の PR が Merge 済みか確認する（Merge 後に同じブランチへ足しても main に入らない → 新しい PR）
- **ユーザーに見える改善をしたら、同じ PR で `src/changelog.ts` の先頭にお知らせを足す**（生徒向けのやさしい言葉で。講師だけの機能は `audience: 'teacher'`）
- 教材データ（data/、words の CSV）は著作物なので GitHub に置かない。secret key・Google の鍵を扱わない
- Supabase の SQL を変えたら `supabase/*.sql` に入れ、ローカルの Postgres で試してから、**Claude が Supabase の連携（MCP）で本番に流してよい**（2026-12-07 先生の許可）。塾アプリの本番は project `ulsnntrtbclygydczmys`（Tomo0916's Project）。約束：
  - 流すのは何度流しても壊れない形（`if not exists`・`create or replace`・古い引数の `drop function if exists`）だけ。流したあと関数・列ができたか確かめ、何を流したか短く報告する
  - テーブルや生徒のデータを消す・まとめて書き換えるなど取り返しのつかない操作は、必ず先に先生に確認する
  - `sql-practice` のプロジェクト（loorhhcregunatxirand）は先生の指示がない限りさわらない
  - secret key は今までどおり扱わない（連携はログインでの許可なので鍵はいらない）

- 学習アプリ化（2026-11-30）：ホームに英語／数学／社会のタブ。社会（日本地理）は `src/social/geo.ts`（地図は @svg-maps/japan、CC BY 4.0 なのでクレジットを消さない）。数学の証明問題は `src/math/proof/`（Tomo0916/proof の js から移したもの。`gen.ts` は intro.js の問題づくり部分）。元のアプリを直したら、こちらも合わせる
- バトル・アバター・表彰・対戦ルーム・学習の記録・宿題・確認テストの SQL は `supabase/battle.sql`（変えたら先生に再実行を頼む）
- 教科の中身：英語（Supabase の words）、数学（`src/math/`：calc.ts 計算・more.ts 4択・proof/ 証明）、社会（`src/social/geo.ts` 日本地理、`src/subjects/social.ts` 世界地理・歴史）、理科（`src/subjects/science.ts`）、国語（`src/subjects/japanese.ts`）。一問一答は `registerUnits` で足すだけで、練習・確認テスト・バトル・宿題・今日の1問に出る
- フォルダ名に `data` を使わない（.gitignore で GitHub に上がらず、公開のビルドが失敗する）。大きな変更のあとは、新しく clone して npm ci → npm run build で確かめる
- 教科書（東大阪市・2026年度）：国語＝光村、数学＝啓林館、理科＝啓林館、地理＝帝国、歴史＝日文、英語＝三省堂。単元は教科書の章の順・名前に合わせる。数学の章ごとの自動問題は `src/subjects/math.ts`（`gen`）、理科・社会・国語は `lines()` の1行1問（問題|正解|誤1|誤2|誤3|解説）。単元の id は宿題・記録・合格に残るので変えない
- リポジトリ名は 2026-11-30 に englishwords → juku に変更。公開は https://tomo0916.github.io/juku/（base はワークフローがリポジトリ名から自動で決める）。ニックネームのログイン用ドメイン `nick.englishwords.local` は変えない（変えると全員ログインできなくなる）
- ヨット（`src/math/yacht/`・`Yacht.tsx`・`YachtRoom.tsx`、SQL は battle.sql の yacht_*）は 2026-12-07 先生の指示でしまってある。`src/features.ts` の `YACHT_ENABLED` を true にすると数学のタブに出る（出すときはお知らせも足す）
- バトルは SQLアプリ（Tomo0916/sql-practice）のバトルに合わせている（2026-12-07）：チーム戦／個人戦／ボス戦（mode raid）。ボス戦の計算はサーバーの `raid_state`（battle_log の時刻から毎回同じ結果）、決着は `raid_check`。先生の技は `admin_battle_act`（acts）。1問ごとの記録 `battle_log`（q・a つき）から先生の「みんながつまずいた問題」`admin_battle_stats`。部品は `BattleRaid.tsx`（盤面・みんなの活躍・参加者の様子・演出・QR・技）、効果音 `src/fx/sound.ts`、ボスの絵 `src/boss/art.tsx`
- 作り直し（2026-12-14・案C みがいた版、見本は Design の「学習アプリ 作り直しの見本」）：クリーム色・丸い文字（M PLUS Rounded 1c／Zen Maru Gothic）・立体ボタン。下のメニュー `TabBar`（ホーム／練習／バトル／トロフィー／わたし）。ホームは `HomeHub`（次にやること＝バトル→今日の単元→宿題→つづき）、練習は左に教科＋今までの教科ページ、トロフィーは `TrophyPage`。問題を出す部品は `useFocusMode()`（src/focus.ts）を呼ぶと、上のバー・下のメニュー・教科の列がかくれる。解く画面の上の段は `SolveTop`
- XP とレベル（案2）：正解+1・バトル参加+20・表彰+30・単元ボス合格+50・学習した日+10、次のレベルまで レベル×100。サーバーの `xp_mine`／`xp_total`（記録から毎回計算、表は持たない）。単元の星は `unit_stats_mine` と確認テストの合格（★★★）。今日の単元は `today_unit`（`admin_today_unit_set`）
- 先生の画面：講師用ページ →「バトルの司令室」（`CommandRoom`：前回の設定 `battle-last-create` でワンタッチ、今日のバトル、つまずいた問題の解説）。授業はほぼバトル
