/**
 * ホーム（2026-12-14 作り直し・案C）：いちばん上に「次にやること」を1つだけ大きく。
 * 順番は先生と決めた「バトル → 先生が配った単元 → 宿題 → つづき」
 */
import { useEffect, useState } from 'react'
import { Avatar } from '../avatar/Avatar'
import { trophyCount, useProfile } from '../avatar/profile'
import { assignmentsMine, onActivity, SUBJECT_NAME, type Assignment } from '../activity'
import { type Battle, livePhase, SUBJECT_LABEL } from '../battle'
import { BOSS_NAME, BossArt, bossSkin } from '../boss/art'
import { ChevronRight, Swords, Trophy } from '../icons'
import { fetchTodayUnit, lastStudy, type TodayUnit, unitLabel } from '../study'
import { useXp } from '../xp'

type Next =
  | { k: 'battle'; b: Battle }
  | { k: 'today'; t: TodayUnit }
  | { k: 'homework'; a: Assignment }
  | { k: 'continue'; subject: string; kind: string; label: string }

const MODE_LABEL: Record<string, string> = { en2ja: '英→日', ja2en: '日→英', cloze: '穴うめ', order: '並べかえ', spell: 'スペル', forms: '変化形', mix: 'ミックス' }

export function HomeHub({
  name,
  battle,
  onBattle,
  onUnit,
  onHomework,
  onSubject,
  onTrophy,
  onMe,
}: {
  name: string
  battle: Battle | null
  onBattle: (id: string) => void
  onUnit: (subject: string, unit: string) => void
  onHomework: (a: Assignment) => void
  onSubject: (subject: string) => void
  onTrophy: () => void
  onMe: () => void
}) {
  const prof = useProfile()
  const xp = useXp()
  const [today, setToday] = useState<TodayUnit | null>(null)
  const [hw, setHw] = useState<Assignment[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('homework-cache-v1') ?? '[]') as Assignment[]
    } catch {
      return []
    }
  })
  const [, tick] = useState(0)

  useEffect(() => {
    let alive = true
    const load = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return
      void fetchTodayUnit().then((t) => alive && setToday(t))
    }
    const loadHw = () =>
      navigator.onLine &&
      void assignmentsMine()
        .then((l) => {
          if (!alive) return
          setHw(l)
          try {
            localStorage.setItem('homework-cache-v1', JSON.stringify(l))
          } catch {
            /* ignore */
          }
        })
        .catch(() => {})
    load()
    loadHw()
    const t = setInterval(load, 10000)
    const off = onActivity(() => setTimeout(loadHw, 1500))
    const sec = setInterval(() => tick((n) => n + 1), 1000)
    return () => {
      alive = false
      clearInterval(t)
      clearInterval(sec)
      off()
    }
  }, [])

  const items: Next[] = []
  const phase = battle ? livePhase(battle) : 'closed'
  if (battle && phase !== 'closed') items.push({ k: 'battle', b: battle })
  if (today) items.push({ k: 'today', t: today })
  for (const a of hw.filter((x) => !x.done)) items.push({ k: 'homework', a })
  const last = lastStudy()
  if (last) {
    const label = last.subject === 'english' ? `英単語（${MODE_LABEL[last.kind] ?? '練習'}）` : (last.kind === 'shiritori' ? '国名しりとり' : (unitLabel(last.kind) ?? SUBJECT_NAME[last.subject] ?? ''))
    if (!(today && today.unit === last.kind)) items.push({ k: 'continue', subject: last.subject, kind: last.kind, label })
  }
  const [first, ...rest] = items
  const total = trophyCount(prof)

  const open = (n: Next) => {
    if (n.k === 'battle') onBattle(n.b.id)
    else if (n.k === 'today') onUnit(n.t.subject, n.t.unit)
    else if (n.k === 'homework') onHomework(n.a)
    else if (unitLabel(n.kind)) onUnit(n.subject, n.kind)
    else onSubject(n.subject)
  }

  return (
    <div className="hub">
      <header className="hub-top">
        <button className="hub-avatar" onClick={onMe} aria-label="わたし（アバター）">
          <Avatar value={prof.avatar} size={40} />
        </button>
        <div className="hub-me">
          <div className="hub-name">
            <b>{name}</b>
            <span className="lv-badge">Lv.{xp?.lv ?? 1}</span>
          </div>
          <span className="xp-bar" role="progressbar" aria-label="次のレベルまで" aria-valuemin={0} aria-valuemax={xp?.need ?? 100} aria-valuenow={xp?.cur ?? 0}>
            <span style={{ width: `${Math.min(100, ((xp?.cur ?? 0) / (xp?.need ?? 100)) * 100)}%` }} />
          </span>
          <small className="xp-text">
            次のレベルまで あと {Math.max(0, (xp?.need ?? 100) - (xp?.cur ?? 0))} XP
          </small>
        </div>
        <button className="hub-trophy" onClick={onTrophy} aria-label={`トロフィー ${total}個`}>
          <Trophy size={18} />
          {total}
        </button>
      </header>

      {first ? <NextCard n={first} onOpen={() => open(first)} /> : <EmptyNext onPractice={() => onSubject('')} />}

      {rest.length > 0 && (
        <section className="hub-later">
          <h2>このあと</h2>
          <div className="hub-later-row">
            {rest.map((n, i) => (
              <button key={i} className={`later-card ${n.k}`} onClick={() => open(n)}>
                <small>{n.k === 'battle' ? 'バトル' : n.k === 'today' ? '先生が配った' : n.k === 'homework' ? '宿題' : 'つづき'}</small>
                <b>{n.k === 'battle' ? battleTitle(n.b) : n.k === 'today' ? n.t.label : n.k === 'homework' ? n.a.title : n.label}</b>
                {n.k === 'homework' && <span>{n.a.due ? `${n.a.due.slice(5).replace('-', '/')}まで` : 'しめきりなし'}</span>}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

const battleTitle = (b: Battle) => `${SUBJECT_LABEL[b.subject ?? 'english'].replace('英語', '英単語')}${b.mode === 'raid' ? 'ボス戦' : b.mode === 'team' ? 'チーム戦' : '個人戦'}`

function NextCard({ n, onOpen }: { n: Next; onOpen: () => void }) {
  if (n.k === 'battle') {
    const b = n.b
    const phase = livePhase(b)
    const joined = b.players.some((p) => p.me)
    const left = b.start_at ? Math.max(0, Math.ceil((Date.parse(b.start_at) - Date.now()) / 1000)) : null
    const head = phase === 'ready' ? '受付中！' : phase === 'countdown' ? 'まもなく開始！' : phase === 'done' ? '結果発表' : 'バトル中！'
    const sub =
      phase === 'ready'
        ? `いま${b.players.filter((p) => !p.teacher).length}人${joined ? '・参加しています' : ''}`
        : phase === 'countdown' && left != null
          ? `あと ${left} 秒で始まる`
          : phase === 'done'
            ? '結果を見よう'
            : joined
              ? 'もどってつづける'
              : 'いまからでも参加できます'
    return (
      <section className="next-card battle" aria-label="次にやること">
        <span className="next-tag">次にやること</span>
        <div className="next-body">
          <div className="next-text">
            <h1>
              {battleTitle(b)}
              <br />
              {head}
            </h1>
            <span>{b.title ? b.title : `${Math.round(b.sec / 60)}分`}</span>
            <span>{sub}</span>
          </div>
          <div className="next-art">{b.mode === 'raid' ? <BossArt skin={bossSkin(b)} size={96} /> : <Swords size={64} />}</div>
        </div>
        <button className="next-go" onClick={onOpen}>
          {phase === 'done' ? '結果を見る' : joined ? 'もどる' : '参加する！'}
        </button>
        {b.mode === 'raid' && <small className="next-foot">ボス：{BOSS_NAME[bossSkin(b)] ?? ''}</small>}
      </section>
    )
  }
  const tag = n.k === 'today' ? '先生が配った単元' : n.k === 'homework' ? '宿題' : 'つづきから'
  const title = n.k === 'today' ? n.t.label : n.k === 'homework' ? n.a.title : n.label
  const sub = n.k === 'today' ? SUBJECT_NAME[n.t.subject] : n.k === 'homework' ? (n.a.due ? `しめきり ${n.a.due.slice(5).replace('-', '/')}` : 'しめきりなし') : SUBJECT_NAME[n.subject]
  return (
    <section className={`next-card ${n.k}`} aria-label="次にやること">
      <span className="next-tag">次にやること</span>
      <small className="next-kind">{tag}</small>
      <h1>{title}</h1>
      <span className="next-sub">{sub}</span>
      <button className="next-go" onClick={onOpen}>
        はじめる <ChevronRight size={20} />
      </button>
    </section>
  )
}

function EmptyNext({ onPractice }: { onPractice: () => void }) {
  return (
    <section className="next-card free" aria-label="次にやること">
      <span className="next-tag">次にやること</span>
      <h1>好きな教科を練習しよう</h1>
      <span className="next-sub">バトルや先生の単元があると、ここに出ます</span>
      <button className="next-go" onClick={onPractice}>
        練習を選ぶ <ChevronRight size={20} />
      </button>
    </section>
  )
}
