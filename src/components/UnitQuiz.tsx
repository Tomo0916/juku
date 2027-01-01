import { useEffect, useMemo, useRef, useState } from 'react'
import { SolveTop, shortChoices } from './SolveTop'
import { useProfile } from '../avatar/profile'
import { checkUnits, type CheckUnit } from '../checks'
import { fetchTodayUnit } from '../study'
import { starsOf, useUnitStats } from '../stars'
import { CheckTest } from './CheckTest'
import { useFocusMode } from '../focus'
import { logActivity } from '../activity'
import { UNITS, type UnitQ, type UnitSubject, makeUnitQ } from '../subjects/units'
import { texHtml } from '../math/tex'
import { ProbViz } from './ProbViz'
import { FlagImg } from '../social/Flag'
import { IimawashiBook, IimawashiCorner } from './IimawashiBook'
import { II_THEMES } from '../subjects/iimawashi'

/** 数式（$…$）があれば KaTeX で */
const T = ({ s, tex }: { s: string; tex?: boolean }) => (tex ? <span dangerouslySetInnerHTML={{ __html: texHtml(s) }} /> : <>{s}</>)
import { Check, Sword, X } from '../icons'

const COUNT = 10

/** 一問一答の練習（10問。まちがえた問題はやり直せる） */
export function UnitQuiz({ units, title, onExit }: { units: string[]; title: string; onExit: () => void }) {
  useFocusMode()
  const subject = (UNITS.find((u) => u.id === units[0])?.subject ?? 'social') as UnitSubject
  const make = () => {
    const out: UnitQ[] = []
    for (let i = 0; i < 80 && out.length < COUNT; i++) {
      const q = makeUnitQ(units)
      if (!out.some((x) => x.key === q.key)) out.push(q)
    }
    return out
  }
  const [qs, setQs] = useState<UnitQ[]>(make)
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<string | null>(null)
  const [log, setLog] = useState<{ q: UnitQ; ok: boolean }[]>([])
  const logged = useRef(false)
  const q = qs[i]

  if (i >= qs.length) {
    const right = log.filter((l) => l.ok).length
    const wrong = log.filter((l) => !l.ok)
    if (!logged.current) {
      logged.current = true
      logActivity(subject, units.length === 1 ? units[0] : 'mix', right, log.length)
    }
    return (
      <div className="drill-result">
        <h2>{title}</h2>
        <div className="big-time">
          {right} / {qs.length}
        </div>
        {wrong.length > 0 && (
          <ul className="geo-wrong">
            {wrong.map((l, k) => (
              <li key={k}>
                <span className="fine">
                  <T s={l.q.prompt} tex={l.q.tex} />
                </span>
                <b>
                  <T s={l.q.answer} tex={l.q.tex} />
                </b>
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
              setQs(wrong.length ? wrong.map((l) => l.q) : make())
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
      <SolveTop title={title} marks={log.map((l) => l.ok)} total={qs.length} cur={i} onExit={onExit} />
      <UnitQuestionView q={q} chosen={chosen} onAnswer={(c) => (setChosen(c), setLog((l) => [...l, { q, ok: c === q.answer }]))} />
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

export function UnitQuestionView({ q, chosen, onAnswer }: { q: UnitQ; chosen: string | null; onAnswer: (c: string) => void }) {
  const answered = chosen != null
  return (
    <div className="question geo-q">
      {q.flag && (
        <div className="q-flag">
          <FlagImg a2={q.flag} name="問題" size={200} />
        </div>
      )}
      <p className="geo-prompt">
        <T s={q.prompt} tex={q.tex} />
      </p>
      <div className={`choices ${shortChoices(q.choices) ? 'short' : ''}`}>
        {q.choices.map((c, k) => {
          const cls = !answered ? '' : c === q.answer ? 'right' : c === chosen ? 'wrong' : 'dim'
          return (
            <button key={c} className={`choice ${cls}`} disabled={answered} onClick={() => onAnswer(c)}>
              <span className="key">{k + 1}</span>
              <span>
                <T s={c} tex={q.tex} />
              </span>
              {answered && c === q.answer && <Check size={18} />}
              {answered && c === chosen && c !== q.answer && <X size={18} />}
            </button>
          )
        })}
      </div>
      {answered && q.note && (
        <p className="fine proof-explain">
          <T s={q.note} tex={q.tex} />
        </p>
      )}
      {answered && q.viz && <ProbViz v={q.viz} />}
    </div>
  )
}

/** 単元の一覧（分野ごと）。タップで練習。複数選んでまぜることもできる */
/** 単元の一覧。onPlay で、どの単元を始めるかを親に知らせる（練習の画面は親が全体に出す） */
export function UnitList({ subject, fields, onPlay }: { subject: UnitSubject; fields?: string[]; onPlay: (units: string[], title: string) => void }) {
  const list = UNITS.filter((u) => u.subject === subject && (!fields || fields.includes(u.field)))
  const groups = useMemo(() => [...new Set(list.map((u) => u.field))], [list])
  const [picked, setPicked] = useState<string[]>([])
  const [mixing, setMixing] = useState(false)
  const [boss, setBoss] = useState<CheckUnit | null>(null)
  const [today, setToday] = useState<string | null>(null)
  const stats = useUnitStats()
  const prof = useProfile()
  const passes = prof.passes ?? {}
  useEffect(() => {
    void fetchTodayUnit().then((t) => setToday(t?.unit ?? null))
  }, [])
  // 単元ボス：画面いっぱいに出す（数学のページなど、ほかの部品の上に重ねる）
  if (boss)
    return (
      <div className="check-overlay app">
        <CheckTest unit={boss} onExit={() => setBoss(null)} />
      </div>
    )
  const openBoss = (id: string) => {
    const c = checkUnits([]).find((x) => x.id === `unit:${id}`)
    if (c) setBoss(c)
  }
  return (
    <>
      <div className="unit-tools">
        <button className={`ghost small ${mixing ? 'on' : ''}`} onClick={() => (setMixing(!mixing), setPicked([]))}>
          {mixing ? 'まぜるのをやめる' : 'いくつか選んでまぜる'}
        </button>
      </div>
      {groups.map((g) => (
        <section key={g} className="subject-section">
          <h3>{g}</h3>
          <ul className="unit-rows">
            {list
              .filter((u) => u.field === g)
              .map((u) => {
                const st = starsOf(u.id, stats, passes)
                const on = picked.includes(u.id)
                return (
                  <li key={u.id} className={`unit-row ${today === u.id ? 'today' : ''} ${on ? 'on' : ''}`}>
                    <button
                      className="unit-go"
                      onClick={() =>
                        mixing ? setPicked(on ? picked.filter((x) => x !== u.id) : [...picked, u.id]) : onPlay([u.id], u.label)
                      }
                      aria-pressed={mixing ? on : undefined}
                    >
                      <span className="unit-tags">
                        <span className="grade">{u.grade}</span>
                        {today === u.id && <span className="tag-today">先生が配った</span>}
                      </span>
                      <b>{u.label}</b>
                      <span className="stars" aria-label={`星${st}つ`}>
                        {'★★★'.slice(0, st)}
                        <span className="off">{'★★★'.slice(0, 3 - st)}</span>
                      </span>
                    </button>
                    {!mixing && (
                      <button className={`boss-btn ${st === 3 ? 'won' : ''}`} onClick={() => openBoss(u.id)} aria-label={`${u.label}の単元ボス（確認テスト）`}>
                        <Sword size={18} />
                        {st === 3 ? '合格' : 'ボス'}
                      </button>
                    )}
                  </li>
                )
              })}
          </ul>
        </section>
      ))}
      {mixing && picked.length > 0 && (
        <button className="primary big-btn sticky-btn" disabled={picked.length < 2} onClick={() => setPlaying(picked)}>
          {picked.length < 2 ? 'もう1つ選んでね' : `選んだ${picked.length}単元をまぜて10問`}
        </button>
      )}
    </>
  )
  function setPlaying(ids: string[]) {
    onPlay(ids, `${ids.length}単元のミックス`)
  }
}

/** 理科・国語のホーム：単元の一覧と練習（宿題から来たらすぐ始める） */
export function UnitsHome({ subject, intro, launch, onLaunched }: { subject: UnitSubject; intro: string; launch?: { unit?: string; n: number } | null; onLaunched?: () => void }) {
  const [play, setPlay] = useState<{ units: string[]; title: string } | null>(null)
  const [book, setBook] = useState('') // 言い回しずかんで開いているテーマ（空なら閉じている）
  const start = (units: string[], title: string) => setPlay({ units, title })
  useEffect(() => {
    const u = launch?.unit ? UNITS.find((x) => x.id === launch.unit) : null
    if (u) {
      setPlay({ units: [u.id], title: u.label })
      onLaunched?.()
    }
  }, [launch?.n]) // eslint-disable-line react-hooks/exhaustive-deps
  if (play) return <UnitQuiz units={play.units} title={play.title} onExit={() => setPlay(null)} />
  if (book) return <IimawashiBook theme={book} setTheme={setBook} onExit={() => setBook('')} onPlay={start} />
  return (
    <div className="units-home">
      <p className="fine">{intro}</p>
      {subject === 'japanese' && <IimawashiCorner onBook={() => (setBook(II_THEMES[0].id), window.scrollTo({ top: 0 }))} onPlay={start} />}
      <UnitList subject={subject} onPlay={start} />
    </div>
  )
}
