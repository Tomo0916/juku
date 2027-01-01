/**
 * 国語「言い回しずかん」：難しい言い回しの読み・意味・例文・由来を、テーマごとに読む。
 * 「意味をかくす」で、自分で思い出してからタップで確かめられる。問題は UnitQuiz（subjects/iimawashi.ts の単元）。
 */
import { useMemo, useState } from 'react'
import { II_THEMES, type Ii } from '../subjects/iimawashi'

const COUNT = II_THEMES.reduce((n, t) => n + t.list.length, 0)

/** 国語のページに置く入口 */
export function IimawashiCorner({ onBook, onPlay }: { onBook: () => void; onPlay: (units: string[], title: string) => void }) {
  return (
    <section className="subject-section world-corner">
      <h3>難しい言い回し（{COUNT}個）</h3>
      <div className="wc-row">
        <button className="wc-card play" onClick={onBook}>
          <b>言い回しずかん</b>
          <span>「人口に膾炙する」って読める？ 読み・意味・例文を見よう</span>
        </button>
        <button
          className="wc-card"
          onClick={() =>
            onPlay(
              II_THEMES.map((t) => t.id),
              '難しい言い回し ミックス',
            )
          }
        >
          <b>まぜて10問</b>
          <span>全部のテーマから出るよ</span>
        </button>
      </div>
    </section>
  )
}

/** theme は親が持つ（練習からもどっても、同じテーマを開いておくため） */
export function IimawashiBook({ theme, setTheme, onExit, onPlay }: { theme: string; setTheme: (id: string) => void; onExit: () => void; onPlay: (units: string[], title: string) => void }) {
  const [q, setQ] = useState('')
  const [hide, setHide] = useState(false)
  const [open, setOpen] = useState<string[]>([])
  const word = q.trim()
  const t = II_THEMES.find((x) => x.id === theme) ?? II_THEMES[0]
  // さがすときは、全部のテーマから
  const list = useMemo<Ii[]>(() => (word ? II_THEMES.flatMap((x) => x.list).filter((e) => e.w.includes(word) || e.r.includes(word) || e.m.includes(word)) : t.list), [word, t])
  return (
    <div className="country-book ii-book">
      <div className="row">
        <button className="ghost small" onClick={onExit}>
          ← もどる
        </button>
      </div>
      <h2>言い回しずかん</h2>
      <p className="fine">新聞や小説、入試の文章に出てくる言い回しです。例文ごと声に出して読むと覚えやすいよ。</p>
      <div className="cb-regs">
        {II_THEMES.map((x) => (
          <button
            key={x.id}
            className={!word && t.id === x.id ? 'on' : ''}
            aria-pressed={!word && t.id === x.id}
            onClick={() => {
              setTheme(x.id)
              setQ('')
              setOpen([])
            }}
          >
            {x.tab}
          </button>
        ))}
      </div>
      <input className="cb-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="言葉・よみ・意味でさがす" aria-label="言い回しをさがす" />
      <div className="ii-tools">
        <label className="toggle">
          <input type="checkbox" checked={hide} onChange={() => (setHide(!hide), setOpen([]))} />
          読みと意味をかくす
        </label>
        <span className="fine">{list.length}個</span>
      </div>
      {!word && t.trap && <p className="ii-trap">思いこみで使われやすい言い回しです。本来の意味をたしかめよう。</p>}
      {list.length === 0 && <p className="fine">見つかりませんでした。ひらがなや、短い言葉でさがしてみてね。</p>}
      <ul className="ii-list">
        {list.map((e) => {
          const shut = hide && !open.includes(e.w)
          return (
            <li key={e.w}>
              <b className="ii-w">{e.w}</b>
              {shut ? (
                <>
                  <button className="ghost small" onClick={() => setOpen([...open, e.w])}>
                    タップして読みと意味を見る
                  </button>
                  <p className="ii-ex">{e.ex}</p>
                </>
              ) : (
                <>
                  <small className="ii-r">{e.r}</small>
                  <p className="ii-m">{e.m}</p>
                  <p className="ii-ex">{e.ex}</p>
                  <p className="fine">{e.note}</p>
                </>
              )}
            </li>
          )
        })}
      </ul>
      {!word && (
        <button className="primary big-btn" onClick={() => onPlay([t.id], `${t.label}言い回し`)}>
          このテーマを10問練習
        </button>
      )}
    </div>
  )
}
