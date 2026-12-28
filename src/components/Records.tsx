import { Fragment, useEffect, useMemo, useState } from 'react'
import {
  type Assignment,
  type AssignmentSpec,
  type HistoryItem,
  SUBJECT_NAME,
  type SubjectKey,
  type Summary,
  adminAssignmentClose,
  adminAssignmentCreate,
  adminAssignmentList,
  adminDetail,
  adminHistory,
  adminSummary,
} from '../activity'
import { KIND_INFO, playerName, teamName } from '../battle'
import { CALC_INFO, CALC_KINDS } from '../math/calc'
import { CHOICE_INFO, CHOICE_KINDS } from '../math/more'
import { MODE_LABEL } from '../quiz'
import { GEO_INFO, REGIONS } from '../social/geo'
import { awardName } from '../avatar/profile'
import { UNITS } from '../subjects/units'
import type { Mode, Word } from '../types'
import { ArrowLeft } from '../icons'

type Tab = 'records' | 'homework' | 'history'

/** 記録の種類の名前 */
export function kindName(kind: string) {
  return (
    (KIND_INFO as Record<string, { label: string }>)[kind]?.label ??
    (MODE_LABEL as Record<string, string>)[kind] ??
    (CALC_INFO as Record<string, { label: string }>)[kind]?.label ??
    (CHOICE_INFO as Record<string, { label: string }>)[kind]?.label ??
    (kind === 'geo' ? '日本地理' : kind === 'shiritori' ? '国名しりとり' : kind === 'battle' ? 'バトル' : undefined) ??
    UNITS.find((u) => u.id === kind)?.label ??
    (kind.startsWith('check:') ? `確認テスト（${UNITS.find((u) => u.id === kind.slice(6))?.label ?? kind.slice(6)}）` : kind)
  )
}

