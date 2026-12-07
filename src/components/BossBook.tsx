/** ボス図鑑：ボス戦で出会ったボス（たおした回数つき）。まだのボスは影だけ */
import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { BOSS_NAME, BossArt, CPU_SKINS, TEACHER_SKINS } from '../boss/art'

type Book = Record<string, { n: number; win: number }>

export function BossBook() {
  const [book, setBook] = useState<Book | null>(null)
  const [tab, setTab] = useState<'cpu' | 'teacher'>('cpu')
  useEffect(() => {
    if (!supabase) return
    void supabase.rpc('boss_book_mine').then(({ data, error }) => setBook(error ? {} : ((data ?? {}) as Book)))
  }, [])
  const list = tab === 'cpu' ? CPU_SKINS : TEACHER_SKINS
  const all = [...CPU_SKINS, ...TEACHER_SKINS]
  const met = book ? all.filter((k) => book[k]).length : 0
  return (
    <section className="boss-book">
      <h3>
        ボス図鑑 <small className="fine">{book ? `${met} / ${all.length}体` : '読み込み中…'}</small>
      </h3>
      <div className="seg">
        <button className={tab === 'cpu' ? 'on' : ''} onClick={() => setTab('cpu')}>
          ボス
        </button>
        <button className={tab === 'teacher' ? 'on' : ''} onClick={() => setTab('teacher')}>
          先生のボス
        </button>
      </div>
      <ul className="boss-grid">
        {list.map((k) => {
          const e = book?.[k]
          return (
            <li key={k} className={e ? (e.win ? 'won' : 'met') : 'unknown'}>
              <BossArt skin={k} size={64} />
              <b>{e ? BOSS_NAME[k] : '？？？'}</b>
              <small>{e ? (e.win ? `たおした ${e.win}回` : `戦った ${e.n}回`) : 'まだ出会っていない'}</small>
            </li>
          )
        })}
      </ul>
      <p className="fine">ボス戦に参加すると、そのボスが図鑑にのります。</p>
    </section>
  )
}
