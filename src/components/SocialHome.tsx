import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import { SolveTop } from './SolveTop'
import { useFocusMode } from '../focus'
import { logActivity } from '../activity'
import { GEO_INFO, type GeoKind, type GeoQ, OKINAWA_VIEW, REGIONS, REGION_ORDER, type RegionKey, makeGeo, regionLabel } from '../social/geo'
import { JapanMap, MAP_CREDIT } from '../social/JapanMap'
import { Check, MapIcon, X } from '../icons'
import { UnitList, UnitQuiz } from './UnitQuiz'
import { UNITS } from '../subjects/units'
import '../subjects/social'
import '../subjects/world'
import { WorldCorner } from './WorldCorner'

// 国名しりとり・ずかんは地図と国旗が大きいので、開いたときに読みこむ
const Shiritori = lazy(() => import('./Shiritori').then((m) => ({ default: m.Shiritori })))
const CountryBook = lazy(() => import('./Shiritori').then((m) => ({ default: m.CountryBook })))
const Loading = <div className="center">読みこみ中…</div>

const COUNT = 10
const KINDS: GeoKind[] = ['gpref', 'gcap', 'gfact']
const SAVE = 'social-setup-v1'

/** 社会のホーム：日本地理（中国・四国／近畿／中部／関東） */
export function SocialHome({ launch, onLaunched }: { launch?: { regions?: RegionKey[]; kinds?: GeoKind[]; unit?: string; n: number } | null; onLaunched?: () => void } = {}) {
  const saved = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem(SAVE) ?? 'null') as { regions: RegionKey[]; kinds: GeoKind[] } | null
    } catch {
      return null
    }
  }, [])
  const [regions, setRegions] = useState<RegionKey[]>(saved?.regions ?? ['chushikoku'])
  const [kinds, setKinds] = useState<GeoKind[]>(saved?.kinds ?? [...KINDS])
  const [playing, setPlaying] = useState(false)
  const [unitPlay, setUnitPlay] = useState<{ units: string[]; title: string } | null>(null)
  const [world, setWorld] = useState<'' | 'shiritori' | 'book'>('')
  // 宿題から来たら、その範囲ですぐに始める
  useEffect(() => {
    const u = launch?.unit ? UNITS.find((x) => x.id === launch.unit) : null
    if (u) {
      setUnitPlay({ units: [u.id], title: u.label })
      onLaunched?.()
    } else if (launch?.regions?.length) {
      setRegions(launch.regions)
      setKinds(launch.kinds?.length ? launch.kinds : [...KINDS])
      setPlaying(true)
      onLaunched?.()
    }
  }, [launch?.n]) // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x])
  const remember = (r: RegionKey[], k: GeoKind[]) => {
    try {
      localStorage.setItem(SAVE, JSON.stringify({ regions: r, kinds: k }))
    } catch {
      /* ignore */
    }
  }

  if (unitPlay) return <UnitQuiz units={unitPlay.units} title={unitPlay.title} onExit={() => setUnitPlay(null)} />
  if (world)
    return <Suspense fallback={Loading}>{world === 'shiritori' ? <Shiritori onExit={() => setWorld('')} /> : <CountryBook onExit={() => setWorld('')} />}</Suspense>
  if (playing) return <GeoQuiz regions={regions} kinds={kinds} onExit={() => setPlaying(false)} />
  const ok = regions.length > 0 && kinds.length > 0
  return (
    <div className="social-home">
      <WorldCorner onPlay={() => setWorld('shiritori')} onBook={() => setWorld('book')} />
      <section className="subject-section">
        <h3>
          <MapIcon size={18} /> 日本地理（日本の諸地域）
        </h3>
        <p className="fine">地方を選んで、{COUNT}問に挑戦しよう。</p>
        <div className="region-grid">
          {REGION_ORDER.map((k) => REGIONS.find((r) => r.key === k)!).map((r) => (
            <button
              key={r.key}
              className={`region-card ${regions.includes(r.key) ? 'on' : ''}`}
              onClick={() => {
                const n = toggle(regions, r.key)
                setRegions(n)
                remember(n, kinds)
              }}
            >
              <JapanMap view={r.view} region={r.key} />
              <b>{r.label}</b>
            </button>
          ))}
        </div>
        <h3>問題の種類</h3>
        {KINDS.map((k) => (
          <label key={k} className="toggle">
            <input
              type="checkbox"
              checked={kinds.includes(k)}
              onChange={() => {
                const n = toggle(kinds, k)
                setKinds(n)
                remember(regions, n)
              }}
            />
            {GEO_INFO[k].label}（{GEO_INFO[k].detail}）
          </label>
        ))}
        <button className="primary big-btn" disabled={!ok} onClick={() => setPlaying(true)}>
          スタート
        </button>
        {!ok && <p className="error fine">地方と問題の種類を1つ以上選んでください。</p>}
      </section>
      <UnitList subject="social" onPlay={(units, title) => setUnitPlay({ units, title })} />
      <p className="fine credit">{MAP_CREDIT}</p>
    </div>
  )
}

