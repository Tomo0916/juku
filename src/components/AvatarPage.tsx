import { useEffect, useMemo, useRef, useState } from 'react'
import { AV, AV_EMPTY_CELLS, AV_TEMPLATES, PALETTE, SPECIAL, SPECIAL_NEED, TEMPLATE_LABEL, avCells, avCss, avEncode, avFill, specialsIn } from '../avatar/av'
import { Avatar } from '../avatar/Avatar'
import { awardName, DEFAULT_AVATAR, TITLES, loadProfile, saveProfile, trophyCount, useProfile } from '../avatar/profile'
import { ArrowLeft, BookOpen, Brush, ChevronRight, Lock, Shield, Sword, Trophy, Wand } from '../icons'
import { GEAR, TIERS, type CheckSubject, type CheckUnit, checkUnits, levelOf, tierOf } from '../checks'
import { SUBJECT_NAME } from '../activity'
import type { Word } from '../types'
import { CheckTest } from './CheckTest'
import { BossBook } from './BossBook'

type Tool = 'pen' | 'fill' | 'erase'
const DRAFT = 'avatar-draft-v1'

/** マイページ：アバターを描く・称号を選ぶ・これまでの表彰 */
export function AvatarPage({ words, onBack }: { words: Word[] | null; onBack: () => void }) {
  const prof = useProfile()
  const total = trophyCount(prof)
  const [cells, setCells] = useState<string[]>(() => avCells(localStorage.getItem(DRAFT)) ?? avCells(prof.avatar ?? DEFAULT_AVATAR)!)
  const [title, setTitle] = useState(prof.title ?? 'rookie')
  const [tool, setTool] = useState<Tool>('pen')
  const [color, setColor] = useState('1b1b25')
  const [undo, setUndo] = useState<string[][]>([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const drawing = useRef(false)
  const units = useMemo(() => (words ? checkUnits(words) : []), [words])
  const [checking, setChecking] = useState<CheckUnit | null>(null)
  const passes = prof.passes ?? {}

  useEffect(() => {
    void loadProfile()
  }, [])
  // 描きかけは端末に残す
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT, avEncode(cells))
    } catch {
      /* ignore */
    }
  }, [cells])

  const paint = (i: number, start: boolean) => {
    if (start) setUndo((u) => [...u.slice(-30), cells])
    if (tool === 'fill') {
      if (start) setCells((cs) => avFill(cs, i % AV, Math.floor(i / AV), color))
      return
    }
    const c = tool === 'erase' ? '' : color
    setCells((cs) => (cs[i] === c ? cs : cs.map((x, k) => (k === i ? c : x))))
  }
  const cellAt = (e: React.PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
    const i = el?.dataset.i
    return i == null ? null : Number(i)
  }

  const locked = specialsIn(cells).filter((c) => total < (SPECIAL_NEED[c] ?? 99))
  const save = async () => {
    if (locked.length) return setMsg('まだ使えない特別な色が入っています')
    setBusy(true)
    try {
      await saveProfile(avEncode(cells), title)
      localStorage.removeItem(DRAFT)
      setMsg('保存しました！')
    } catch (e) {
      setMsg(`保存できませんでした：${(e as Error).message}`)
    }
    setBusy(false)
  }

  if (checking) return <CheckTest unit={checking} onExit={() => setChecking(null)} />
  const subjects = (['english', 'math', 'social', 'science', 'japanese'] as CheckSubject[]).filter((sj) => units.some((u) => u.subject === sj))
  return (
    <div className="avatar-page">
      <div className="list-top">
        <button className="ghost" onClick={onBack}>
          <ArrowLeft size={18} /> 戻る
        </button>
        <h2>マイページ</h2>
      </div>

      <section className="me-card">
        <Avatar value={avEncode(cells)} size={96} />
        <div>
          <label className="fine">称号</label>
          <select value={title} onChange={(e) => setTitle(e.target.value)}>
            {TITLES.filter((t) => t.ok(prof.awards, total)).map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
          <p className="trophy-count">
            <Trophy size={18} /> トロフィー {total}個
          </p>
          <p className="lv">Lv.{levelOf(passes)}</p>
        </div>
      </section>

      <section>
        <h3>装備</h3>
        <div className="gear-grid">
          {subjects.map((sj) => {
            const us = units.filter((u) => u.subject === sj)
            const n = us.filter((u) => passes[u.id] != null).length
            const t = tierOf(n, us.length)
            const Icon = { book: BookOpen, sword: Sword, shield: Shield, wand: Wand, brush: Brush }[GEAR[sj].icon] ?? Sword
            return (
              <div key={sj} className={`gear t${t}`} style={{ ['--gear' as string]: TIERS[t].color }}>
                <Icon size={30} />
                <b>{t ? `${TIERS[t].name}${GEAR[sj].name}` : '？？？'}</b>
                <small>
                  {SUBJECT_NAME[sj]} 合格 {n}/{us.length}
                </small>
              </div>
            )
          })}
        </div>
        <p className="fine">確認テストに合格すると Lv が上がり、教科の装備が 木→鉄→銀→金→伝説 と強くなります（見た目だけで、バトルの点数には関係しません）。</p>
      </section>

      <section>
        <h3>確認テスト（10問・8問以上で合格）</h3>
        {subjects.map((sj) => (
          <details key={sj} className="check-group">
            <summary>
              {SUBJECT_NAME[sj]}（合格 {units.filter((u) => u.subject === sj && passes[u.id] != null).length}/{units.filter((u) => u.subject === sj).length}）
            </summary>
            {units
              .filter((u) => u.subject === sj)
              .map((u) => (
                <button key={u.id} className={`check-item ${passes[u.id] != null ? 'passed' : ''}`} onClick={() => setChecking(u)}>
                  <span>{u.label}</span>
                  <small>{passes[u.id] != null ? `合格 ${passes[u.id]}点` : '未合格'}</small>
                  <ChevronRight size={16} />
                </button>
              ))}
          </details>
        ))}
      </section>

      <section>
        <h3>アバターを描く</h3>
        <div className="seg wrap">
          {Object.keys(AV_TEMPLATES).map((k) => (
            <button key={k} onClick={() => (setUndo((u) => [...u, cells]), setCells(avCells(AV_TEMPLATES[k])!))}>
              {TEMPLATE_LABEL[k] ?? k}
            </button>
          ))}
          <button onClick={() => (setUndo((u) => [...u, cells]), setCells(AV_EMPTY_CELLS.slice()))}>白紙</button>
        </div>
        <div
          className="av-grid"
          onPointerDown={(e) => {
            const i = cellAt(e)
            if (i == null) return
            drawing.current = true
            ;(e.target as HTMLElement).releasePointerCapture?.(e.pointerId)
            paint(i, true)
          }}
          onPointerMove={(e) => {
            if (!drawing.current || tool === 'fill') return
            const i = cellAt(e)
            if (i != null) paint(i, false)
          }}
          onPointerUp={() => (drawing.current = false)}
          onPointerLeave={() => (drawing.current = false)}
        >
          {cells.map((c, i) => (
            <span key={i} data-i={i} style={{ background: c ? avCss(c) : undefined }} />
          ))}
        </div>
        <div className="seg">
          {(
            [
              ['pen', 'ペン'],
              ['fill', 'ぬりつぶし'],
              ['erase', '消しゴム'],
            ] as [Tool, string][]
          ).map(([t, l]) => (
            <button key={t} className={tool === t ? 'on' : ''} onClick={() => setTool(t)}>
              {l}
            </button>
          ))}
          <button disabled={!undo.length} onClick={() => (setCells(undo[undo.length - 1]), setUndo((u) => u.slice(0, -1)))}>
            元に戻す
          </button>
        </div>
        <div className="av-palette">
          {PALETTE.slice(1).map((p) => (
            <button key={p} className={color === p.slice(1) ? 'on' : ''} style={{ background: p }} onClick={() => (setColor(p.slice(1)), tool === 'erase' && setTool('pen'))} aria-label={p} />
          ))}
          <label className="av-any" title="好きな色">
            <input type="color" value={color.length === 6 ? `#${color}` : '#000000'} onChange={(e) => (setColor(e.target.value.slice(1)), setTool('pen'))} />
          </label>
        </div>
        <p className="fine">特別な色（トロフィーで使えるようになります）</p>
        <div className="av-palette">
          {Object.keys(SPECIAL).map((c) => {
            const open = total >= SPECIAL_NEED[c]
            return (
              <button
                key={c}
                className={`special ${color === c ? 'on' : ''}`}
                disabled={!open}
                style={{ background: avCss(c) }}
                title={`${SPECIAL[c][0]}${open ? '' : `（トロフィー${SPECIAL_NEED[c]}個で使える）`}`}
                onClick={() => (setColor(c), tool === 'erase' && setTool('pen'))}
              >
                {!open && <Lock size={14} />}
              </button>
            )
          })}
        </div>
        <button className="primary big-btn" disabled={busy} onClick={() => void save()}>
          保存する
        </button>
        {msg && <p className="fine save-msg">{msg}</p>}
      </section>

      <BossBook />

      <section>
        <h3>これまでの表彰</h3>
        {total === 0 ? (
          <p className="fine">バトルで表彰されると、ここにトロフィーがたまります。</p>
        ) : (
          <ul className="award-tally">
            {Object.entries(prof.awards).map(([k, n]) => (
              <li key={k}>
                <b>{awardName(k)}</b> × {n}
              </li>
            ))}
          </ul>
        )}
        <details>
          <summary className="fine">称号のもらい方</summary>
          <ul className="fine">
            {TITLES.map((t) => (
              <li key={t.id}>
                {t.label}：{t.how}
                {t.ok(prof.awards, total) ? ' ✓' : ''}
              </li>
            ))}
          </ul>
        </details>
      </section>
    </div>
  )
}
