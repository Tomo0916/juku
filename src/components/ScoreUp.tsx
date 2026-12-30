import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, Check } from '../icons'
import { supabase } from '../supabase'
import { CAUSES, SCORE_SUBJECTS, type Points, type Sheet, stepsDone, total } from '../scores'

const FEELS = ['◎', '○', '△', '×']
const dateText = (d: string | null) => (d ? new Date(d + 'T00:00:00').toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' }) : '')

/** わたし →「成績アップ」：テストの前・当日・返ってきた日・その週の4つを書く */
export function ScoreUp({ onBack }: { onBack: () => void }) {
  const [list, setList] = useState<Sheet[] | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const [err, setErr] = useState('')

  const load = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase.rpc('score_my_sheets')
    if (error) setErr(error.message)
    else setList(data as Sheet[])
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  const open = list?.find((s) => s.test_id === openId)
  if (open) return <SheetEdit sheet={open} onBack={() => setOpenId(null)} onSaved={load} />

  const done = (list ?? []).filter((s) => total(s.actual) != null).slice().reverse()
  return (
    <div className="score-page">
      <div className="list-top">
        <button className="ghost" onClick={onBack}>
          <ArrowLeft size={18} /> 戻る
        </button>
        <h2>成績アップ</h2>
      </div>
      <p className="fine">定期テストごとに、①テストの前の目標 → ②テストの日の手ごたえ → ③返ってきた結果 → ④次の対策 を書きます。紙のシートに書いたあと、点数と原因の数だけここに入れてください。</p>
      {err && <p className="fine">読みこめませんでした：{err}</p>}
      {list && list.length === 0 && <p className="fine">まだテストがありません。先生がテストを登録すると、ここに出ます。</p>}
      <ul className="score-list">
        {list?.map((s) => {
          const st = stepsDone(s)
          return (
            <li key={s.test_id}>
              <button className="score-item" onClick={() => setOpenId(s.test_id)}>
                <span className="score-name">
                  {s.name}
                  {s.test_date && <small>　{dateText(s.test_date)}</small>}
                </span>
                <span className="score-steps" aria-label="書いたところ">
                  {([1, 2, 3, 4] as const).map((k) => (
                    <i key={k} className={st[k] ? 'on' : ''}>
                      {'①②③④'[k - 1]}
                    </i>
                  ))}
                </span>
                {s.teacher_comment && <span className="badge">先生のコメント</span>}
              </button>
            </li>
          )
        })}
      </ul>
      {done.length > 0 && (
        <section>
          <h3>自分の変化（5教科の合計）</h3>
          <ScoreChart sheets={done} />
          <p className="fine">予想と結果の差が小さくなってきたら、自分の実力が分かってきたしるしです。</p>
        </section>
      )}
    </div>
  )
}

/** テストごとの 目標・予想・結果 の折れ線 */
export function ScoreChart({ sheets }: { sheets: Sheet[] }) {
  const W = 320, H = 160, L = 34, B = 24, T = 10
  const vals = sheets.flatMap((s) => [total(s.target), total(s.predicted), total(s.actual)]).filter((x): x is number => x != null)
  const max = Math.max(100, ...vals), min = Math.max(0, Math.min(...vals) - 20)
  const x = (i: number) => L + (sheets.length === 1 ? (W - L - 10) / 2 : (i * (W - L - 10)) / (sheets.length - 1))
  const y = (v: number) => T + ((max - v) * (H - T - B)) / Math.max(1, max - min)
  const line = (key: 'target' | 'predicted' | 'actual', cls: string) => {
    const pts = sheets.map((s, i) => [i, total(s[key])] as const).filter(([, v]) => v != null) as [number, number][]
    return (
      <g className={cls}>
        <polyline points={pts.map(([i, v]) => `${x(i)},${y(v)}`).join(' ')} fill="none" />
        {pts.map(([i, v]) => (
          <circle key={i} cx={x(i)} cy={y(v)} r={3.5} />
        ))}
      </g>
    )
  }
  return (
    <figure className="score-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="テストごとの目標・予想・結果の合計点">
        {[min, Math.round((min + max) / 2), max].map((v) => (
          <g key={v}>
            <line x1={L} x2={W - 6} y1={y(v)} y2={y(v)} className="grid" />
            <text x={L - 4} y={y(v) + 4} textAnchor="end">
              {v}
            </text>
          </g>
        ))}
        {sheets.map((s, i) => (
          <text key={s.test_id} x={x(i)} y={H - 6} textAnchor="middle">
            {s.name.length > 6 ? s.name.slice(0, 6) + '…' : s.name}
          </text>
        ))}
        {line('target', 'l-target')}
        {line('predicted', 'l-pred')}
        {line('actual', 'l-actual')}
      </svg>
      <figcaption className="score-legend">
        <span className="l-target">● 目標</span>
        <span className="l-pred">● 予想</span>
        <span className="l-actual">● 結果</span>
      </figcaption>
    </figure>
  )
}

function PointRow({ label, value, onChange }: { label: string; value: Points; onChange: (p: Points) => void }) {
  return (
    <div className="score-points">
      <span className="fine">{label}</span>
      {SCORE_SUBJECTS.map((s) => (
        <label key={s}>
          {s}
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            value={value[s] ?? ''}
            onChange={(e) => {
              const n = e.target.value === '' ? null : Math.max(0, Math.min(100, Math.round(Number(e.target.value))))
              const next = { ...value }
              if (n == null || Number.isNaN(n)) delete next[s]
              else next[s] = n
              onChange(next)
            }}
          />
        </label>
      ))}
      <b className="score-total">合計 {total(value) ?? '–'}</b>
    </div>
  )
}

function SheetEdit({ sheet, onBack, onSaved }: { sheet: Sheet; onBack: () => void; onSaved: () => Promise<void> }) {
  const [target, setTarget] = useState<Points>(sheet.target ?? {})
  const [predicted, setPredicted] = useState<Points>(sheet.predicted ?? {})
  const [feel, setFeel] = useState(sheet.feel ?? '')
  const [actual, setActual] = useState<Points>(sheet.actual ?? {})
  const [causes, setCauses] = useState<Points>(sheet.causes ?? {})
  const [keep, setKeep] = useState(sheet.keep_text ?? '')
  const [change, setChange] = useState(sheet.change_text ?? '')
  const [practice, setPractice] = useState(sheet.practice_text ?? '')
  const [nextGoal, setNextGoal] = useState<string>(sheet.next_goal != null ? String(sheet.next_goal) : '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const st = stepsDone({ target, predicted, feel, actual, keep_text: keep, change_text: change, practice_text: practice, next_goal: nextGoal === '' ? null : Number(nextGoal) })

  const save = async () => {
    if (!supabase) return
    setBusy(true)
    setMsg('')
    const { error } = await supabase.rpc('score_sheet_save', {
      p_test_id: sheet.test_id,
      p_target: target,
      p_predicted: predicted,
      p_feel: feel,
      p_actual: actual,
      p_causes: causes,
      p_keep: keep,
      p_change: change,
      p_practice: practice,
      p_next_goal: nextGoal === '' ? null : Math.max(0, Math.min(500, Math.round(Number(nextGoal)))),
    })
    setBusy(false)
    if (error) setMsg(`保存できませんでした：${error.message}`)
    else {
      setMsg('保存しました。')
      await onSaved()
    }
  }
  const tt = total(target), ta = total(actual), tp = total(predicted)
  const sumCauses = CAUSES.reduce((a, c) => a + (causes[c.id] ?? 0), 0)

  return (
    <div className="score-page">
      <div className="list-top">
        <button className="ghost" onClick={onBack}>
          <ArrowLeft size={18} /> 一覧
        </button>
        <h2>{sheet.name}</h2>
      </div>
      {sheet.teacher_comment && (
        <section className="score-comment">
          <b>先生から</b>
          <p>{sheet.teacher_comment}</p>
        </section>
      )}

      <section className={`score-card ${st[1] ? 'done' : ''}`}>
        <h3>{st[1] && <Check size={14} />} ① テストの前（約2週間前）：目標点</h3>
        <PointRow label="目標" value={target} onChange={setTarget} />
        <p className="fine">2週間の計画表は紙に書いて、毎日 ○△× をつけましょう。</p>
      </section>

      <section className={`score-card ${st[2] ? 'done' : ''}`}>
        <h3>{st[2] && <Check size={14} />} ② テストの日：予想点と手ごたえ</h3>
        <PointRow label="予想" value={predicted} onChange={setPredicted} />
        <div className="seg" role="group" aria-label="手ごたえ">
          {FEELS.map((f) => (
            <button key={f} className={feel === f ? 'on' : ''} onClick={() => setFeel(feel === f ? '' : f)}>
              {f}
            </button>
          ))}
        </div>
      </section>

      <section className={`score-card ${st[3] ? 'done' : ''}`}>
        <h3>{st[3] && <Check size={14} />} ③ 返ってきた日：結果とミスの原因</h3>
        <PointRow label="結果" value={actual} onChange={setActual} />
        {ta != null && (
          <p className="score-diff">
            {tt != null && <>目標との差 <b className={ta >= tt ? 'up' : 'down'}>{ta - tt >= 0 ? '+' : ''}{ta - tt}</b>　</>}
            {tp != null && <>予想との差 <b>{ta - tp >= 0 ? '+' : ''}{ta - tp}</b></>}
          </p>
        )}
        <p className="fine">まちがえた問題を見直して、原因ごとに何問あったかを入れます（合計 {sumCauses}問）。</p>
        <div className="score-causes">
          {CAUSES.map((c) => (
            <label key={c.id}>
              {c.label}
              <span className="stepper">
                <button aria-label={`${c.label}を1つ減らす`} onClick={() => setCauses({ ...causes, [c.id]: Math.max(0, (causes[c.id] ?? 0) - 1) })}>
                  −
                </button>
                <b>{causes[c.id] ?? 0}</b>
                <button aria-label={`${c.label}を1つ増やす`} onClick={() => setCauses({ ...causes, [c.id]: Math.min(99, (causes[c.id] ?? 0) + 1) })}>
                  ＋
                </button>
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className={`score-card ${st[4] ? 'done' : ''}`}>
        <h3>{st[4] && <Check size={14} />} ④ その週の授業：次の対策</h3>
        <label className="score-text">
          続けること
          <textarea rows={2} maxLength={400} value={keep} onChange={(e) => setKeep(e.target.value)} />
        </label>
        <label className="score-text">
          変えること
          <textarea rows={2} maxLength={400} value={change} onChange={(e) => setChange(e.target.value)} />
        </label>
        <label className="score-text">
          塾で練習したいこと（単元や問題）
          <textarea rows={2} maxLength={400} value={practice} onChange={(e) => setPractice(e.target.value)} />
        </label>
        <label className="score-text">
          次の目標（5教科の合計）
          <input type="number" inputMode="numeric" min={0} max={500} value={nextGoal} onChange={(e) => setNextGoal(e.target.value)} />
        </label>
      </section>

      <div className="row score-save">
        <button className="primary" disabled={busy} onClick={() => void save()}>
          {busy ? '保存中…' : '保存する'}
        </button>
      </div>
      {msg && <p className="fine">{msg}</p>}
    </div>
  )
}
