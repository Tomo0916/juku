import { useCallback, useEffect, useState } from 'react'
import { displayName } from '../account'
import { supabase } from '../supabase'
import { CAUSES, type Sheet, stepsDone, total } from '../scores'

type TestRow = { id: number; name: string; test_date: string | null; sheets: number }
type Row = Omit<Sheet, 'test_id' | 'name' | 'test_date'> & { email: string; user_id: string | null }

const STEP_LABEL = ['① 目標', '② 当日', '③ 結果', '④ 次へ']

/** 講師用ページ：成績アップ（テストの登録・提出チェック・点数の変化・ミスの原因・コメント） */
export function AdminScores() {
  const [tests, setTests] = useState<TestRow[] | null>(null)
  const [testId, setTestId] = useState<number | null>(null)
  const [rows, setRows] = useState<Row[] | null>(null)
  const [name, setName] = useState('')
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)

  const loadTests = useCallback(async () => {
    if (!supabase) return
    const { data, error } = await supabase.rpc('admin_score_tests')
    if (!error) {
      const t = data as TestRow[]
      setTests(t)
      setTestId((cur) => cur ?? t[0]?.id ?? null)
    }
  }, [])
  const loadRows = useCallback(async () => {
    if (!supabase || testId == null) return
    const { data, error } = await supabase.rpc('admin_score_sheets', { p_test_id: testId })
    if (!error) setRows(data as Row[])
  }, [testId])
  useEffect(() => {
    if (open) void loadTests()
  }, [open, loadTests])
  useEffect(() => {
    setRows(null)
    if (open) void loadRows()
  }, [open, loadRows])

  if (!supabase) return null
  const sb = supabase
  const addTest = async () => {
    setBusy(true)
    const { data, error } = await sb.rpc('admin_score_test_save', { p_id: null, p_name: name, p_date: date || null })
    setBusy(false)
    if (error) return window.alert(`うまくいきませんでした：${error.message}`)
    setName('')
    setDate('')
    setTestId(data as number)
    await loadTests()
  }
  const removeTest = async (t: TestRow) => {
    if (!window.confirm(`「${t.name}」を消しますか？（まだだれも書いていないテストだけ消せます）`)) return
    const { error } = await sb.rpc('admin_score_test_delete', { p_id: t.id })
    if (error) return window.alert(error.message)
    setTestId(null)
    await loadTests()
  }
  const saveComment = async (r: Row, comment: string, paper: Record<string, boolean>) => {
    if (!r.user_id || testId == null) return window.alert('この生徒はまだ登録していないので、記録を残せません。')
    const { error } = await sb.rpc('admin_score_comment', { p_test_id: testId, p_user_id: r.user_id, p_comment: comment, p_paper: paper })
    if (error) window.alert(`うまくいきませんでした：${error.message}`)
    await loadRows()
  }

  const test = tests?.find((t) => t.id === testId)
  // クラス全体のミスの原因
  const causeSum = CAUSES.map((c) => ({ ...c, n: (rows ?? []).reduce((a, r) => a + (r.causes?.[c.id] ?? 0), 0) }))
  const causeMax = Math.max(1, ...causeSum.map((c) => c.n))
  const wishes = (rows ?? []).filter((r) => r.practice_text).map((r) => ({ who: displayName(r.email), text: r.practice_text! }))

  return (
    <section>
      <div className="section-head">
        <h3>成績アップ（定期テストのふり返り）</h3>
        <button className="ghost small" onClick={() => setOpen(!open)}>
          {open ? '閉じる' : '開く'}
        </button>
      </div>
      {open && (
        <>
          <form
            className="admin-form"
            onSubmit={(e) => {
              e.preventDefault()
              void addTest()
            }}
          >
            <input placeholder="テスト名（例：3学期 学年末テスト）" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required />
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="テストの日" />
            <button className="primary small" disabled={busy || !name.trim()}>
              テストを登録
            </button>
          </form>
          <p className="fine">テストの約3週間前に登録して、紙のシートを配ります。生徒は「わたし →成績アップ」で点数とミスの原因の数を入れます。紙だけ出した生徒は、下の表の ①〜④ を押すと「紙で提出」にできます。</p>

          {tests && tests.length > 0 && (
            <div className="row">
              <select value={testId ?? ''} onChange={(e) => setTestId(Number(e.target.value))} aria-label="テスト">
                {tests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.test_date ? `（${t.test_date}）` : ''}・記入 {t.sheets}人
                  </option>
                ))}
              </select>
              {test && test.sheets === 0 && (
                <button className="ghost small" onClick={() => void removeTest(test)}>
                  このテストを消す
                </button>
              )}
            </div>
          )}
          {tests && tests.length === 0 && <p className="fine">まだテストがありません。</p>}

          {rows && (
            <>
              <div className="score-table-wrap">
                <table className="score-table">
                  <thead>
                    <tr>
                      <th>生徒</th>
                      {STEP_LABEL.map((l) => (
                        <th key={l}>{l}</th>
                      ))}
                      <th>目標</th>
                      <th>結果</th>
                      <th>差</th>
                      <th>コメント</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <ScoreRow key={r.email} r={r} onSave={saveComment} />
                    ))}
                  </tbody>
                </table>
              </div>

              <h3>クラス全体のミスの原因</h3>
              <ul className="score-bars">
                {causeSum.map((c) => (
                  <li key={c.id}>
                    <span>{c.label}</span>
                    <i style={{ width: `${(c.n / causeMax) * 100}%` }} />
                    <b>{c.n}</b>
                  </li>
                ))}
              </ul>
              <p className="fine">多い原因を次の授業の作戦にします（例：計算ミスが多い → 見直しの練習、暗記不足 → バトルで用語）。</p>

              {wishes.length > 0 && (
                <>
                  <h3>塾で練習したいこと</h3>
                  <ul className="admin-list">
                    {wishes.map((w, i) => (
                      <li key={i}>
                        <b>{w.who}</b>
                        <p className="report-msg">{w.text}</p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}

function ScoreRow({ r, onSave }: { r: Row; onSave: (r: Row, comment: string, paper: Record<string, boolean>) => Promise<void> }) {
  const [comment, setComment] = useState(r.teacher_comment ?? '')
  const st = stepsDone(r)
  const paper = r.paper ?? {}
  const tt = total(r.target), ta = total(r.actual)
  const diff = tt != null && ta != null ? ta - tt : null
  return (
    <tr>
      <td>{displayName(r.email)}</td>
      {([1, 2, 3, 4] as const).map((k) => {
        const p = !!paper[k]
        return (
          <td key={k}>
            {st[k] ? (
              <span className="badge ok">入力</span>
            ) : (
              <button
                className={`ghost small ${p ? 'on' : ''}`}
                title="紙で提出したらチェック"
                onClick={() => void onSave(r, comment, { ...paper, [k]: !p })}
              >
                {p ? '紙 ✓' : '–'}
              </button>
            )}
          </td>
        )
      })}
      <td>{tt ?? '–'}</td>
      <td>{ta ?? '–'}</td>
      <td className={diff == null ? '' : diff >= 0 ? 'up' : 'down'}>{diff == null ? '–' : `${diff >= 0 ? '+' : ''}${diff}`}</td>
      <td>
        <div className="score-comment-edit">
          <input value={comment} maxLength={600} onChange={(e) => setComment(e.target.value)} placeholder="ひとこと" />
          {comment !== (r.teacher_comment ?? '') && (
            <button className="primary small" onClick={() => void onSave(r, comment, paper)}>
              保存
            </button>
          )}
        </div>
      </td>
    </tr>
  )
}
