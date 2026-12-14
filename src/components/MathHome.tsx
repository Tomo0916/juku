import { useEffect, useRef, useState } from 'react'
import { useFocusMode } from '../focus'
import { logActivity } from '../activity'
import { CHOICE_INFO, CHOICE_KINDS, type ChoiceKind, type ChoiceQ, makeChoice } from '../math/more'
import { texHtml } from '../math/tex'
import { Check, X } from '../icons'
import { CALC_INFO, CALC_KINDS, type CalcKind, type CalcQ, makeCalc, parseAnswer } from '../math/calc'
import { ArrowLeft, Calculator, ExternalLink, Triangle } from '../icons'
import { NumPad } from './NumPad'
import { UnitList, UnitQuiz } from './UnitQuiz'
import { UNITS } from '../subjects/units'
import { YachtGame, YachtQuiz, YachtRanking, Die } from './Yacht'
import { YachtRoom } from './YachtRoom'
import { YACHT_ENABLED } from '../features'
import { ProbViz } from './ProbViz'

const PROOF_URL = 'https://tomo0916.github.io/proof/'
const BEST_KEY = 'calc-best-v1'
const COUNT = 20

type Best = Record<string, { ms: number; miss: number; at: number }>
function loadBest(): Best {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) ?? '{}') as Best
  } catch {
    return {}
  }
}
const bestKey = (kind: CalcKind, dan?: number) => (dan ? `${kind}:${dan}` : kind)
const sec = (ms: number) => `${(ms / 1000).toFixed(1)}秒`

