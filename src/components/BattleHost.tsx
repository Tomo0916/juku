import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  type Battle,
  SUBJECT_KINDS,
  type Subject,
  type BattleKind,
  KIND_INFO,
  TEAM_NAMES,
  adminAwards,
  adminClose,
  adminFinalize,
  awards,
  adminCreate,
  adminFinish,
  adminExtend,
  adminPublish,
  isPublished,
  adminLatest,
  adminMove,
  adminStart,
  adminAct,
  adminRebalance,
  adminStats,
  type BattleStats,
  raidCheck,
  BONUS_INFO,
  type Bonus,
  ranking,
  fetchBattle,
  joinBattle,
  isHiddenNow,
  isLastChance,
  livePhase,
  mmss,
  msLeft,
  msToStart,
  playerName,
  teamName,
} from '../battle'
import { SUBJECT_LABEL } from '../battle'
import type { Word } from '../types'
import { REGIONS } from '../social/geo'
import { UNITS } from '../subjects/units'
import { ArrowLeft, Maximize, Megaphone, Play, Plus, RotateCcw, Square, Swords, Trophy } from '../icons'
import { Play as PlayBoard } from './Battle'
import { CommandRoom } from './CommandRoom'
import { Awards, RankList } from './BattleParts'
import { BigFx, FeedList, JoinQr, RaidBoard, RaidResult, SkillPanel, SoundToggle, WatchPanel, raidNextSec } from './BattleRaid'
import { BOSS_NAME, BossArt, CPU_SKINS, TEACHER_SKINS, autoSkin, bossSkin } from '../boss/art'
import { sfx, unlock } from '../fx/sound'
import { Avatar } from '../avatar/Avatar'

const SETUP_KEY = 'battle-setup-v1'
interface Setup {
  subject: Subject
  round: number | 'all'
  from: number
  to: number
  kinds: BattleKind[]
  sec: number
  mode: 'team' | 'solo' | 'raid'
  teams: number
  /** 生徒が問題の種類を選ぶ（SQLアプリの形） */
  pick: boolean
  /** ボーナス */
  bonus: Bonus
  /** ボス戦 */
  boss: 'cpu' | 'teacher'
  level: 'easy' | 'normal' | 'hard'
  skin: string
  gim: boolean
  hideLast: boolean
  /** 結果は先生が「結果を生徒に見せる」を押してから */
  hold: boolean
  /** 社会：地方（REGIONS の番号） */
  regions: number[]
  fun: boolean
  handicap: boolean
  /** 一問一答の単元 */
  units: string[]
}
const DEFAULT_SETUP: Setup = { subject: 'english', round: 1, from: 1, to: 100, kinds: [...SUBJECT_KINDS.english], sec: 180, mode: 'team', teams: 2, hideLast: true, regions: [0], fun: true, handicap: false, units: [], boss: 'cpu', level: 'normal', skin: 'auto', gim: true, pick: true, bonus: { ch: true, speed: true, streak: true, last: true }, hold: true }
type CreateOpts = Parameters<typeof adminCreate>[0]
const LAST_KEY = 'battle-last-create'

function loadSetup(): Setup {
  try {
    return { ...DEFAULT_SETUP, ...(JSON.parse(localStorage.getItem(SETUP_KEY) ?? 'null') as Partial<Setup> | null) }
  } catch {
    return DEFAULT_SETUP
  }
}