function GeoQuiz({ regions, kinds, onExit }: { regions: RegionKey[]; kinds: GeoKind[]; onExit: () => void }) {
  useFocusMode()
  const make = () => {
    const k = kinds[Math.floor(Math.random() * kinds.length)]
    return makeGeo(k, regions)
  }
  const [qs, setQs] = useState<GeoQ[]>(() => {
    const out: GeoQ[] = []
    for (let i = 0; i < 40 && out.length < COUNT; i++) {
      const q = make()
      if (!out.some((x) => x.key === q.key)) out.push(q)
    }
    return out
  })
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<string | null>(null)
  const [log, setLog] = useState<{ q: GeoQ; ok: boolean }[]>([])
  const logged = useRef(false)
  const q = qs[i]

  if (i >= qs.length) {
    const right = log.filter((l) => l.ok).length
    if (!logged.current) {
      logged.current = true
      logActivity('social', 'geo', right, log.length)
    }
    const wrong = log.filter((l) => !l.ok)
    return (
      <div className="drill-result">
        <h2>結果</h2>
        <div className="big-time">
          {right} / {qs.length}
        </div>
        {wrong.length > 0 && (
          <ul className="geo-wrong">
            {wrong.map((l, k) => (
              <li key={k}>
                <span className="fine">{l.q.kind === 'gpref' ? `${regionLabel(l.q.region)}の地図` : l.q.prompt}</span>
                <b>{l.q.answer}</b>
              </li>
            ))}
          </ul>
        )}
        <div className="row">
          <button className="ghost" onClick={onExit}>
            もどる
          </button>
          <button
            className="primary"
            onClick={() => {
              setQs(wrong.length ? wrong.map((l) => l.q) : qs.map(() => make()))
              setI(0)
              setLog([])
              setChosen(null)
              logged.current = false
            }}
          >
            {wrong.length ? 'まちがえた問題をもう一度' : 'もう一回'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="drill solve">
      <SolveTop title={GEO_INFO[q.kind].label} marks={log.map((l) => l.ok)} total={qs.length} cur={i} onExit={onExit} />
      <GeoQuestionView q={q} chosen={chosen} onAnswer={(c) => (setChosen(c), setLog((l) => [...l, { q, ok: c === q.answer }]))} />
      {chosen != null && (
        <button
          className="primary big-btn"
          onClick={() => {
            setChosen(null)
            setI(i + 1)
          }}
        >
          次へ
        </button>
      )}
    </div>
  )
}

/** 1問の表示（練習とバトルで共通） */
export function GeoQuestionView({ q, chosen, onAnswer }: { q: GeoQ; chosen: string | null; onAnswer: (c: string) => void }) {
  const answered = chosen != null
  const region = REGIONS.find((r) => r.key === q.region)!
  return (
    <div className="question geo-q">
      {q.mapPref && (
        <div className="geo-map">
          <JapanMap view={q.mapPref === 'okinawa' ? OKINAWA_VIEW : region.view} region={q.region} highlight={q.kind === 'gpref' || answered ? q.mapPref : undefined} />
        </div>
      )}
      <p className="geo-prompt">{q.prompt}</p>
      <div className="choices">
        {q.choices.map((c, k) => {
          const cls = !answered ? '' : c === q.answer ? 'right' : c === chosen ? 'wrong' : 'dim'
          return (
            <button key={c} className={`choice ${cls}`} disabled={answered} onClick={() => onAnswer(c)}>
              <span className="key">{k + 1}</span>
              <span>{c}</span>
              {answered && c === q.answer && <Check size={18} />}
              {answered && c === chosen && c !== q.answer && <X size={18} />}
            </button>
          )
        })}
      </div>
      {answered && q.note && <p className="fine proof-explain">{q.note}</p>}
    </div>
  )
}
