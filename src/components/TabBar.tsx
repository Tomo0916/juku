/** 下のメニュー：ホーム／練習／バトル（まんなか）／トロフィー／わたし */
import { BookOpen, Home, Swords, Trophy, User } from '../icons'

export type Tab = 'home' | 'practice' | 'battle' | 'trophy' | 'me'

export function TabBar({ tab, live, onTab }: { tab: Tab | null; live: boolean; onTab: (t: Tab) => void }) {
  const item = (t: Tab, label: string, Icon: typeof Home) => (
    <button className={`tab ${tab === t ? 'on' : ''}`} aria-current={tab === t ? 'page' : undefined} onClick={() => onTab(t)}>
      <Icon size={22} />
      {label}
    </button>
  )
  return (
    <nav className="tabbar" aria-label="メニュー">
      {item('home', 'ホーム', Home)}
      {item('practice', '練習', BookOpen)}
      <button className={`tab tab-battle ${live ? 'live' : ''}`} aria-label={live ? 'バトル（受付中）' : 'バトル'} onClick={() => onTab('battle')}>
        <Swords size={26} />
        {live ? '参加' : 'バトル'}
      </button>
      {item('trophy', 'トロフィー', Trophy)}
      {item('me', 'わたし', User)}
    </nav>
  )
}
