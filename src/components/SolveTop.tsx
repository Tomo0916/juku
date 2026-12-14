/**
 * 解く画面の上の段（2026-12-14 作り直し）：やめる・題名・コンボ、その下に1問ずつの点（正解は緑・まちがいは赤・いまの問題はオレンジ）
 */
import { ArrowLeft } from '../icons'

export function SolveTop({ title, marks, total, cur, onExit }: { title: string; marks: boolean[]; total: number; cur: number; onExit: () => void }) {
  let combo = 0
  for (let k = marks.length - 1; k >= 0 && marks[k]; k--) combo++
  const ok = marks.filter(Boolean).length
  const ng = marks.length - ok
  return (
    <div className="solve-top">
      <div className="solve-row">
        <button className="ghost" onClick={onExit}>
          <ArrowLeft size={18} /> やめる
        </button>
        <b className="solve-title">{title}</b>
        {combo >= 2 ? <span className="combo">{combo}コンボ</span> : <span className="solve-count">{Math.min(cur + 1, total)}/{total}</span>}
      </div>
      <ol className="solve-dots" aria-label={`${total}問のうち${Math.min(cur + 1, total)}問目。正解${ok}・まちがい${ng}`}>
        {Array.from({ length: total }, (_, k) => (
          <li key={k} className={k < marks.length ? (marks[k] ? 'ok' : 'ng') : k === cur ? 'now' : ''} />
        ))}
      </ol>
    </div>
  )
}

/** 選択肢が短いとき（2×2の大きなボタンにする） */
export const shortChoices = (cs: string[]) =>
  cs.every((c) => c.replace(/\$|\\frac\{(.+?)\}\{(.+?)\}/g, '$1/$2').replace(/\\[a-z]+/g, '').length <= 8)
