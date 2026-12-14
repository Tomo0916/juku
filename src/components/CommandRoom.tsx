/**
 * 先生：バトルの司令室（2026-12-14 作り直し）。授業はバトル中心なので、開く・今日の結果・合間の解説を1か所に
 */
import { useEffect, useState } from 'react'
import { adminHistory, type HistoryItem } from '../activity'
import { adminCreate, adminStats, type BattleStats, playerName, SUBJECT_LABEL } from '../battle'
import { autoSkin } from '../boss/art'
import { Megaphone, Play, RotateCcw, Swords } from '../icons'
import { Walkthrough } from './BattleHost'

type CreateOpts = Parameters<typeof adminCreate>[0]
const MODE = { raid: 'ボス戦', team: 'チーム戦', solo: '個人戦' } as const

export function CommandRoom({ last, busy, onQuick, onCustom }: { last: CreateOpts | null; busy: boolean; onQuick: (o: CreateOpts) => void; onCustom: () => void }) {
  const [today, setToday] = useState<HistoryItem[] | null>(null)
  const [walk, setWalk] = useState<BattleStats['miss'] | null>(null)
  useEffect(() => {
    void adminHistory()
      .then((l) => {
        const d = new Date().toDateString()
        setToday(l.filter((h) => new Date(h.created_at).toDateString() === d).reverse())
      })
      .catch(() => setToday([]))
  }, [])
  const quick = (mode: 'raid' | 'team' | 'solo') => {
    if (!last) return onCustom()
    onQuick({
      ...last,
      mode,
      teams: mode === 'team' ? Math.max(2, last.teams || 2) : last.teams,
      boss: mode === 'raid' ? 'cpu' : last.boss,
      skin: mode === 'raid' ? autoSkin('cpu', last.subject) : last.skin,
    })
  }
  const range = last ? `${SUBJECT_LABEL[last.subject]}・${last.title || '前回の範囲'}` : null
  const openWalk = async (id: string) => {
    const s = await adminStats(id)
    if (!s?.miss.length) return window.alert('まちがいの多い問題はありませんでした')
    setWalk(s.miss)
  }
  return (
    <section className="command">
      {walk && <Walkthrough miss={walk} onClose={() => setWalk(null)} />}
      <h1 className="page-title">バトルの司令室</h1>
      <div className="cmd-grid">
        <button className="cmd-btn again" disabled={busy || !last} onClick={() => last && onQuick(last)}>
          <small>いちばん使う</small>
          <b>
            <RotateCcw size={20} /> 前回と同じ
          </b>
          <span>{last ? `${MODE[last.mode]}・${range}・${Math.round(last.sec / 60)}分` : 'まだありません'}</span>
        </button>
        <button className="cmd-btn raid" disabled={busy} onClick={() => quick('raid')}>
          <small>みんなで協力</small>
          <b>ボス戦</b>
          <span>{range ?? '範囲を選んで開く'}</span>
        </button>
        <button className="cmd-btn" disabled={busy} onClick={() => quick('team')}>
          <small>チームで競う</small>
          <b>チーム戦</b>
        </button>
        <button className="cmd-btn" disabled={busy} onClick={() => quick('solo')}>
          <small>ひとりずつ</small>
          <b>個人戦</b>
        </button>
      </div>
      <button className="ghost cmd-custom" onClick={onCustom}>
        <Swords size={18} /> 範囲・時間・ルールを細かく決めて開く
      </button>

      <h3>今日のバトル</h3>
      {today == null ? (
        <p className="fine">読み込み中…</p>
      ) : today.length === 0 ? (
        <p className="fine">今日はまだバトルをしていません。</p>
      ) : (
        <ol className="cmd-today">
          {today.map((h, k) => {
            const mvp = h.awards?.find((a) => a.key === 'mvp')
            return (
              <li key={h.id}>
                <span className="cmd-no">{k + 1}</span>
                <span className="cmd-info">
                  <b>
                    {MODE[h.mode as keyof typeof MODE] ?? h.mode}・{SUBJECT_LABEL[h.subject as keyof typeof SUBJECT_LABEL] ?? h.subject}
                  </b>
                  <small>
                    {h.players}人{mvp ? `・MVP ${playerName(mvp.email)}` : ''}
                  </small>
                </span>
                <button className="ghost small" onClick={() => void openWalk(h.id)}>
                  <Megaphone size={16} /> つまずいた問題を解説
                </button>
              </li>
            )
          })}
        </ol>
      )}
      <p className="fine cmd-note">
        <Play size={14} /> 開くと参加の受付が始まり、生徒のホームの「次にやること」とメニューのバトルボタンが光ります。
      </p>
    </section>
  )
}
