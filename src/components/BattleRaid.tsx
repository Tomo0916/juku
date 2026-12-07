/**
 * バトルの部品（SQLアプリのバトルに合わせたもの）：
 * ボス戦の盤面・みんなの活躍・参加者の様子・大きな文字の演出・効果音のボタン・参加用 QR。
 */
import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { type Battle, IDLE_MS, KIND_INFO, RAID_SKILLS_CPU, RAID_SKILLS_TEACHER, RAID_TRICKS, type RaidState, playerName, serverNow } from '../battle'
import { BOSS_NAME, BossArt, bossSkin } from '../boss/art'
import { Avatar } from '../avatar/Avatar'
import { Flame, Heart, Lock, Shield, Sparkles, Star, Swords, Volume2, VolumeX, Zap } from '../icons'
import { setSoundOn, soundOn } from '../fx/sound'

const bar = (v: number, max: number) => `${Math.max(0, Math.min(100, (v / Math.max(1, max)) * 100))}%`

/** 次の攻撃までの秒数（予告） */
export const raidNextSec = (b: Battle, r: RaidState) => (r.next_at ? Math.ceil((r.next_at - serverNow(b)) / 1000) : null)

/** ボス戦の盤面（先生の画面は big、生徒は小さく） */
export function RaidBoard({ b, big = false, shake = false }: { b: Battle; big?: boolean; shake?: boolean }) {
  const r = b.raid
  if (!r) return null
  const skin = bossSkin(b)
  const next = raidNextSec(b, r)
  const warnBig = r.next_big && next != null && next <= 10 && next >= 0 && r.win == null
  const last = r.atks[0]
  const recentHit = last && serverNow(b) - last.at < 2500
  return (
    <div className={`raid-board ${big ? 'big' : ''} ${shake || recentHit ? 'shake' : ''} ${r.rage ? 'rage' : ''}`}>
      <div className="raid-boss">
        <BossArt skin={skin} size={big ? 200 : 84} className={`${r.hp <= 0 ? 'down' : ''} lv-${b.level ?? 'normal'}`} />
        <div className="raid-boss-info">
          <b className="raid-name">
            {BOSS_NAME[skin] ?? 'ボス'}
            {r.rage && <span className="raid-rage">怒り！</span>}
          </b>
          <div className="raid-bar boss" aria-label={`ボスのHP ${r.hp}/${r.max}`}>
            <span style={{ width: bar(r.hp, r.max) }} />
            <em>
              {Math.round(r.hp)} / {Math.round(r.max)}
            </em>
          </div>
          {r.minion && (
            <div className="raid-bar minion" aria-label={`手下のHP ${r.minion.hp}/${r.minion.max}`}>
              <span style={{ width: bar(r.minion.hp, r.minion.max) }} />
              <em>
                手下 {r.minion.hp} / {r.minion.max}
                {big ? '（ダメージの半分を受ける）' : ''}
              </em>
            </div>
          )}
          <div className="raid-bar party" aria-label={`クラスのHP ${r.party}`}>
            <Heart size={big ? 18 : 13} />
            <span style={{ width: bar(r.party, 100) }} className={r.party <= 30 ? 'low' : ''} />
            <em>クラス {r.party}</em>
          </div>
          <div className="raid-tags">
            {r.weak && (
              <span className="raid-weak">
                弱点：{KIND_INFO[r.weak]?.label ?? r.weak} <b>×2</b>
              </span>
            )}
            {r.seal && r.seal.until > serverNow(b) && (
              <span className="raid-seal">
                <Lock size={13} /> 封印：{KIND_INFO[r.seal.k]?.label ?? r.seal.k}（あと{Math.ceil((r.seal.until - serverNow(b)) / 1000)}秒・点が入らない）
              </span>
            )}
            {r.guard && r.guard > serverNow(b) && (
              <span className="raid-guard">
                <Shield size={13} /> ボスが防御中（あと{Math.ceil((r.guard - serverNow(b)) / 1000)}秒・ダメージ半分）
              </span>
            )}
            {r.hero && r.hero.until > serverNow(b) && (
              <span className="raid-hero">
                <Star size={13} /> ヒーロー：{r.hero.name ? playerName(r.hero.name) : '？'}（次の正解 ×3）
              </span>
            )}
            {next != null && r.win == null && (
              <span className={`raid-next ${warnBig ? 'big' : ''}`}>
                {warnBig ? (
                  <>
                    <Swords size={14} /> 必殺技まで {next}秒！ みんなで攻撃してひるませよう
                  </>
                ) : (
                  <>次の攻撃まで {Math.max(0, next)}秒</>
                )}
              </span>
            )}
          </div>
        </div>
      </div>
      {big && r.atks.length > 0 && (
        <ul className="raid-log">
          {r.atks.slice(0, 3).map((a) => (
            <li key={a.at} className={a.big ? 'big' : ''}>
              {a.by === 'teacher' ? '先生の' : 'ボスの'}
              {a.big ? '必殺技' : '攻撃'} −{a.dmg}
              {a.flinch ? '（ひるんで半分！）' : ''}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** ボス戦の決着 */
export function RaidResult({ b, big = false }: { b: Battle; big?: boolean }) {
  const r = b.raid
  if (!r) return null
  const win = r.win ?? r.hp <= 0
  const skin = bossSkin(b)
  return (
    <div className={`raid-result ${win ? 'win' : 'lose'} ${big ? 'big' : ''}`}>
      <BossArt skin={skin} size={big ? 140 : 72} className={win ? 'down' : ''} />
      <div>
        <b>{win ? `${BOSS_NAME[skin]}をたおした！` : r.party <= 0 ? 'クラスのHPが0に…' : '時間切れ…'}</b>
        <p>
          与えたダメージ {Math.round(r.dmg)} / {Math.round(r.max)}（{Math.round((r.dmg / Math.max(1, r.max)) * 100)}%）
          {win && r.last ? `　とどめ：${playerName(r.last)}` : ''}
        </p>
      </div>
    </div>
  )
}

/** みんなの活躍（最近の正解） */
export function FeedList({ b, max = 5, big = false }: { b: Battle; max?: number; big?: boolean }) {
  const items = (b.feed ?? []).slice(0, max)
  if (!items.length) return null
  const av = new Map(b.players.map((p) => [p.email, p.avatar]))
  const teachers = new Set(b.players.filter((p) => p.teacher).map((p) => p.email))
  return (
    <section className={`feed ${big ? 'big' : ''}`}>
      <h4>
        <Sparkles size={14} /> みんなの活躍
      </h4>
      <ul>
        {items.map((f) => (
          <li key={`${f.at}-${f.n}`}>
            <Avatar value={av.get(f.n)} size={big ? 26 : 20} />
            <b>{teachers.has(f.n) ? '先生' : playerName(f.n)}</b>
            <span className="fine">{KIND_INFO[f.k]?.label ?? f.k}</span>
            <em>+{f.add}</em>
            {f.w && <span className="raid-weak small">弱点</span>}
            {f.s >= 3 && (
              <span className="feed-streak">
                <Flame size={12} />
                {f.s}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** 先生：参加者の様子（点・正解・連続・最後に答えてからの時間。90秒止まっている人に印） */
export function WatchPanel({ b }: { b: Battle }) {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem('battle-watch') !== 'off'
    } catch {
      return true
    }
  })
  const toggle = () => {
    setOpen(!open)
    try {
      localStorage.setItem('battle-watch', open ? 'off' : 'on')
    } catch {
      /* ignore */
    }
  }
  const ps = [...b.players].sort((a, c) => (c.score ?? 0) - (a.score ?? 0))
  const idle = ps.filter((p) => (p.idle_ms ?? 0) >= IDLE_MS && !p.teacher)
  return (
    <section className="watch">
      <button className="ghost watch-head" onClick={toggle}>
        参加者の様子（{ps.length}人{idle.length ? `・手が止まっている ${idle.length}人` : ''}）{open ? '▲' : '▼'}
      </button>
      {open && (
        <table className="watch-table">
          <thead>
            <tr>
              <th>名前</th>
              <th>点</th>
              <th>正解</th>
              <th>連続</th>
              <th>最後に答えてから</th>
            </tr>
          </thead>
          <tbody>
            {ps.map((p) => {
              const s = p.idle_ms != null ? Math.floor(p.idle_ms / 1000) : null
              const stop = (p.idle_ms ?? 0) >= IDLE_MS && !p.teacher
              return (
                <tr key={p.user_id} className={stop ? 'idle' : ''}>
                  <td>
                    <Avatar value={p.avatar} size={20} /> {playerName(p.email)}
                    {p.teacher ? '（先生）' : ''}
                  </td>
                  <td>{p.score ?? '—'}</td>
                  <td>{p.answered != null ? `${p.correct}/${p.answered}` : '—'}</td>
                  <td>{p.streak ?? '—'}</td>
                  <td>{s == null ? '—' : stop ? `${s}秒（手が止まっている）` : `${s}秒`}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}

/** 大きな文字の演出（「逆転！」「ラスト1分」など）。key が変わるたびに出る */
export function BigFx({ fx }: { fx: { key: number; text: string; tone?: string } | null }) {
  const [show, setShow] = useState(fx)
  useEffect(() => {
    if (!fx) return
    setShow(fx)
    const t = setTimeout(() => setShow(null), 1800)
    return () => clearTimeout(t)
  }, [fx])
  if (!show) return null
  return (
    <div key={show.key} className={`big-fx ${show.tone ?? ''}`} aria-live="polite">
      {show.text}
    </div>
  )
}

/** 効果音：オン／オフ（この端末に保存） */
export function SoundToggle() {
  const [on, setOn] = useState(soundOn)
  return (
    <button
      className="ghost"
      onClick={() => {
        setSoundOn(!on)
        setOn(!on)
      }}
      aria-label="効果音"
    >
      {on ? <Volume2 size={18} /> : <VolumeX size={18} />} 効果音：{on ? 'オン' : 'オフ'}
    </button>
  )
}

/** 参加用 QR（アプリの入口） */
export function JoinQr({ size = 180 }: { size?: number }) {
  const url = `${location.origin}${import.meta.env.BASE_URL}`
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (ref.current) void QRCode.toCanvas(ref.current, url, { width: size, margin: 1 }).catch(() => {})
  }, [url, size])
  return (
    <div className="join-qr">
      <canvas ref={ref} width={size} height={size} />
      <small>{url}</small>
    </div>
  )
}

/** 先生の技のパネル（ボス戦） */
export function SkillPanel({ b, busy, onUse }: { b: Battle; busy: boolean; onUse: (k: string, v?: string) => void }) {
  const [pick, setPick] = useState<Record<string, string>>({})
  const now = serverNow(b)
  const all = b.boss === 'teacher' ? RAID_SKILLS_TEACHER : RAID_SKILLS_CPU
  const skills = Object.entries(all).filter(([k]) => b.gim !== false || !RAID_TRICKS.includes(k)).filter(([, s]) => s.pick !== 'kind' || b.kinds.length >= 2)
  const energy = b.raid?.energy ?? null
  const wait = (k: string, cd: number) => {
    const last = (b.acts ?? []).filter((a) => a.k === k).reduce((m, a) => Math.max(m, a.at), 0)
    return Math.max(0, Math.ceil((last + cd * 1000 - now) / 1000))
  }
  const decided = b.raid?.win != null
  const students = b.players.filter((p) => !p.teacher)
  return (
    <section className="raid-skills">
      <h4>
        <Shield size={16} /> 先生の技{b.boss === 'teacher' ? '（先生がボス）' : '（クラスの味方）'}
        {energy != null && (
          <span className="raid-energy">
            <Zap size={14} /> エネルギー {energy}
          </span>
        )}
      </h4>
      {b.boss === 'teacher' && energy == null && <p className="fine">「先生も解く」で解くと、正解の点数が技のエネルギーになります（解かないときは、待ち時間だけで使えます）。</p>}
      <div className="raid-sk-grid">
        {skills.map(([k, sk]) => {
          const w = wait(k, sk.cd)
          const short = energy != null && sk.cost != null && energy < sk.cost
          const v = pick[k] ?? ''
          const need = sk.pick && !v
          return (
            <div key={k} className={`raid-sk ${sk.pick ? 'with-pick' : ''}`}>
              {sk.pick && (
                <select value={v} onChange={(e) => setPick((p) => ({ ...p, [k]: e.target.value }))} aria-label={`${sk.label}の相手`}>
                  <option value="">{sk.pick === 'kind' ? '種類を選ぶ…' : '生徒を選ぶ…'}</option>
                  {sk.pick === 'kind'
                    ? b.kinds
                        .filter((x) => k !== 'seal' || x !== b.raid?.weak)
                        .map((x) => (
                          <option key={x} value={x}>
                            {KIND_INFO[x].label}
                          </option>
                        ))
                    : students.map((p) => (
                        <option key={p.user_id} value={p.user_id}>
                          {playerName(p.email)}
                        </option>
                      ))}
                </select>
              )}
              <button disabled={busy || w > 0 || decided || short || need} onClick={() => onUse(k, sk.pick ? v : undefined)}>
                <b>{sk.label}</b>
                <small>{w > 0 ? `あと${w}秒` : short ? `エネルギー ${sk.cost} いる` : sk.detail}</small>
                {energy != null && sk.cost != null && <small className="raid-cost">⚡{sk.cost}</small>}
              </button>
            </div>
          )
        })}
      </div>
    </section>
  )
}
