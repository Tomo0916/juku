/** 講師：今日の単元を配る（生徒のホームの「次にやること」に出る。日本時間でその日だけ） */
import { useEffect, useMemo, useState } from 'react'
import { SUBJECT_NAME } from '../activity'
import { UNITS } from '../subjects/units'
import { fetchTodayUnit, setTodayUnit, type TodayUnit } from '../study'

export function TodayUnitPanel() {
  const [now, setNow] = useState<TodayUnit | null>(null)
  const [sj, setSj] = useState<string>('math')
  const [unit, setUnit] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    void fetchTodayUnit().then(setNow)
  }, [])
  const list = useMemo(() => UNITS.filter((u) => u.subject === sj), [sj])
  const pick = list.find((u) => u.id === unit)
  const run = async (u: { subject: string; unit: string; label: string } | null) => {
    setBusy(true)
    setMsg('')
    try {
      setNow(await setTodayUnit(u))
      setMsg(u ? '配りました。生徒のホームのいちばん上に出ます（バトル中はバトルが先）。' : 'やめました。')
    } catch (e) {
      setMsg(`できませんでした：${(e as Error).message}`)
    }
    setBusy(false)
  }
  return (
    <section className="today-panel">
      <h3>今日の単元を配る</h3>
      {now ? (
        <div className="today-now">
          <span>配っている</span>
          <b>
            {SUBJECT_NAME[now.subject]}　{now.label}
          </b>
          <button className="ghost small" disabled={busy} onClick={() => void run(null)}>
            やめる
          </button>
        </div>
      ) : (
        <p className="fine">いまは配っていません。</p>
      )}
      <div className="today-pick">
        <select aria-label="教科" value={sj} onChange={(e) => (setSj(e.target.value), setUnit(''))}>
          {(['math', 'science', 'social', 'japanese'] as const).map((k) => (
            <option key={k} value={k}>
              {SUBJECT_NAME[k]}
            </option>
          ))}
        </select>
        <select aria-label="単元" value={unit} onChange={(e) => setUnit(e.target.value)}>
          <option value="">単元を選ぶ…</option>
          {list.map((u) => (
            <option key={u.id} value={u.id}>
              {u.grade} {u.label}
            </option>
          ))}
        </select>
        <button className="primary" disabled={busy || !pick} onClick={() => pick && void run({ subject: sj, unit: pick.id, label: `${pick.grade} ${pick.label}` })}>
          配る
        </button>
      </div>
      {msg && <p className="fine">{msg}</p>}
    </section>
  )
}