/** 講師：学習の記録・宿題・バトルの記録 */
export function Records({ words, onBack }: { words: Word[]; onBack: () => void }) {
  const [tab, setTab] = useState<Tab>('records')
  return (
    <div className="records admin">
      <div className="list-top">
        <button className="ghost" onClick={onBack}>
          <ArrowLeft size={18} /> 講師用ページ
        </button>
        <h2>生徒の様子</h2>
      </div>
      <div className="seg">
        {(
          [
            ['records', '学習の記録'],
            ['homework', '宿題'],
            ['history', 'バトルの記録'],
          ] as [Tab, string][]
        ).map(([t, l]) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'records' && <RecordsTab />}
      {tab === 'homework' && <HomeworkTab words={words} />}
      {tab === 'history' && <HistoryTab />}
    </div>
  )
}

const pct = (c: number, t: number) => (t ? `${Math.round((c / t) * 100)}%` : '－')
const when = (s: string) => new Date(s).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

function RecordsTab() {
  const [days, setDays] = useState(7)
  const [rows, setRows] = useState<Summary[] | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof adminDetail>> | null>(null)
  useEffect(() => {
    setRows(null)
    adminSummary(days)
      .then(setRows)
      .catch((e: Error) => setErr(e.message))
  }, [days])
  useEffect(() => {
    setDetail(null)
    if (open) void adminDetail(open).then(setDetail)
  }, [open])
  return (
    <section>
      <div className="seg">
        {[1, 7, 30].map((d) => (
          <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>
            {d === 1 ? '今日' : `${d}日間`}
          </button>
        ))}
      </div>
      {err && <p className="error">{err}（supabase/battle.sql をもう一度実行してください）</p>}
      {!rows && !err && <p className="fine">読み込み中…</p>}
      {rows && rows.length === 0 && <p className="fine">この期間の記録はまだありません。</p>}
      {rows && rows.length > 0 && (
        <table className="rec-table">
          <thead>
            <tr>
              <th>名前</th>
              <th>問題数</th>
              <th>正解率</th>
              <th>日数</th>
              <th>教科</th>
              <th>最後</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.email}>
                <tr className="clickable" onClick={() => setOpen(open === r.email ? null : r.email)}>
                  <td>{playerName(r.email)}</td>
                  <td>{r.total}</td>
                  <td>{pct(r.correct, r.total)}</td>
                  <td>{r.days}</td>
                  <td className="fine">
                    {Object.entries(r.by_subject ?? {})
                      .map(([s, n]) => `${SUBJECT_NAME[s] ?? s}${n}`)
                      .join(' ')}
                  </td>
                  <td className="fine">{when(r.last_at)}</td>
                </tr>
                {open === r.email && (
                  <tr>
                    <td colSpan={6}>
                      {!detail ? (
                        '読み込み中…'
                      ) : (
                        <ul className="rec-detail">
                          {detail.map((d) => (
                            <li key={d.subject + d.kind} className={d.total >= 10 && d.correct / d.total < 0.6 ? 'weak' : ''}>
                              <span>
                                {SUBJECT_NAME[d.subject] ?? d.subject}・{kindName(d.kind)}
                              </span>
                              <b>{pct(d.correct, d.total)}</b>
                              <small>{d.total}問</small>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="fine">最近30日。正解率が60%未満（10問以上）のものは赤で表示します。</p>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      )}
      <p className="fine">練習が1回終わるごとに記録されます（英単語のクイズ・計算トレーニング・社会・理科・国語・確認テスト）。名前をタップすると、種類ごとの正解率が見られます。</p>
    </section>
  )
}

function HomeworkTab({ words }: { words: Word[] }) {
  const [list, setList] = useState<(Assignment & { done: string[] })[] | null>(null)
  const [err, setErr] = useState('')
  const [subject, setSubject] = useState<SubjectKey>('english')
  const [round, setRound] = useState(1)
  const [mode, setMode] = useState<Mode>('en2ja')
  const [calc, setCalc] = useState<string>('kuku')
  const [regions, setRegions] = useState<string[]>(['chushikoku'])
  const [unit, setUnit] = useState<string>(UNITS[0]?.id ?? '')
  const [socialMode, setSocialMode] = useState<'geo' | 'unit'>('geo')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)
  const reload = () =>
    adminAssignmentList()
      .then(setList)
      .catch((e: Error) => setErr(e.message))
  useEffect(() => void reload(), [])
  const rounds = useMemo(() => [...new Set(words.map((w) => w.round))].sort((a, c) => a - c), [words])
  const units = UNITS.filter((u) => u.subject === subject)

  const spec: AssignmentSpec =
    subject === 'english' ? { mode, round } : subject === 'math' ? (calc.startsWith('unit:') ? { unit: calc.slice(5) } : { calc }) : subject === 'social' && socialMode === 'geo' ? { regions, kinds: Object.keys(GEO_INFO) } : { unit }
  const title =
    subject === 'english'
      ? `英語 ROUND ${round}「${MODE_LABEL[mode]}」`
      : subject === 'math'
        ? calc.startsWith('unit:')
          ? `数学「${UNITS.find((u) => u.id === calc.slice(5))?.label ?? ''}」10問`
          : (CHOICE_KINDS as string[]).includes(calc)
          ? `数学「${CHOICE_INFO[calc as keyof typeof CHOICE_INFO].label}」10問`
          : `数学「${CALC_INFO[calc as keyof typeof CALC_INFO]?.label}」20問`
        : subject === 'social' && socialMode === 'geo'
          ? `社会 日本地理（${regions.map((r) => REGIONS.find((x) => x.key === r)?.label.replace('地方', '')).join('・')}）`
          : `${SUBJECT_NAME[subject]}「${UNITS.find((u) => u.id === unit)?.label ?? ''}」`

  const create = async () => {
    setBusy(true)
    try {
      await adminAssignmentCreate({ title, subject, spec, due: due || null })
      await reload()
    } catch (e) {
      window.alert((e as Error).message)
    }
    setBusy(false)
  }
  return (
    <section>
      <h3>宿題を出す</h3>
      <div className="seg wrap">
        {(['english', 'math', 'social', 'science', 'japanese'] as SubjectKey[]).map((s) => (
          <button key={s} className={subject === s ? 'on' : ''} onClick={() => setSubject(s)}>
            {SUBJECT_NAME[s]}
          </button>
        ))}
      </div>
      {subject === 'english' && (
        <>
          <select value={round} onChange={(e) => setRound(Number(e.target.value))}>
            {rounds.map((r) => (
              <option key={r} value={r}>
                {r === 13 ? '付録' : `ROUND ${r}`}
              </option>
            ))}
          </select>
          <div className="seg wrap">
            {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
              <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>
                {MODE_LABEL[m]}
              </button>
            ))}
          </div>
        </>
      )}
      {subject === 'math' && (
        <div className="seg wrap">
          {[...CALC_KINDS.map((k) => [k, CALC_INFO[k].label]), ...CHOICE_KINDS.map((k) => [k, CHOICE_INFO[k].label]), ...units.map((u) => [`unit:${u.id}`, `${u.grade} ${u.label}`])].map(([k, l]) => (
            <button key={k} className={calc === k ? 'on' : ''} onClick={() => setCalc(k)}>
              {l}
            </button>
          ))}
        </div>
      )}
      {subject === 'social' && (
        <div className="seg">
          <button className={socialMode === 'geo' ? 'on' : ''} onClick={() => setSocialMode('geo')}>
            日本地理（地図）
          </button>
          <button className={socialMode === 'unit' ? 'on' : ''} onClick={() => (setSocialMode('unit'), setUnit(UNITS.find((u) => u.subject === 'social')?.id ?? ''))}>
            地理・歴史（一問一答）
          </button>
        </div>
      )}
      {subject === 'social' && socialMode === 'geo' && (
        <div className="seg wrap">
          {REGIONS.map((r) => (
            <button key={r.key} className={regions.includes(r.key) ? 'on' : ''} onClick={() => setRegions(regions.includes(r.key) ? regions.filter((x) => x !== r.key) : [...regions, r.key])}>
              {r.label}
            </button>
          ))}
        </div>
      )}
      {(subject === 'science' || subject === 'japanese' || (subject === 'social' && socialMode === 'unit')) && (
        <select value={unit} onChange={(e) => setUnit(e.target.value)}>
          {units.map((u) => (
            <option key={u.id} value={u.id}>
              {u.field}：{u.label}
            </option>
          ))}
        </select>
      )}
      <label className="due-row">
        しめきり（なくてもよい）
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </label>
      <p className="fine">生徒のホームに「宿題：{title}」と出ます。</p>
      <button className="primary big-btn" disabled={busy || (subject === 'social' && socialMode === 'geo' && !regions.length) || ((subject === 'science' || subject === 'japanese' || socialMode === 'unit') && subject !== 'english' && subject !== 'math' && !units.some((u) => u.id === unit))} onClick={() => void create()}>
        この宿題を出す
      </button>

      <h3>出した宿題</h3>
      {err && <p className="error">{err}</p>}
      {list?.length === 0 && <p className="fine">まだありません。</p>}
      <ul className="hw-admin">
        {list?.map((a) => (
          <li key={a.id} className={a.active ? '' : 'closed'}>
            <div>
              <b>{a.title}</b>
              <small>
                {a.due ? `しめきり ${a.due}` : 'しめきりなし'}・やった人 {a.done.length}人{a.active ? '' : '（終了）'}
              </small>
              {a.done.length > 0 && <small className="fine">{a.done.map((e) => playerName(e)).join('、')}</small>}
            </div>
            {a.active && (
              <button className="ghost" onClick={() => void adminAssignmentClose(a.id).then(reload)}>
                終わりにする
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

function HistoryTab() {
  const [list, setList] = useState<HistoryItem[] | null>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    adminHistory()
      .then(setList)
      .catch((e: Error) => setErr(e.message))
  }, [])
  return (
    <section>
      {err && <p className="error">{err}</p>}
      {list?.length === 0 && <p className="fine">まだバトルの記録はありません。</p>}
      <ul className="hist-list">
        {list?.map((h) => (
          <li key={h.id}>
            <div className="hist-head">
              <b>
                {SUBJECT_NAME[h.subject] ?? h.subject}バトル{h.title ? `：${h.title}` : ''}
              </b>
              <small>
                {when(h.created_at)}・{h.players}人・{h.sec / 60}分・{h.mode === 'team' ? 'チーム戦' : '個人戦'}
              </small>
            </div>
            {h.top && (
              <p className="fine">
                上位：
                {h.top.map((t, i) => `${i + 1}. ${playerName(t.email)}${h.mode === 'team' ? `（${teamName(t.team)}）` : ''} ${t.score}点`).join('　')}
              </p>
            )}
            {h.awards && (
              <p className="fine">
                表彰：{h.awards.map((a) => `${awardName(a.key)} ${playerName(a.email)}`).join('、')}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
