/**
 * ヨット：確率トレーニング（ゲームの場面から・難しさは自動）と、ひとりでヨット（ランキングつき）。
 */
import { useFocusMode } from '../focus'
import { useEffect, useMemo, useRef, useState } from 'react'
import { logActivity } from '../activity'
import { texHtml } from '../math/tex'
import { BONUS, BONUS_NEED, CATS, CAT_HOW, CAT_LABEL, type Cat, type Dice, type Sheet, UPPER, score, total, upperSum } from '../math/yacht/engine'
import { LEVEL_NAME, diffLevel } from '../math/yacht/engine'
import { type YQ, keptDice, loadRating, makeYQFromGame, makeYQNear, updateRating } from '../math/yacht/quiz'
import { yachtRanking, yachtSubmit, type YachtRank } from '../math/yacht/api'
import { Avatar } from '../avatar/Avatar'
import { ArrowLeft, Check, Trophy, X } from '../icons'

// ---------------- サイコロ ----------------
const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[26, 26], [50, 50], [74, 74]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
}
export function Die({ v, held = false, unknown = false, size = 52, onClick, rolling = false }: { v: number; held?: boolean; unknown?: boolean; size?: number; onClick?: () => void; rolling?: boolean }) {
  const body = (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`die ${held ? 'held' : ''} ${unknown ? 'unknown' : ''} ${rolling ? 'rolling' : ''}`}>
      <rect x="4" y="4" width="92" height="92" rx="18" />
      {unknown ? (
        <text x="50" y="66" textAnchor="middle" fontSize="48" fontWeight="800">
          ?
        </text>
      ) : (
        PIPS[v]?.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={v === 1 ? 11 : 9} className={v === 1 ? 'red' : ''} />)
      )}
    </svg>
  )
  if (!onClick) return body
  return (
    <button className="die-btn" onClick={onClick} aria-label={`${v}${held ? '（のこす）' : ''}`}>
      {body}
      <small>{held ? 'のこす' : '　'}</small>
    </button>
  )
}

/** 問題の場面（残す目はそのまま、振り直す目は「？」） */
function Scene({ d, kept, label }: { d: Dice; kept: boolean[]; label?: string }) {
  return (
    <div className="yacht-scene">
      {label && <b className="scene-label">{label}</b>}
      <div className="dice-row">
        {d.map((v, i) => (
          <Die key={i} v={v} held={kept[i]} unknown={!kept[i]} size={44} />
        ))}
      </div>
    </div>
  )
}

const T = ({ s }: { s: string }) => <span dangerouslySetInnerHTML={{ __html: texHtml(s) }} />

/** 1問の表示（トレーニングでもゲーム中でも使う） */
export function YQView({ q, chosen, onAnswer, showDiff = true }: { q: YQ; chosen: string | null; onAnswer: (c: string) => void; showDiff?: boolean }) {
  const answered = chosen != null
  return (
    <div className="question geo-q yacht-q">
      {showDiff && (
        <p className="fine yacht-diff">
          難しさ {q.diff}（{LEVEL_NAME[diffLevel(q.diff)]}）
        </p>
      )}
      {q.kind === 'compare' ? (
        <>
          <Scene d={q.dice} kept={q.kept} label="A" />
          <Scene d={q.dice} kept={q.keptB!} label="B" />
        </>
      ) : (
        <Scene d={q.dice} kept={q.kept} />
      )}
      <p className="geo-prompt">{q.prompt}</p>
      <div className="choices">
        {q.choices.map((c, k) => {
          const cls = !answered ? '' : c === q.answer ? 'right' : c === chosen ? 'wrong' : 'dim'
          return (
            <button key={c} className={`choice ${cls}`} disabled={answered} onClick={() => onAnswer(c)}>
              <span className="key">{k + 1}</span>
              <span>
                <T s={c} />
              </span>
              {answered && c === q.answer && <Check size={18} />}
              {answered && c === chosen && c !== q.answer && <X size={18} />}
            </button>
          )
        })}
      </div>
      {answered && (
        <div className="proof-explain fine">
          <p>{q.note}</p>
          {showDiff && <p>この問題のポイント：{q.why.join('・')}</p>}
        </div>
      )}
    </div>
  )
}

// ---------------- 確率トレーニング ----------------
const LEVELS: { label: string; target: number | null }[] = [
  { label: 'おまかせ（自動）', target: null },
  { label: 'Lv1 はじめ', target: 10 },
  { label: 'Lv2 基本', target: 30 },
  { label: 'Lv3 標準', target: 50 },
  { label: 'Lv4 発展', target: 70 },
  { label: 'Lv5 チャレンジ', target: 90 },
]
const COUNT = 10

