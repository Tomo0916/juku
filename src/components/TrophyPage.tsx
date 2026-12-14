/** トロフィー：レベルと XP・これまでの表彰・称号・ボス図鑑 */
import { useEffect } from 'react'
import { awardName, loadProfile, TITLES, trophyCount, useProfile } from '../avatar/profile'
import { Trophy } from '../icons'
import { useXp, XP_RULES } from '../xp'
import { BossBook } from './BossBook'

export function TrophyPage() {
  const prof = useProfile()
  const xp = useXp()
  const total = trophyCount(prof)
  useEffect(() => {
    void loadProfile()
  }, [])
  const p = xp?.parts
  return (
    <div className="trophy-page">
      <h1 className="page-title">トロフィー</h1>

      <section className="xp-card">
        <div className="xp-head">
          <span className="lv-badge big">Lv.{xp?.lv ?? 1}</span>
          <div>
            <b>{xp?.xp ?? 0} XP</b>
            <small>次のレベルまで あと {Math.max(0, (xp?.need ?? 100) - (xp?.cur ?? 0))} XP</small>
          </div>
        </div>
        <span className="xp-bar" role="progressbar" aria-label="次のレベルまで" aria-valuemin={0} aria-valuemax={xp?.need ?? 100} aria-valuenow={xp?.cur ?? 0}>
          <span style={{ width: `${Math.min(100, ((xp?.cur ?? 0) / (xp?.need ?? 100)) * 100)}%` }} />
        </span>
        <details>
          <summary>XP のもらい方</summary>
          <ul className="xp-rules">
            {XP_RULES.map(([k, v], i) => (
              <li key={k}>
                <span>{k}</span>
                <b>{v}</b>
                {p && <small>（これまで {[p.correct, p.battles, p.awards, p.passes, p.days][i]}回）</small>}
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section className="trophy-sum">
        <Trophy size={28} />
        <b>{total}</b>
        <span>個のトロフィー</span>
      </section>

      <section>
        <h3>これまでの表彰</h3>
        {total === 0 ? (
          <p className="fine">バトルで表彰されると、ここにトロフィーがたまります。</p>
        ) : (
          <ul className="award-tally">
            {Object.entries(prof.awards)
              .sort((a, b) => b[1] - a[1])
              .map(([k, n]) => (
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

      <BossBook />
    </div>
  )
}