/** 数学のホーム：計算トレーニングと、単元（図形の証明はいまは別のアプリ） */
export function MathHome({ launch, onLaunched }: { launch?: { calc?: string; unit?: string; n: number } | null; onLaunched?: () => void }) {
  const [drill, setDrill] = useState<{ kind: CalcKind; dan?: number } | null>(null)
  const [choice, setChoice] = useState<ChoiceKind | null>(null)
  const [unitPlay, setUnitPlay] = useState<{ units: string[]; title: string } | null>(null)
  const [yacht, setYacht] = useState<'quiz' | 'game' | 'rank' | 'room' | null>(null)
  // 宿題から来たら、すぐに始める
  useEffect(() => {
    const u = launch?.unit ? UNITS.find((x) => x.id === launch.unit) : null
    if (u) {
      setUnitPlay({ units: [u.id], title: u.label })
      onLaunched?.()
      return
    }
    if (!launch?.calc) return
    if ((CHOICE_KINDS as string[]).includes(launch.calc)) setChoice(launch.calc as ChoiceKind)
    else setDrill({ kind: launch.calc as CalcKind })
    onLaunched?.()
  }, [launch?.n]) // eslint-disable-line react-hooks/exhaustive-deps
  const [best, setBest] = useState<Best>(loadBest)
  if (yacht === 'quiz') return <YachtQuiz onExit={() => setYacht(null)} />
  if (yacht === 'room') return <YachtRoom onExit={() => setYacht(null)} />
  if (yacht === 'game') return <YachtGame onExit={() => setYacht(null)} />
  if (yacht === 'rank')
    return (
      <div className="drill">
        <div className="battle-top">
          <button className="ghost" onClick={() => setYacht(null)}>
            <ArrowLeft size={18} /> もどる
          </button>
          <b>ヨット ランキング</b>
        </div>
        <YachtRanking />
      </div>
    )
  if (unitPlay) return <UnitQuiz units={unitPlay.units} title={unitPlay.title} onExit={() => setUnitPlay(null)} />
  if (choice) return <ChoiceDrill kind={choice} onExit={() => setChoice(null)} />
  if (drill)
    return (
      <Drill
        {...drill}
        onDone={() => {
          setBest(loadBest())
          setDrill(null)
        }}
      />
    )

  return (
    <div className="math-home">
      <p className="fine">教科書（啓林館「未来へひろがる数学」）の章ごとの4択10問。問題は毎回自動で作られるので、何回でも練習できます。</p>
      <UnitList subject="math" onPlay={(units, title) => setUnitPlay({ units, title })} />

      {YACHT_ENABLED && (
      <section className="subject-section yacht-home">
        <h3>
          <Die v={5} size={20} /> ヨット（サイコロゲームで確率）
        </h3>
        <p className="fine">サイコロ5個のゲーム「ヨット」の場面から、確率の問題が出ます。難しさは自動で決まり、力に合わせて出題されます。</p>
        <div className="menu-grid">
          <button className="menu-btn" onClick={() => setYacht('quiz')}>
            <b>確率トレーニング</b>
            <small>10問・レベルを選べる</small>
          </button>
          <button className="menu-btn" onClick={() => setYacht('game')}>
            <b>ひとりでヨット</b>
            <small>12ターン・途中で確率クイズ</small>
          </button>
          <button className="menu-btn" onClick={() => setYacht('room')}>
            <b>みんなでヨット</b>
            <small>合言葉で2〜6人・見ている間は確率クイズ</small>
          </button>
          <button className="menu-btn" onClick={() => setYacht('rank')}>
            <b>ランキング</b>
            <small>今週・これまで</small>
          </button>
        </div>
      </section>
      )}

      <section className="subject-section">
        <h3>
          <Calculator size={18} /> 計算トレーニング
        </h3>
        <p className="fine">{COUNT}問をどれだけ速く正確に解けるか。自己ベストに挑戦しよう。</p>
        <div className="drill-grid">
          {CALC_KINDS.map((k) => {
            const b = best[bestKey(k)]
            return (
              <button key={k} className="drill-card" onClick={() => setDrill({ kind: k })}>
                <span className="grade">{CALC_INFO[k].grade}</span>
                <b>{CALC_INFO[k].label}</b>
                <small>{CALC_INFO[k].detail}</small>
                <small className="best">{b ? `ベスト ${sec(b.ms)}` : 'まだ記録なし'}</small>
              </button>
            )
          })}
        </div>
        <details className="dan-pick">
          <summary>九九を段ごとに練習する</summary>
          <div className="seg wrap">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
              <button key={d} onClick={() => setDrill({ kind: 'kuku', dan: d })}>
                {d}の段{best[bestKey('kuku', d)] ? ' ✓' : ''}
              </button>
            ))}
          </div>
        </details>
      </section>

      <section className="subject-section">
        <h3>
          <Calculator size={18} /> 4択トレーニング（10問）
        </h3>
        <div className="drill-grid">
          {CHOICE_KINDS.map((k) => (
            <button key={k} className="drill-card" onClick={() => setChoice(k)}>
              <span className="grade">{CHOICE_INFO[k].grade}</span>
              <b>{CHOICE_INFO[k].label}</b>
              <small>{CHOICE_INFO[k].detail}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="subject-section">
        <h3>
          <Triangle size={18} /> 証明
        </h3>
        <a className="unit-link" href={PROOF_URL} target="_blank" rel="noreferrer">
          <span>
            <b>中2 図形の証明（合同）</b>
            <small>証明トレーニングのアプリが開きます</small>
          </span>
          <ExternalLink size={18} />
        </a>
      </section>
    </div>
  )
}

function Drill({ kind, dan, onDone }: { kind: CalcKind; dan?: number; onDone: () => void }) {
  useFocusMode()
  const [q, setQ] = useState<CalcQ>(() => makeCalc(kind, dan))
  const [n, setN] = useState(0)
  const [miss, setMiss] = useState(0)
  const [val, setVal] = useState('')
  const [shown, setShown] = useState<null | 'right' | 'wrong'>(null)
  const start = useRef(0)
  const [done, setDone] = useState<{ ms: number; isBest: boolean; prev?: number } | null>(null)
  const end = done
  const [, tick] = useState(0)
  useEffect(() => {
    if (!start.current) start.current = Date.now()
    if (end) return
    const t = setInterval(() => tick((x) => x + 1), 100)
    return () => clearInterval(t)
  }, [end])

  const submit = () => {
    if (shown) return
    const a = parseAnswer(val)
    if (a === null) return
    if (a === q.answer) {
      setShown('right')
      setTimeout(() => {
        setShown(null)
        setVal('')
        if (n + 1 >= COUNT) {
          const ms = Date.now() - start.current
          const all = loadBest()
          const prev = all[bestKey(kind, dan)]
          const isBest = !prev || ms < prev.ms
          if (isBest) {
            all[bestKey(kind, dan)] = { ms, miss, at: Date.now() }
            try {
              localStorage.setItem(BEST_KEY, JSON.stringify(all))
            } catch {
              /* ignore */
            }
          }
          setDone({ ms, isBest, prev: prev?.ms })
          logActivity('math', kind, COUNT, COUNT + miss, ms)
        } else {
          setN(n + 1)
          setQ(makeCalc(kind, dan))
        }
      }, 180)
    } else {
      setMiss((m) => m + 1)
      setShown('wrong')
      setTimeout(() => {
        setShown(null)
        setVal('')
      }, 700) // もう一度同じ問題
    }
  }

  const title = dan ? `九九 ${dan}の段` : CALC_INFO[kind].label
  if (done) {
    const { ms, isBest, prev } = done
    return (
      <div className="drill-result">
        <h2>{title}</h2>
        <div className="big-time">{sec(ms)}</div>
        <p>
          {COUNT}問・まちがい {miss}回
        </p>
        {isBest ? <p className="new-best">自己ベスト更新！</p> : <p className="fine">ベスト {sec(prev ?? ms)}</p>}
        <div className="row">
          <button className="ghost" onClick={() => onDone()}>
            もどる
          </button>
          <button
            className="primary"
            onClick={() => {
              start.current = Date.now()
              setDone(null)
              setN(0)
              setMiss(0)
              setQ(makeCalc(kind, dan))
            }}
          >
            もう一回
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="drill">
      <div className="battle-top">
        <button className="ghost" onClick={() => onDone()}>
          <ArrowLeft size={18} /> やめる
        </button>
        <b>{title}</b>
        <span className="fine">
          {n + 1}/{COUNT}・{sec(Date.now() - start.current)}
        </span>
      </div>
      <div className="progress-line">
        <i style={{ width: `${(n / COUNT) * 100}%` }} />
      </div>
      <CalcPrompt q={q} val={val} shown={shown} />
      <NumPad value={val} onChange={setVal} onSubmit={submit} minus={kind === 'signed' || kind === 'eq'} disabled={!!shown} />
    </div>
  )
}

/** 式と答えの入力欄（バトルでも使う） */
export function CalcPrompt({ q, val, shown, hideNote = false }: { q: CalcQ; val: string; shown: null | 'right' | 'wrong'; hideNote?: boolean }) {
  return (
    <div className={`calc-prompt ${shown ?? ''}`}>
      {q.ask ? (
        <>
          <span className="expr eq">{q.text}</span>
          <span className="ask">{q.ask}</span>
        </>
      ) : (
        <span className="expr">{q.text} =</span>
      )}
      <span className="ans">{val || ' '}</span>
      {shown === 'wrong' && !hideNote && <span className="calc-note">もう一度！</span>}
    </div>
  )
}

/** 4択の計算トレーニング（分数・文字式・確率）10問 */
function ChoiceDrill({ kind, onExit }: { kind: ChoiceKind; onExit: () => void }) {
  useFocusMode()
  const make = () => Array.from({ length: 10 }, () => makeChoice(kind))
  const [qs, setQs] = useState<ChoiceQ[]>(make)
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<string | null>(null)
  const [right, setRight] = useState(0)
  const logged = useRef(false)
  if (i >= qs.length) {
    if (!logged.current) {
      logged.current = true
      logActivity('math', kind, right, qs.length)
    }
    return (
      <div className="drill-result">
        <h2>{CHOICE_INFO[kind].label}</h2>
        <div className="big-time">
          {right} / {qs.length}
        </div>
        <div className="row">
          <button className="ghost" onClick={onExit}>
            もどる
          </button>
          <button
            className="primary"
            onClick={() => {
              setQs(make())
              setI(0)
              setRight(0)
              setChosen(null)
              logged.current = false
            }}
          >
            もう一回
          </button>
        </div>
      </div>
    )
  }
  const q = qs[i]
  const answered = chosen != null
  return (
    <div className="drill">
      <div className="battle-top">
        <button className="ghost" onClick={onExit}>
          <ArrowLeft size={18} /> やめる
        </button>
        <b>{CHOICE_INFO[kind].label}</b>
        <span className="fine">
          {i + 1}/{qs.length}
        </span>
      </div>
      <ChoiceView q={q} chosen={chosen} onAnswer={(c) => (setChosen(c), c === q.answer && setRight((r) => r + 1))} />
      {answered && (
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

/** 4択の数学の問題（練習・バトル・確認テストで共通） */
export function ChoiceView({ q, chosen, onAnswer }: { q: ChoiceQ; chosen: string | null; onAnswer: (c: string) => void }) {
  const answered = chosen != null
  return (
    <div className="question geo-q">
      <p className="proof-prompt big" dangerouslySetInnerHTML={{ __html: texHtml(q.prompt) }} />
      <div className="choices">
        {q.choices.map((c, k) => {
          const cls = !answered ? '' : c === q.answer ? 'right' : c === chosen ? 'wrong' : 'dim'
          return (
            <button key={c} className={`choice ${cls}`} disabled={answered} onClick={() => onAnswer(c)}>
              <span className="key">{k + 1}</span>
              <span className="tex-choice" dangerouslySetInnerHTML={{ __html: texHtml(c) }} />
              {answered && c === q.answer && <Check size={18} />}
              {answered && c === chosen && c !== q.answer && <X size={18} />}
            </button>
          )
        })}
      </div>
      {answered && chosen !== q.answer && q.note && <p className="fine proof-explain">{q.note}</p>}
      {answered && q.viz && <ProbViz v={q.viz} />}
    </div>
  )
}