export function YachtQuiz({ onExit }: { onExit: () => void }) {
  useFocusMode()
  const [lv, setLv] = useState<number | null>(null)
  const [rating, setRating] = useState(loadRating)
  const [q, setQ] = useState<YQ | null>(null)
  const [i, setI] = useState(0)
  const [ok, setOk] = useState(0)
  const [chosen, setChosen] = useState<string | null>(null)
  const start = useRef(0)

  const next = (r = rating, l = lv) => {
    const base = l != null ? LEVELS[l].target : null
    const target = base ?? Math.max(3, Math.min(97, r + (Math.random() * 16 - 8)))
    setQ(makeYQNear(target + (base != null ? Math.random() * 10 - 5 : 0)))
    setChosen(null)
  }

  if (lv == null)
    return (
      <div className="drill yacht-game">
        <div className="battle-top">
          <button className="ghost" onClick={onExit}>
            <ArrowLeft size={18} /> もどる
          </button>
          <b>ヨットで確率トレーニング</b>
        </div>
        <p className="fine">ヨットの場面から、確率の問題が出ます。答えは、全部の出方を数えた正確な値です。</p>
        <p>
          いまの「確率の力」：<b className="rating">{Math.round(rating)}</b>
          <span className="fine">（0〜100。正解すると上がり、難しい問題ほど大きく上がります）</span>
        </p>
        <div className="level-list">
          {LEVELS.map((l, k) => (
            <button
              key={l.label}
              className={k === 0 ? 'primary' : ''}
              onClick={() => {
                setLv(k)
                setI(0)
                setOk(0)
                start.current = Date.now()
                next(rating, k)
              }}
            >
              {l.label}
              {k === 0 && <small>　確率の力に合わせて出ます</small>}
            </button>
          ))}
        </div>
        <details className="fine">
          <summary>難しさの決め方</summary>
          <p>振り直す個数（6, 36, 216, 1296, 7776通り）、並べ方を数える必要があるか、場合分け、余事象が使えるか、2回振り直し（高校レベル）、2つの残し方の比較から、1問ごとに0〜100で決めています。</p>
        </details>
      </div>
    )

  if (i >= COUNT)
    return (
      <div className="drill yacht-game">
        <div className="result-card">
          <h2>
            {ok}/{COUNT}問 正解
          </h2>
          <p>
            確率の力：<b className="rating">{Math.round(rating)}</b>
          </p>
          <div className="row">
            <button onClick={() => setLv(null)}>レベルを選ぶ</button>
            <button
              className="primary"
              onClick={() => {
                setI(0)
                setOk(0)
                start.current = Date.now()
                next()
              }}
            >
              もう一回
            </button>
          </div>
        </div>
      </div>
    )

  return (
    <div className="drill yacht-game">
      <div className="battle-top">
        <button className="ghost" onClick={() => setLv(null)}>
          <ArrowLeft size={18} /> やめる
        </button>
        <b>確率トレーニング</b>
        <span className="fine">
          {i + 1}/{COUNT}　力 {Math.round(rating)}
        </span>
      </div>
      {q && (
        <YQView
          q={q}
          chosen={chosen}
          onAnswer={(c) => {
            setChosen(c)
            const good = c === q.answer
            if (good) setOk((x) => x + 1)
            setRating(updateRating(rating, q.diff, good))
          }}
        />
      )}
      {chosen != null && (
        <button
          className="primary big-btn"
          onClick={() => {
            const n = i + 1
            setI(n)
            if (n >= COUNT) logActivity('math', 'yacht', ok, COUNT, Date.now() - start.current)
            else next()
          }}
        >
          {i + 1 >= COUNT ? '結果を見る' : '次へ'}
        </button>
      )}
    </div>
  )
}

// ---------------- ひとりでヨット ----------------
type QuizMode = 'off' | 'some' | 'every'
const QUIZ_LABEL: Record<QuizMode, string> = { off: 'なし', some: 'ときどき', every: '毎回' }
const r6 = () => 1 + Math.floor(Math.random() * 6)