/** 講師：バトルを作る → 参加者を待つ → スタート → 途中経過（プロジェクター用）→ 結果 */
export function BattleHost({ words, onBack }: { words: Word[]; onBack: () => void }) {
  const [b, setB] = useState<Battle | null | undefined>(undefined)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [, tick] = useState(0)

  const load = useCallback(async (id?: string) => {
    try {
      setB(id ? await fetchBattle(id) : await adminLatest())
      setErr('')
    } catch (e) {
      setErr(String((e as Error).message ?? e))
    }
  }, [])
  useEffect(() => void load(), [load])
  const phase = b ? livePhase(b) : null
  useEffect(() => {
    if (!b || phase === 'closed') return
    // 終わってすぐは集計（表彰の記録）があるので、サーバーの結果がそろうまでは2秒ごと
    const settled = phase === 'done' && b.phase === 'done' && !b.hidden && sent.current === b.id
    const t = setInterval(() => void load(b.id), settled ? 5000 : 2000)
    return () => clearInterval(t)
  }, [b?.id, phase, load, b?.phase, b?.hidden]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(t)
  }, [])
  // 表彰を記録する（集計が終わってから1回だけ）。
  // サーバーが「終わった」と返した、隠していない結果で計算する（最後の1分を隠す設定のとき、隠れたままの点数で計算しないように）
  const sent = useRef('')
  const [awardErr, setAwardErr] = useState('')
  const aggregated = !!b && phase === 'done' && b.phase === 'done' && !b.hidden && msLeft(b) <= -4000 && b.players.some((p) => p.answered != null)
  useEffect(() => {
    if (!b || !aggregated || sent.current === b.id) return
    sent.current = b.id
    void adminAwards(b.id, awards(b))
      .then(() => adminFinalize(b.id))
      .then(() => setAwardErr(''))
      .catch((e: Error) => {
        sent.current = ''
        setAwardErr(e.message)
      })
  }, [aggregated, b])

  /** 作る（同じ設定で「もう一度」できるように覚えておく） */
  const createAgain = async (o: CreateOpts) => {
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify(o))
    } catch {
      /* ignore */
    }
    const id = await adminCreate(o)
    return id ? fetchBattle(id) : null
  }
  const lastOpts = (): CreateOpts | null => {
    try {
      return JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null') as CreateOpts | null
    } catch {
      return null
    }
  }
  // 司令室から「細かく決める」を押したとき
  const [custom, setCustom] = useState(false)
  const act = async (f: () => Promise<Battle | null | void>) => {
    unlock()
    setBusy(true)
    try {
      const v = await f()
      if (v) setB(v)
    } catch (e) {
      window.alert(`うまくいきませんでした：${(e as Error).message}`)
    }
    setBusy(false)
  }

  const fx = useBattleFx(b ?? null, phase)
  // 先生も解く（ライバルとして参加している）
  const teacherIn = !!b?.players.some((p) => p.me)
  const range = useMemo(() => (b ? b.word_ids.map((i) => words.find((w) => w.id === i)).filter((w): w is Word => !!w) : []), [b?.id, words]) // eslint-disable-line react-hooks/exhaustive-deps
  // ボス戦：クラスのHPが0になったら決着を記録してもらう
  useEffect(() => {
    if (b?.mode === 'raid' && phase === 'run' && b.raid && b.raid.party <= 0 && b.raid.win == null) void raidCheck(b.id)
  }, [b, phase])
  // 結果：みんながつまずいた問題・種類ごとの正解率
  const [stats, setStats] = useState<BattleStats | null>(null)
  useEffect(() => {
    if (!b || !aggregated) return
    void adminStats(b.id).then(setStats)
  }, [aggregated, b?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  if (b === undefined) return <div className="center">{err ? `読み込めませんでした：${err}（supabase/battle.sql を実行したか確認してください）` : '読み込み中…'}</div>

  if (!b || phase === 'closed')
    return custom || !lastOpts() ? (
      <SetupForm words={words} busy={busy} onBack={custom && lastOpts() ? () => setCustom(false) : onBack} onCreate={(o) => act(() => createAgain(o))} />
    ) : (
      <div className="battle-host">
        <div className="list-top">
          <button className="ghost" onClick={onBack}>
            <ArrowLeft size={18} /> 戻る
          </button>
        </div>
        <CommandRoom last={lastOpts()} busy={busy} onQuick={(o) => void act(() => createAgain(o))} onCustom={() => setCustom(true)} />
      </div>
    )

  const full = () => void document.documentElement.requestFullscreen?.().catch(() => {})
  return (
    <div className="battle-host">
      <div className="battle-top">
        <button className="ghost" onClick={onBack}>
          <ArrowLeft size={18} /> 講師用ページ
        </button>
        <b>{SUBJECT_LABEL[b.subject ?? 'english'].replace('英語', '英単語')}バトル{b.title ? `：${b.title}` : ''}</b>
        <SoundToggle />
        <button className="ghost" onClick={full} aria-label="全画面">
          <Maximize size={18} /> 全画面
        </button>
      </div>
      {err && <p className="error fine">通信がうまくいっていません：{err}</p>}
      <BigFx fx={fx} />

      {phase === 'ready' && (
        <>
          <div className="host-ready-top">
            <JoinQr />
            <div className="host-big">
              <span>アプリを開き、ホームの「次にやること」か、下のメニューのバトルボタンから「参加する」</span>
              <b>参加 {b.players.filter((p) => !p.teacher).length}人</b>
              {b.mode === 'raid' && (
                <div className="host-boss-preview">
                  <BossArt skin={bossSkin(b)} size={96} className={`lv-${b.level ?? 'normal'}`} />
                  <span>
                    ボス：{BOSS_NAME[bossSkin(b)]}（{b.level === 'easy' ? 'やさしい' : b.level === 'hard' ? 'つよい' : 'ふつう'}）
                    <br />
                    <small className="fine">HPは参加者のこれまでの成績から、スタートのときに決まります</small>
                  </span>
                </div>
              )}
              <small className="fine">先生も解くときは、別のタブ（またはスマホ）で生徒用の画面を開いて参加してください。先生は順位・表彰・ボスのHPに入りません。</small>
            </div>
          </div>
          {b.mode === 'team' ? (
            <div className="host-teams">
              {Array.from({ length: b.teams }, (_, t) => (
                <div key={t} className={`host-team t${t}`}>
                  <h3>
                    {teamName(t)}（{b.players.filter((p) => p.team === t).length}人）
                  </h3>
                  <ul>
                    {b.players
                      .filter((p) => p.team === t)
                      .map((p) => (
                        <li key={p.user_id}>
                          <button title="タップで次のチームへ" disabled={busy} onClick={() => void act(() => adminMove(b.id, p.user_id, (t + 1) % b.teams))}>
                            <Avatar value={p.avatar} size={22} />
                            {playerName(p.email)}
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <ul className="host-names">
              {b.players.map((p) => (
                <li key={p.user_id}>
                  <Avatar value={p.avatar} size={22} />
                  {playerName(p.email)}
                </li>
              ))}
            </ul>
          )}
          {b.mode === 'team' && (
            <p className="fine">
              名前をタップすると、となりのチームに移せます。
              <button className="ghost small" disabled={busy} onClick={() => void act(() => adminRebalance(b.id))}>
                実力で組み直す
              </button>
              （これまでのバトルの強さで、チームの力が同じくらいになるように分けます）
            </p>
          )}
          <div className="row host-actions">
            <button className="ghost" disabled={busy} onClick={() => void act(async () => (await adminClose(b.id), setB(null)))}>
              設定にもどる
            </button>
            <button className="start-btn" disabled={busy || !b.players.length} onClick={() => void act(() => adminStart(b.id))}>
              <Play size={18} fill="currentColor" /> スタート
            </button>
          </div>
        </>
      )}

      {phase === 'countdown' && (
        <div className="battle-count huge">
          <span>まもなくスタート</span>
          <b>{Math.max(1, Math.ceil(msToStart(b) / 1000))}</b>
        </div>
      )}

      {phase === 'run' && (
        <>
          <div className={`host-timer ${msLeft(b) < 10_000 ? 'hurry' : ''}`}>{mmss(msLeft(b))}</div>
          {isHiddenNow(b) && <p className="host-secret">最後の1分！ 順位はひみつ</p>}
          {isLastChance(b) && <p className="host-secret last">ラストチャンス！ 正解すると点数2倍</p>}
          {b.mode === 'raid' ? (
            <>
              <RaidBoard b={b} big />
              <SkillPanel b={b} busy={busy} onUse={(k, v) => void act(() => adminAct(b.id, k, v)).then(() => sfx.skill())} />
              <div className="host-two">
                <RankList b={b} big limit={8} />
                <FeedList b={b} big max={6} />
              </div>
            </>
          ) : (
            <div className="host-two">
              <RankList b={b} big limit={b.mode === 'solo' ? 10 : undefined} />
              <FeedList b={b} big max={6} />
            </div>
          )}
          {teacherIn && (
            <section className="host-play">
              <h3>先生も解く{b.mode !== 'raid' ? '（ライバル）' : b.boss === 'teacher' ? '（正解の点数が技のエネルギーに）' : '（クラスの仲間として）'}</h3>
              <PlayBoard b={b} range={range} pool={words} myTeam={-1} onWrong={() => {}} onMiss={() => {}} />
            </section>
          )}
          <WatchPanel b={b} />
          <div className="row host-actions">
            {!teacherIn && (
              <button className="ghost" disabled={busy} onClick={() => void act(() => joinBattle(b.id))}>
                <Swords size={16} /> 先生も解く
              </button>
            )}
            {!(b.mode === 'raid' && b.raid?.win != null) && (
              <button className="ghost" disabled={busy} onClick={() => void act(() => adminExtend(b.id, 60))}>
                <Plus size={16} /> 1分のばす
              </button>
            )}
            <button
              className="stop-btn"
              disabled={busy}
              onClick={() => window.confirm('時間を待たずに終わりにしますか？') && void act(() => adminFinish(b.id))}
            >
              <Square size={16} fill="currentColor" /> ここで終わる
            </button>
          </div>
        </>
      )}

      {phase === 'done' && (
        <>
          <div className="result-head big">
            <Trophy size={44} />
            <b>結果発表</b>
          </div>
          {msLeft(b) > -4000 ? (
            <div className="battle-count small">集計中…</div>
          ) : (
            <>
              {b.mode === 'raid' && <RaidResult b={b} big />}
              <Awards b={b} big />
              <RankList b={b} big />
              {stats && <StatsView stats={stats} />}
            </>
          )}
          {awardErr && <p className="error">表彰の記録がまだできていません（自動でやり直しています）：{awardErr}</p>}
          {!isPublished(b) && msLeft(b) <= -4000 && (
            <div className="publish-box">
              <p>生徒の画面は「結果発表を待っています」のままです。みんなで結果を見たら、押してください。</p>
              <button className="start-btn" disabled={busy} onClick={() => void act(() => adminPublish(b.id))}>
                <Megaphone size={18} /> 結果を生徒に見せる
              </button>
            </div>
          )}
          <div className="row host-actions">
            {lastOpts() && (
              <button className="ghost" disabled={busy} onClick={() => window.confirm('同じ設定で、もう一度バトルを開きますか？（参加の受付から）') && void act(() => createAgain(lastOpts()!))}>
                <RotateCcw size={16} /> 同じ設定でもう一度
              </button>
            )}
            <button className="primary" disabled={busy} onClick={() => void act(async () => (await adminClose(b.id), setB(null)))}>
              バトルを閉じて、次の設定へ
            </button>
          </div>
          <p className="fine">閉じると、生徒のホームからバトルの案内が消えます（結果も生徒に見えるようになります）。</p>
        </>
      )}
    </div>
  )
}

function SetupForm({ words, busy, onBack, onCreate }: { words: Word[]; busy: boolean; onBack: () => void; onCreate: (o: Parameters<typeof adminCreate>[0]) => void }) {
  const [s, setS] = useState<Setup>(loadSetup)
  const set = (p: Partial<Setup>) =>
    setS((cur) => {
      const n = { ...cur, ...p }
      try {
        localStorage.setItem(SETUP_KEY, JSON.stringify(n))
      } catch {
        /* ignore */
      }
      return n
    })
  const rounds = useMemo(() => [...new Set(words.map((w) => w.round))].sort((a, c) => a - c), [words])
  const pickRound = (r: number | 'all') => {
    const ws = words.filter((w) => r === 'all' || w.round === r)
    set({ round: r, from: Math.min(...ws.map((w) => w.id)), to: Math.max(...ws.map((w) => w.id)) })
  }
  const ids = words.filter((w) => w.id >= s.from && w.id <= s.to && (s.round === 'all' || w.round === s.round)).map((w) => w.id)
  const kinds = s.kinds.filter((k) => SUBJECT_KINDS[s.subject].includes(k))
  const title =
    s.subject === 'math'
      ? kinds.map((k) => KIND_INFO[k].label).join('・')
      : s.subject !== 'english'
        ? [
            ...(kinds.some((k) => k !== 'qa') ? s.regions.map((i) => REGIONS[i].label.replace('地方', '')) : []),
            ...(kinds.includes('qa') ? s.units.map((id) => UNITS.find((u) => u.id === id)?.label ?? '') : []),
          ].join('・')
        : s.round === 'all'
        ? `No.${s.from}〜${s.to}`
        : s.round === 13
          ? `付録`
          : `ROUND ${s.round}（No.${s.from}〜${s.to}）`
  const unitsOk = s.subject !== 'english' && kinds.includes('qa') ? s.units.some((id) => UNITS.find((u) => u.id === id)?.subject === s.subject) : true
  const regionsOk = s.subject === 'social' && kinds.some((k) => k !== 'qa') ? s.regions.length > 0 : true
  const ok = (s.subject !== 'english' || ids.length >= 4) && kinds.length > 0 && unitsOk && regionsOk

  return (
    <div className="battle-setup admin">
      <div className="list-top">
        <button className="ghost" onClick={onBack}>
          <ArrowLeft size={18} /> 戻る
        </button>
        <h2>バトルを開く</h2>
      </div>

      <section>
        <h3>教科</h3>
        <div className="seg">
          {(['english', 'math', 'social', 'science', 'japanese'] as Subject[]).filter((sub) => !['science', 'japanese'].includes(sub) || UNITS.some((u) => u.subject === sub)).map((sub) => (
            <button key={sub} className={s.subject === sub ? 'on' : ''} onClick={() => set({ subject: sub, kinds: SUBJECT_KINDS[sub].filter((k) => sub !== 'math' || k !== 'qa') })}>
              {sub === 'english' ? '英語（英単語）' : sub === 'math' ? '数学（計算・証明）' : sub === 'social' ? '社会' : sub === 'science' ? '理科' : '国語'}
            </button>
          ))}
        </div>
      </section>

      {s.subject === 'english' && <section>
        <h3>出題範囲</h3>
        <div className="seg wrap">
          {rounds.map((r) => (
            <button key={r} className={s.round === r ? 'on' : ''} onClick={() => pickRound(r)}>
              {r === 13 ? '付録' : `ROUND ${r}`}
            </button>
          ))}
          <button className={s.round === 'all' ? 'on' : ''} onClick={() => pickRound('all')}>
            すべて
          </button>
        </div>
        {s.round !== 13 && (
          <div className="range-row">
            No.
            <input type="number" inputMode="numeric" value={s.from} onChange={(e) => set({ from: Number(e.target.value) })} />〜
            <input type="number" inputMode="numeric" value={s.to} onChange={(e) => set({ to: Number(e.target.value) })} />
            <span className="fine">（{ids.length}語）</span>
          </div>
        )}
      </section>}

      {s.subject !== 'english' && kinds.includes('qa') && (
        <section>
          <h3>一問一答の単元</h3>
          <div className="seg wrap">
            {UNITS.filter((u) => u.subject === s.subject).map((u) => (
              <button key={u.id} className={s.units.includes(u.id) ? 'on' : ''} onClick={() => set({ units: s.units.includes(u.id) ? s.units.filter((x) => x !== u.id) : [...s.units, u.id] })}>
                {u.field}：{u.label}
              </button>
            ))}
          </div>
        </section>
      )}
      {s.subject === 'social' && kinds.some((k) => k !== 'qa') && (
        <section>
          <h3>地方（日本地理）</h3>
          <div className="seg wrap">
            {REGIONS.map((r, i) => (
              <button key={r.key} className={s.regions.includes(i) ? 'on' : ''} onClick={() => set({ regions: s.regions.includes(i) ? s.regions.filter((x) => x !== i) : [...s.regions, i].sort() })}>
                {r.label}
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3>問題の種類</h3>
        {SUBJECT_KINDS[s.subject].map((k) => (
          <label key={k} className="toggle">
            <input
              type="checkbox"
              checked={s.kinds.includes(k)}
              onChange={(e) => set({ kinds: e.target.checked ? SUBJECT_KINDS[s.subject].filter((x) => x === k || s.kinds.includes(x)) : s.kinds.filter((x) => x !== k) })}
            />
            {KIND_INFO[k].label}（{KIND_INFO[k].detail}）{KIND_INFO[k].pts}点
          </label>
        ))}
      </section>

      <section>
        <h3>制限時間</h3>
        <div className="seg">
          {[60, 120, 180, 300, 420, 600].map((x) => (
            <button key={x} className={s.sec === x ? 'on' : ''} onClick={() => set({ sec: x })}>
              {x / 60}分
            </button>
          ))}
        </div>
      </section>

      <section>
        <h3>対戦のしかた</h3>
        <div className="seg">
          <button className={s.mode === 'team' ? 'on' : ''} onClick={() => set({ mode: 'team' })}>
            チーム戦
          </button>
          <button className={s.mode === 'solo' ? 'on' : ''} onClick={() => set({ mode: 'solo' })}>
            個人戦
          </button>
          <button className={s.mode === 'raid' ? 'on' : ''} onClick={() => set({ mode: 'raid' })}>
            ボス戦
          </button>
        </div>
        {s.mode === 'raid' && (
          <div className="raid-setup">
            <p className="fine">クラス全員でボスを倒します。正解の点がボスへのダメージ、まちがえるとクラスのHPが少しへります。ボスは30秒ごとに攻撃してきます。</p>
            <div className="seg">
              <button className={s.boss === 'cpu' ? 'on' : ''} onClick={() => set({ boss: 'cpu', skin: 'auto' })}>
                モンスター（CPU）
              </button>
              <button className={s.boss === 'teacher' ? 'on' : ''} onClick={() => set({ boss: 'teacher', skin: 'auto' })}>
                先生がボス
              </button>
            </div>
            {s.boss === 'teacher' && <p className="fine">先生がボスのときは、ボスの攻撃は先生が技のボタンで出します（攻撃・必殺技・弱点チェンジ）。</p>}
            <div className="seg">
              {(['easy', 'normal', 'hard'] as const).map((l) => (
                <button key={l} className={s.level === l ? 'on' : ''} onClick={() => set({ level: l })}>
                  {l === 'easy' ? 'やさしい' : l === 'normal' ? 'ふつう' : 'つよい'}
                </button>
              ))}
            </div>
            <p className="fine">ボスのHPは、参加した生徒それぞれの「これまでのバトルの1分あたりの点」から自動で決めます（やさしい 0.8倍・ふつう 0.95倍・つよい 1.1倍）。</p>
            <p className="fine">ボスの姿（おまかせ＝{s.boss === 'cpu' ? '教科に合わせて' : 'その日の気分で'}選びます）</p>
            <div className="boss-pick">
                <button className={s.skin === 'auto' ? 'on' : ''} onClick={() => set({ skin: 'auto' })}>
                  おまかせ
                </button>
                {(s.boss === 'cpu' ? CPU_SKINS : TEACHER_SKINS).map((k) => (
                  <button key={k} className={s.skin === k ? 'on' : ''} onClick={() => set({ skin: k })}>
                    <BossArt skin={k} size={48} />
                    <small>{BOSS_NAME[k]}</small>
                  </button>
                ))}
              </div>
            <label className="toggle">
              <input type="checkbox" checked={s.gim} onChange={(e) => set({ gim: e.target.checked })} />
              ボスの仕掛け：弱点（1分ごとに変わる問題の種類はダメージ2倍）・怒り（HPが半分を切ると攻撃が速くなる）・必殺技（10秒前に予告。その間にみんなで攻撃するとひるんで半分）・手下（HPが 3/4 と 3/10 で呼ぶ。手下がいる間は、ダメージの半分が手下へ）・封印（45秒から90秒ごとに、1つの種類が20秒使えない）
            </label>
          </div>
        )}
        {s.mode === 'team' && (
          <div className="seg">
            {[2, 3, 4, 5, 6].map((n) => (
              <button key={n} className={s.teams === n ? 'on' : ''} onClick={() => set({ teams: n })}>
                {n}チーム
              </button>
            ))}
          </div>
        )}
        {s.mode === 'team' && (
          <p className="fine">
            {TEAM_NAMES.slice(0, s.teams).join('・')}。参加した順に、人数がそろうように自動で分けます（あとで先生が移せます）。順位はチームの平均点で決まります。
          </p>
        )}
        {s.mode !== 'raid' && (
          <label className="toggle">
            <input type="checkbox" checked={s.hideLast} disabled={s.sec <= 90} onChange={(e) => set({ hideLast: e.target.checked })} />
            最後の1分は順位を隠す（2分以上のとき）
          </label>
        )}
        <label className="toggle">
          <input type="checkbox" checked={s.hold} onChange={(e) => set({ hold: e.target.checked })} />
          結果は、先生が「結果を生徒に見せる」を押してから生徒に出す
        </label>
      </section>

      <section>
        <h3>問題の出し方</h3>
        <div className="seg">
          <button className={s.pick ? 'on' : ''} onClick={() => set({ pick: true })}>
            生徒が種類を選ぶ
          </button>
          <button className={!s.pick ? 'on' : ''} onClick={() => set({ pick: false })}>
            自動でまぜる
          </button>
        </div>
        <p className="fine">
          {s.pick
            ? '生徒の画面の上に種類のボタンが並び、むずかしい種類ほど高い点。4択は1回だけで、まちがえると8秒お休み。計算・スペルは直してもう一度。「別の問題にする」で飛ばせます（点は減りません）。'
            : '選んだ種類から自動でまぜて出します（今までの形）。'}
        </p>
        <h4>ボーナス</h4>
        {(Object.keys(BONUS_INFO) as (keyof Bonus)[]).map((k) => (
          <label key={k} className="toggle">
            <input type="checkbox" checked={!!s.bonus[k]} onChange={(e) => set({ bonus: { ...s.bonus, [k]: e.target.checked } })} />
            <b>{BONUS_INFO[k].label}</b>：{BONUS_INFO[k].detail}
          </label>
        ))}
      </section>

      <section>
        <h3>ゲームのルール</h3>
        <label className="toggle">
          <input type="checkbox" checked={s.fun} onChange={(e) => set({ fun: e.target.checked })} />
          運の要素：ラッキー問題（ときどき点数2倍）・ラストチャンス（最後の30秒は2倍。ボーナスの「ラスト1分×2」があるときはそちら）・シールド（5連続正解でもらえ、ミスしても連続が切れない）
        </label>
        <label className="toggle">
          <input type="checkbox" checked={s.handicap} onChange={(e) => set({ handicap: e.target.checked })} />
          ハンデ：これまでのバトルの成績に合わせて、得点の倍率を0.7〜1.3倍にする（得意な子は低め）
        </label>
      </section>

      <button
        className="primary big-btn"
        disabled={!ok || busy}
        onClick={() => onCreate({ subject: s.subject, mode: s.mode, teams: s.teams, ids: s.subject === 'english' ? ids : s.subject === 'social' ? s.regions : [], units: s.units.filter((id) => UNITS.find((u) => u.id === id)?.subject === s.subject), kinds, sec: s.sec, hideLast: s.hideLast && s.sec > 90, title, fun: s.fun, handicap: s.handicap, pick: s.pick, bonus: s.bonus, hold: s.hold, boss: s.boss, level: s.level, skin: s.mode === 'raid' ? (s.skin !== 'auto' ? s.skin : autoSkin(s.boss, s.subject)) : null, gim: s.gim })}
      >
        バトルを開く（参加の受付を始める）
      </button>
      {!ok && <p className="error fine">{s.subject === 'english' ? '範囲に4語以上、' : ''}問題の種類を1つ以上選んでください{kinds.includes('qa') ? '（一問一答は単元も）' : ''}。</p>}
    </div>
  )
}

/** 先生の画面の演出と効果音（前の様子と比べて、変わったときだけ） */
function useBattleFx(b: Battle | null, phase: string | null) {
  const [fx, setFx] = useState<{ key: number; text: string; tone?: string } | null>(null)
  const prev = useRef<{ id: string; phase: string | null; sec: number; lead: string; feed: number; atk: number; warn: number; win: boolean | null; lastMin: boolean; minion: number; mdown: number; seal: number; hero: number } | null>(null)
  const show = (text: string, tone?: string) => setFx({ key: Date.now() + Math.random(), text, tone })
  useEffect(() => {
    if (!b) return
    const p = prev.current?.id === b.id ? prev.current : null
    const left = msLeft(b)
    const sec = phase === 'countdown' ? Math.ceil(msToStart(b) / 1000) : phase === 'run' ? Math.ceil(left / 1000) : -1
    const ranks = phase === 'run' && !isHiddenNow(b) && b.mode !== 'raid' ? ranking(b) : []
    const lead = ranks.length >= 2 && ranks[0].score > ranks[1].score ? ranks[0].key : p?.lead ?? ''
    const feedAt = b.feed?.[0]?.at ?? 0
    const r = b.raid
    const atkAt = r?.atks[0]?.at ?? 0
    const nextSec = r ? raidNextSec(b, r) : null
    const warnKey = r?.next_big && nextSec != null && nextSec <= 10 && nextSec > 0 ? (r.next_at ?? 0) : 0
    const lastMin = phase === 'run' && left <= 60_000 && b.sec > 90
    if (p) {
      if (phase === 'countdown' && sec !== p.sec && sec > 0) sfx.tick()
      if (phase === 'run' && p.phase === 'countdown') {
        sfx.go()
        show(b.mode === 'raid' ? 'バトル開始！ ボスをたおせ！' : 'スタート！')
      }
      if (phase === 'run' && feedAt > p.feed) sfx.correct()
      if (phase === 'run' && lead && p.lead && lead !== p.lead) {
        sfx.overtake()
        show(`逆転！ ${ranks[0].name}がトップに`, 'hot')
      }
      if (lastMin && !p.lastMin && b.mode !== 'raid') {
        sfx.lastMinute()
        show('ラスト1分！', 'hot')
      }
      if (phase === 'run' && sec <= 10 && sec > 0 && sec !== p.sec) sfx.hurry()
      if (warnKey && warnKey !== p.warn) {
        sfx.siren()
        show('必殺技の予告！ みんなで攻撃してひるませよう', 'danger')
      }
      if (atkAt > p.atk && phase === 'run') {
        const a = r!.atks[0]
        if (a.big) {
          if (a.flinch) sfx.flinch()
          else sfx.bigHit()
          show(a.flinch ? `ひるんだ！ ダメージ半分（−${a.dmg}）` : `必殺技！ −${a.dmg}`, a.flinch ? 'good' : 'danger')
        } else sfx.hit()
      }
      if (r?.minion && r.minion.at !== p.minion && r.win == null) {
        sfx.siren()
        show('手下があらわれた！ ダメージの半分は手下へ', 'danger')
      }
      if (r && (r.mdown ?? 0) > p.mdown) {
        sfx.flinch()
        show('手下をたおした！', 'good')
      }
      if (r?.seal && r.seal.until !== p.seal && r.win == null) {
        sfx.hit()
        show(`封印！ ${KIND_INFO[r.seal.k]?.label ?? r.seal.k}は20秒 点が入らない`, 'danger')
      }
      if (r?.hero && r.hero.at !== p.hero && r.win == null) {
        sfx.skill()
        show(`ヒーロー指名：${r.hero.name ? playerName(r.hero.name) : ''}！ 次の正解×3`, 'hot')
      }
      if (r && r.win != null && p.win == null) {
        if (r.win) {
          sfx.fanfare()
          show(`${BOSS_NAME[bossSkin(b)]}をたおした！`, 'good')
        } else {
          sfx.sad()
          show('クラスのHPが0に…', 'danger')
        }
      }
      if (phase === 'done' && p.phase === 'run') {
        if (!(r && r.win != null)) sfx.gong()
      }
      if (phase === 'done' && p.phase === 'done' && left <= -4000 && p.sec !== -2 && b.mode !== 'raid') {
        sfx.fanfare()
      }
    }
    prev.current = { id: b.id, phase, sec: phase === 'done' && left <= -4000 ? -2 : sec, lead, feed: Math.max(feedAt, p?.feed ?? 0), atk: Math.max(atkAt, p?.atk ?? 0), warn: warnKey || (p?.warn ?? 0), win: r?.win ?? null, lastMin, minion: r?.minion?.at ?? p?.minion ?? 0, mdown: r?.mdown ?? 0, seal: r?.seal?.until ?? p?.seal ?? 0, hero: r?.hero?.at ?? p?.hero ?? 0 }
  })
  return fx
}

/** 結果：みんながつまずいた問題・種類ごとの正解率 */
function StatsView({ stats }: { stats: BattleStats }) {
  const kinds = Object.entries(stats.kinds).sort((a, c) => a[1].ok / a[1].n - c[1].ok / c[1].n)
  const [walk, setWalk] = useState(false)
  return (
    <section className="battle-stats">
      {walk && <Walkthrough miss={stats.miss} onClose={() => setWalk(false)} />}
      {stats.miss.length > 0 && (
        <>
          <h3>みんながつまずいた問題</h3>
          <button className="primary" onClick={() => setWalk(true)}>
            <Play size={16} /> つまずいた問題を解説する（まちがいの例 → お手本）
          </button>
          <ol className="miss-list">
            {stats.miss.map((m) => (
              <li key={m.q}>
                <span className="fine">{KIND_INFO[m.kind]?.label ?? m.kind}</span>
                <b>{m.q}</b>
                <details>
                  <summary>答えを見る</summary>
                  {m.a}
                </details>
                <small>
                  {m.n}回中 {m.miss}回まちがい
                </small>
              </li>
            ))}
          </ol>
        </>
      )}
      {kinds.length > 0 && (
        <>
          <h3>問題の種類ごとの正解率</h3>
          <table className="watch-table">
            <tbody>
              {kinds.map(([k, v]) => (
                <tr key={k}>
                  <td>{KIND_INFO[k as BattleKind]?.label ?? k}</td>
                  <td>
                    {v.ok}/{v.n}問
                  </td>
                  <td>
                    <b>{Math.round((v.ok / v.n) * 100)}%</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  )
}

/**
 * つまずいた問題の解説（SQLアプリと同じ流れ）：問題 → まちがいの例（名前は出さない）→ お手本 → 次の問題。
 * プロジェクターに映して、ボタンかキーボード（→・スペースで次、←で戻る）で進める
 */
export function Walkthrough({ miss, onClose }: { miss: BattleStats['miss']; onClose: () => void }) {
  // 1問ごとの場面：0＝問題、1..k＝まちがいの例、k+1＝お手本
  const steps = useMemo(() => miss.flatMap((m, i) => [...Array((m.wrong?.length ?? 0) + 2).keys()].map((st) => ({ i, st }))), [miss])
  const [at, setAt] = useState(0)
  const go = useCallback((d: number) => setAt((x) => Math.max(0, Math.min(steps.length - 1, x + d))), [steps.length])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        go(1)
      } else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, onClose])
  const cur = steps[at]
  if (!cur) return null
  const m = miss[cur.i]
  const wrong = m.wrong ?? []
  const shownWrong = wrong.slice(0, Math.min(cur.st, wrong.length))
  const model = cur.st > wrong.length
  return (
    <div className="walk" role="dialog" aria-label="つまずいた問題の解説">
      <div className="walk-top">
        <span>
          {cur.i + 1} / {miss.length}問 ・ {KIND_INFO[m.kind]?.label ?? m.kind} ・ {m.n}回中 {m.miss}回まちがい
        </span>
        <button className="ghost" onClick={onClose}>
          とじる
        </button>
      </div>
      <div className="walk-q">{m.q}</div>
      <div className="walk-body">
        {shownWrong.map((w, j) => (
          <div key={j} className="walk-wrong">
            <small>まちがいの例 {j + 1}</small>
            <b>{w.ans}</b>
            <span>{w.n}人</span>
          </div>
        ))}
        {cur.st === 0 && <p className="walk-hint">どこでまちがえやすいかな？ みんなで考えてみよう</p>}
        {!model && cur.st > 0 && <p className="walk-hint">どうしてこうなったのかな？</p>}
        {model && (
          <div className="walk-model">
            <small>お手本</small>
            <b>{m.a ?? '—'}</b>
          </div>
        )}
      </div>
      <div className="row walk-nav">
        <button className="ghost" disabled={at === 0} onClick={() => go(-1)}>
          ← もどる
        </button>
        <button className="primary" disabled={at === steps.length - 1} onClick={() => go(1)}>
          {model ? '次の問題 →' : cur.st < wrong.length ? 'まちがいの例を見る →' : 'お手本を見る →'}
        </button>
      </div>
    </div>
  )
}
