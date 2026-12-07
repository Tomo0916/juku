import { useEffect, useState } from 'react'
import { AWARD_GROUP_LABEL, type AwardGroup, type Battle, awards, fetchCurrent, isHiddenNow, livePhase, places, ranking } from '../battle'
import { SUBJECT_LABEL } from '../battle'
import { Avatar } from '../avatar/Avatar'
import { Rocket, ChevronRight, Clock, Crown, Flag, Flame, Medal, Shield, Sparkles, Star, Swords, Target, Trophy, Users, Zap } from '../icons'

/** 順位の一覧（チーム戦は平均点、個人戦は点数）。big はプロジェクター用 */
export function RankList({ b, big = false, limit }: { b: Battle; big?: boolean; limit?: number }) {
  const hidden = isHiddenNow(b)
  const ranks = ranking(b)
  const pl = places(ranks)
  const top = Math.max(1, ...ranks.map((r) => r.score))
  const shown = limit ? ranks.slice(0, limit) : ranks
  if (!ranks.length) return <p className="fine">まだ参加者がいません</p>
  return (
    <ol className={`rank-list ${big ? 'big' : ''} ${hidden ? 'hidden' : ''}`}>
      {shown.map((r, i) => (
        <li key={r.key} className={`${r.me ? 'me' : ''} ${r.teacher ? 'teacher-row' : r.team != null ? `t${r.team}` : ''}`}>
          <span className="place">{hidden ? '?' : pl[i]}</span>
          <span className="name">
            {b.mode === 'solo' && <Avatar value={r.avatar} size={big ? 36 : 24} />}
            {r.name}
          </span>
          <span className="rbar">
            <i style={{ width: hidden ? '0%' : `${(r.score / top) * 100}%` }} />
          </span>
          <span className="pts">{hidden ? '???' : `${r.score}点`}</span>
          <span className="sub">{r.sub}</span>
        </li>
      ))}
    </ol>
  )
}

/** ホームの「単語バトル開催中」の案内（開いている間、10秒ごとに確かめる） */
export function BattleBanner({ onOpen }: { onOpen: (id: string) => void }) {
  const [b, setB] = useState<Battle | null>(null)
  useEffect(() => {
    let alive = true
    const check = () =>
      document.visibilityState === 'visible' &&
      navigator.onLine &&
      void fetchCurrent()
        .then((v) => alive && setB(v))
        .catch(() => {})
    check()
    const t = setInterval(check, 10000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])
  if (!b) return null
  const phase = livePhase(b)
  if (phase === 'closed') return null
  const joined = b.players.some((p) => p.me)
  const text =
    phase === 'ready' ? (joined ? '参加中：スタートを待っています' : '参加者を募集中！') : phase === 'done' ? '結果発表' : joined ? 'バトル中：もどる' : 'バトル中！ いまからでも参加できます'
  return (
    <button className={`battle-banner ${phase}`} onClick={() => onOpen(b.id)}>
      <Swords size={28} />
      <span>
        <b>{SUBJECT_LABEL[b.subject ?? 'english'].replace('英語', '英単語')}バトル{b.title ? `：${b.title}` : ''}</b>
        <small>{text}</small>
      </span>
      <ChevronRight />
    </button>
  )
}

const AWARD_ICON: Record<string, typeof Crown> = {
  mvp: Crown,
  correct: Trophy,
  streak: Flame,
  accuracy: Target,
  challenge: Zap,
  comeback: Rocket,
  firsthalf: Clock,
  spurt: Rocket,
  first: Flag,
  bigshot: Star,
  lucky: Sparkles,
  shield: Shield,
}
const GROUP_ICON: Record<AwardGroup, typeof Crown> = { main: Medal, special: Sparkles, genre: Star, team: Users }

/** 表彰（毎回の結果で。1位以外の人にも光が当たるよう、いろいろな部門で） */
export function Awards({ b, big = false }: { b: Battle; big?: boolean }) {
  const list = awards(b)
  if (!list.length) return null
  const groups = (['main', 'special', 'genre', 'team'] as AwardGroup[]).filter((g) => list.some((a) => a.group === g))
  return (
    <section className={`awards ${big ? 'big' : ''}`}>
      <h3>
        <Medal size={big ? 30 : 20} /> 表彰
      </h3>
      {groups.map((g) => {
        const GIcon = GROUP_ICON[g]
        return (
          <div key={g} className="award-group">
            <h4>
              <GIcon size={big ? 22 : 16} /> {AWARD_GROUP_LABEL[g]}
            </h4>
            <div className="award-grid">
              {list
                .filter((a) => a.group === g)
                .map((a) => {
                  const Icon = AWARD_ICON[a.key] ?? (g === 'team' ? Users : Star)
                  const i = list.indexOf(a)
                  return (
                    <div key={`${a.key}-${a.userId}`} className={`award ${a.key} ${a.me ? 'me' : ''} ${b.mode === 'team' ? `t${a.team}` : ''}`} style={{ animationDelay: `${i * (big ? 0.6 : 0.15)}s` }}>
                      <Icon size={big ? 34 : 22} />
                      <b className="award-title">{a.title}</b>
                      <Avatar value={a.avatar} size={big ? 72 : 44} />
                      <span className="award-name">
                        {a.name}
                        {a.me ? '（あなた）' : ''}
                      </span>
                      <span className="award-value">{a.value}</span>
                      <small>{a.desc}</small>
                    </div>
                  )
                })}
            </div>
          </div>
        )
      })}
    </section>
  )
}