export function YachtGame({ onExit }: { onExit: () => void }) {
  useFocusMode()
  const [quizMode, setQuizMode] = useState<QuizMode>('some')
  const [started, setStarted] = useState(false)
  const [sheet, setSheet] = useState<Sheet>({})
  const [dice, setDice] = useState<Dice>([1, 1, 1, 1, 1])
  const [held, setHeld] = useState<boolean[]>([false, false, false, false, false])
  const [rolls, setRolls] = useState(0) // このターンで振った回数（0〜3）
  const [rolling, setRolling] = useState(false)
  const [quiz, setQuiz] = useState<YQ | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [qOk, setQOk] = useState(0)
  const [qN, setQN] = useState(0)
  const [rating, setRating] = useState(loadRating)
  const [sent, setSent] = useState<'no' | 'sending' | 'done' | 'error'>('no')
  const turn = CATS.filter((c) => sheet[c] != null).length + 1
  const over = turn > CATS.length
  const open = CATS.filter((c) => sheet[c] == null)

  const doRoll = () => {
    setRolling(true)
    setTimeout(() => {
      setDice((d) => d.map((v, i) => (held[i] ? v : r6())))
      setRolls((r) => r + 1)
      setRolling(false)
    }, 450)
  }
  const roll = () => {
    if (rolls >= 3 || rolling) return
    // 1回振ったあと、残す目を決めて振り直すときに、その場面の確率クイズ
    const want = quizMode === 'every' || (quizMode === 'some' && Math.random() < 0.4)
    if (rolls >= 1 && want) {
      const q = makeYQFromGame(dice, held, open)
      if (q) {
        setQuiz(q)
        setChosen(null)
        return
      }
    }
    doRoll()
  }
  const put = (c: Cat) => {
    if (rolls === 0 || sheet[c] != null) return
    setSheet((s) => ({ ...s, [c]: score(c, dice) }))
    setHeld([false, false, false, false, false])
    setRolls(0)
  }

  useEffect(() => {
    if (!over || sent !== 'no') return
    setSent('sending')
    logActivity('math', 'yacht-game', qOk, Math.max(qN, 1))
    yachtSubmit(total(sheet), qOk, qN)
      .then(() => setSent('done'))
      .catch(() => setSent('error'))
  }, [over, sent, sheet, qOk, qN])

  if (!started)
    return (
      <div className="drill yacht-game">
        <div className="battle-top">
          <button className="ghost" onClick={onExit}>
            <ArrowLeft size={18} /> もどる
          </button>
          <b>ひとりでヨット</b>
        </div>
        <div className="yacht-rules fine">
          <p>サイコロ5個を、1ターンに3回まで振れます（残したい目をタップしてから振り直し）。振り終わったら、12の欄のどれか1つに点を書きます。12ターンで合計点を競います。</p>
          <ul>
            {CATS.map((c) => (
              <li key={c}>
                <b>{CAT_LABEL[c]}</b>：{CAT_HOW[c]}
              </li>
            ))}
            <li>
              <b>ボーナス</b>：1〜6の合計が{BONUS_NEED}点以上で+{BONUS}点
            </li>
          </ul>
        </div>
        <p>確率クイズ（振り直す前に、その場面の問題が出ます）</p>
        <div className="seg">
          {(Object.keys(QUIZ_LABEL) as QuizMode[]).map((m) => (
            <button key={m} className={quizMode === m ? 'on' : ''} onClick={() => setQuizMode(m)}>
              {QUIZ_LABEL[m]}
            </button>
          ))}
        </div>
        <button className="primary big-btn" onClick={() => setStarted(true)}>
          はじめる
        </button>
      </div>
    )

  if (quiz)
    return (
      <div className="drill yacht-game">
        <div className="battle-top">
          <b>確率クイズ</b>
          <span className="fine">
            正解 {qOk}/{qN}
          </span>
        </div>
        <YQView
          q={quiz}
          chosen={chosen}
          onAnswer={(c) => {
            setChosen(c)
            setQN((x) => x + 1)
            const good = c === quiz.answer
            if (good) setQOk((x) => x + 1)
            setRating(updateRating(rating, quiz.diff, good))
          }}
        />
        {chosen != null && (
          <button
            className="primary big-btn"
            onClick={() => {
              setQuiz(null)
              doRoll()
            }}
          >
            振り直す
          </button>
        )}
      </div>
    )

  if (over)
    return (
      <div className="drill yacht-game">
        <div className="result-card">
          <h2>{total(sheet)}点</h2>
          <p>
            確率クイズ {qOk}/{qN}問正解・確率の力 {Math.round(rating)}
          </p>
          <p className="fine">{sent === 'sending' ? 'ランキングに送っています…' : sent === 'done' ? 'ランキングに送りました' : sent === 'error' ? 'ランキングに送れませんでした' : ''}</p>
          <YachtRanking />
          <div className="row">
            <button onClick={onExit}>もどる</button>
            <button
              className="primary"
              onClick={() => {
                setSheet({})
                setRolls(0)
                setHeld([false, false, false, false, false])
                setQOk(0)
                setQN(0)
                setSent('no')
              }}
            >
              もう一回
            </button>
          </div>
        </div>
      </div>
    )

  return (
    <div className="drill yacht-game">
      <div className="battle-top">
        <button className="ghost" onClick={onExit}>
          <ArrowLeft size={18} /> やめる
        </button>
        <b>
          ターン {turn}/{CATS.length}
        </b>
        <span className="fine">合計 {total(sheet)}点</span>
      </div>
      <div className="dice-row big">
        {dice.map((v, i) => (
          <Die key={i} v={v} held={held[i]} unknown={rolls === 0} rolling={rolling && !held[i]} size={58} onClick={rolls > 0 && rolls < 3 ? () => setHeld((h) => h.map((x, k) => (k === i ? !x : x))) : undefined} />
        ))}
      </div>
      <button className="primary big-btn" disabled={rolls >= 3 || rolling} onClick={roll}>
        {rolls === 0 ? 'サイコロを振る' : rolls >= 3 ? '欄を選んでください' : `振り直す（あと${3 - rolls}回）`}
      </button>
      {rolls > 0 && rolls < 3 && <p className="fine center-text">残したい目をタップ（{keptDice(dice, held).length}個のこす）</p>}
      <table className="yacht-sheet">
        <tbody>
          {CATS.map((c) => {
            const done = sheet[c] != null
            const pv = rolls > 0 && !done ? score(c, dice) : null
            return (
              <tr key={c} className={`${done ? 'done' : ''} ${pv != null ? 'can' : ''}`} onClick={() => !done && put(c)}>
                <th>{CAT_LABEL[c]}</th>
                <td className="fine">{CAT_HOW[c]}</td>
                <td className="pts">{done ? sheet[c] : pv != null ? <span className="preview">{pv}</span> : ''}</td>
              </tr>
            )
          })}
          <tr className="bonus">
            <th>ボーナス</th>
            <td className="fine">
              1〜6の合計 {upperSum(sheet)}/{BONUS_NEED}
            </td>
            <td className="pts">{upperSum(sheet) >= BONUS_NEED ? BONUS : UPPER.every((u) => sheet[u] != null) ? 0 : ''}</td>
          </tr>
        </tbody>
      </table>
      <p className="fine center-text">
        確率クイズ：{QUIZ_LABEL[quizMode]}（正解 {qOk}/{qN}）
      </p>
    </div>
  )
}

