import { useEffect, useMemo, useRef, useState } from 'react'
import { SolveTop } from './SolveTop'
import { useFocusMode } from '../focus'
import { ProbViz } from './ProbViz'
import { FlagImg } from '../social/Flag'
import { logActivity } from '../activity'
import { loadProfile } from '../avatar/profile'
import { CHECK_COUNT, type CheckQ, type CheckUnit, PASS_RATE, makeCheck, sendCheck } from '../checks'
import { parseAnswer } from '../math/calc'
import { texHtml } from '../math/tex'
import { Check, Trophy, X } from '../icons'
import { NumPad } from './NumPad'
import { JapanMap } from '../social/JapanMap'
import { OKINAWA_VIEW, REGIONS } from '../social/geo'

/** 確認テスト（10問・8割で合格） */
export function CheckTest({ unit, onExit }: { unit: CheckUnit; onExit: () => void }) {
  useFocusMode()
  const [qs, setQs] = useState<CheckQ[]>(() => makeCheck(unit))
  const [i, setI] = useState(0)
  const [chosen, setChosen] = useState<string | null>(null)
  const [right, setRight] = useState(0)
  const [marks, setMarks] = useState<boolean[]>([])
  const [val, setVal] = useState('')
  const [result, setResult] = useState<{ pass: boolean; saved: boolean | null } | null>(null)
  const sent = useRef(false)
  const q = qs[i]

  const answer = (c: string) => {
    if (chosen != null) return
    setChosen(c)
    setMarks((m) => [...m, c === q.answer])
    if (c === q.answer) setRight((r) => r + 1)
  }
  const next = () => {
    setChosen(null)
    setVal('')
    setI(i + 1)
  }
  useEffect(() => {
    if (i < qs.length || sent.current) return
    sent.current = true
    const pass = right >= Math.ceil(qs.length * PASS_RATE)
    setResult({ pass, saved: null })
    logActivity(unit.subject, `check:${unit.id}`, right, qs.length)
    if (pass)
      void sendCheck(unit.id, right, qs.length)
        .then((ok) => {
          setResult({ pass, saved: ok })
          void loadProfile()
        })
        .catch(() => setResult({ pass, saved: false }))
  }, [i, qs.length, right, unit])

  if (i >= qs.length && result) {
    return (
      <div className="drill-result">
        <h2>確認テスト：{unit.label}</h2>
        <div className="big-time">
          {right} / {qs.length}
        </div>
        {result.pass ? (
          <p className="new-best">
            <Trophy size={22} /> 合格！ Lv が上がり、装備が強くなります
          </p>
        ) : (
          <p className="fine">合格は {Math.ceil(CHECK_COUNT * PASS_RATE)}問以上。練習してから、もう一度挑戦しよう。</p>
        )}
        {result.pass && result.saved === false && <p className="error fine">合格を保存できませんでした。通信を確かめて、もう一度受けてください。</p>}
        <div className="row">
          <button className="ghost" onClick={onExit}>
            もどる
          </button>
          <button
            className="primary"
            onClick={() => {
              setQs(makeCheck(unit))
              setI(0)
              setRight(0)
              setMarks([])
              setResult(null)
              sent.current = false
            }}
          >
            もう一度
          </button>
        </div>
      </div>
    )
  }
  if (!q) return null
  const answered = chosen != null
  return (
    <div className="drill check-test solve">
      <SolveTop title={`単元ボス：${unit.label}`} marks={marks} total={qs.length} cur={i} onExit={() => window.confirm('単元ボス（確認テスト）をやめますか？') && onExit()} />
      <div className="progress-line">
        <i style={{ width: `${(i / qs.length) * 100}%` }} />
      </div>
      <QView q={q} answered={answered} />
      {q.number != null ? (
        <>
          <div className={`calc-prompt ${answered ? (chosen === q.answer ? 'right' : 'wrong') : ''}`}>
            <span className="expr">{q.prompt} =</span>
            <span className="ans">{val || ' '}</span>
          </div>
          {answered && chosen !== q.answer && <p className="answer-line">正解：<b>{q.answer}</b></p>}
          {!answered && (
            <NumPad
              value={val}
              onChange={setVal}
              minus={q.minus}
              onSubmit={() => {
                const a = parseAnswer(val)
                if (a !== null) answer(a === q.number ? q.answer : String(a))
              }}
            />
          )}
        </>
      ) : (
        <div className="choices">
          {q.choices!.map((c, k) => {
            const cls = !answered ? '' : c === q.answer ? 'right' : c === chosen ? 'wrong' : 'dim'
            return (
              <button key={c + k} className={`choice ${cls}`} disabled={answered} onClick={() => answer(c)}>
                <span className="key">{k + 1}</span>
                {q.tex ? <span dangerouslySetInnerHTML={{ __html: texHtml(c) }} /> : <span>{c}</span>}
                {answered && c === q.answer && <Check size={18} />}
                {answered && c === chosen && c !== q.answer && <X size={18} />}
              </button>
            )
          })}
        </div>
      )}
      {answered && chosen !== q.answer && q.note && <p className="fine proof-explain" dangerouslySetInnerHTML={{ __html: q.tex ? texHtml(q.note) : escapeText(q.note) }} />}
      {answered && chosen !== q.answer && q.viz && <ProbViz v={q.viz} />}
      {answered && (
        <button className="primary big-btn" onClick={next}>
          {i + 1 >= qs.length ? '結果を見る' : '次へ'}
        </button>
      )}
    </div>
  )
}

const escapeText = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)

function QView({ q, answered }: { q: CheckQ; answered: boolean }) {
  const region = useMemo(() => (q.geo ? REGIONS.find((r) => r.key === q.geo!.region) : null), [q.geo])
  if (q.number != null) return null
  return (
    <>
      {q.figure && <div className="proof-fig" dangerouslySetInnerHTML={{ __html: q.figure }} />}
      {q.flag && (
        <div className="q-flag">
          <FlagImg a2={q.flag} name="問題" size={200} />
        </div>
      )}
      {q.geo?.mapPref && region && (
        <div className="geo-map">
          <JapanMap view={q.geo.mapPref === 'okinawa' ? OKINAWA_VIEW : region.view} region={region.key} highlight={q.geo.kind === 'gpref' || answered ? q.geo.mapPref : undefined} />
        </div>
      )}
      {q.tex ? <p className="proof-prompt" dangerouslySetInnerHTML={{ __html: texHtml(q.prompt) }} /> : <p className="geo-prompt">{q.prompt}</p>}
    </>
  )
}