// ---------------- ランキング ----------------
export function YachtRanking() {
  const [period, setPeriod] = useState<'week' | 'all'>('week')
  const [rows, setRows] = useState<YachtRank[] | null>(null)
  const [err, setErr] = useState(false)
  useEffect(() => {
    let alive = true
    setRows(null)
    setErr(false)
    yachtRanking(period)
      .then((r) => alive && setRows(r))
      .catch(() => alive && setErr(true))
    return () => {
      alive = false
    }
  }, [period])
  const list = useMemo(() => rows ?? [], [rows])
  return (
    <section className="yacht-ranking">
      <h3>
        <Trophy size={18} /> ヨット ランキング
      </h3>
      <div className="seg small">
        <button className={period === 'week' ? 'on' : ''} onClick={() => setPeriod('week')}>
          今週
        </button>
        <button className={period === 'all' ? 'on' : ''} onClick={() => setPeriod('all')}>
          これまで
        </button>
      </div>
      {err ? (
        <p className="fine">ランキングを読めませんでした（先生に SQL の実行をお願いしてください）</p>
      ) : rows == null ? (
        <p className="fine">読み込み中…</p>
      ) : list.length === 0 ? (
        <p className="fine">まだ記録がありません</p>
      ) : (
        <ol className="yacht-rank">
          {list.map((r, k) => (
            <li key={k} className={r.me ? 'me' : ''}>
              <span className="place">{k + 1}</span>
              <Avatar value={r.avatar} size={32} />
              <span className="name">{r.name}</span>
              <b>{r.score}点</b>
              <small className="fine">クイズ {r.quiz_ok}/{r.quiz_n}</small>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

