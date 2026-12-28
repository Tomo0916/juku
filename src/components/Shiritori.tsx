import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft } from '../icons'
import { useFocusMode } from '../focus'
import { logActivity } from '../activity'
import { sfx } from '../fx/sound'
import { COUNTRIES, REGION_COLOR, REGION_ORDER, type Country, type Form, findCountry, kata, norm, plain } from '../social/countries'
import { CountryMap, FlagImg, WORLD_CREDIT, useWorld } from '../social/WorldMap'

const SAVE = 'shiritori-setup-v1'
type Level = 'easy' | 'normal' | 'hard'
interface Setup {
  loose: boolean // 濁点・半濁点を区別しない
  level: Level
  timer: number // 0 = なし
}
const LEVELS: { key: Level; label: string; detail: string }[] = [
  { key: 'easy', label: 'やさしい', detail: 'コンピューターがときどき「ン」で負ける' },
  { key: 'normal', label: 'ふつう', detail: '' },
  { key: 'hard', label: 'つよい', detail: 'あなたが答えにくい国を選んでくる' },
]
const loadSetup = (): Setup => {
  try {
    return { loose: true, level: 'normal', timer: 0, ...JSON.parse(localStorage.getItem(SAVE) ?? '{}') }
  } catch {
    return { loose: true, level: 'normal', timer: 0 }
  }
}

/** 国のカード：国旗・名前・州・地図 */
export function CountryCard({ c, f, world, who }: { c: Country; f?: Form; world: ReturnType<typeof useWorld>; who?: string }) {
  const form = f ?? c.forms[0]
  return (
    <div className="ccard" style={{ ['--rc' as string]: REGION_COLOR[c.region] }}>
      <div className="ccard-top">
        <FlagImg a2={c.a2} name={c.name} size={84} />
        <div className="ccard-name">
          {who && <span className="who">{who}</span>}
          <b>{c.name}</b>
          <span className="yomi">{c.yomi}</span>
          <span className="reg">
            {c.region}・{c.area}
          </span>
        </div>
        <div className="ccard-next">
          次は<b>{form.tail}</b>
        </div>
      </div>
      <CountryMap world={world} c={c} />
    </div>
  )
}

interface Turn {
  who: 'cpu' | 'me'
  c: Country
  f: Form
}

export function Shiritori({ onExit }: { onExit: () => void }) {
  const [setup, setSetup] = useState<Setup>(loadSetup)
  const [playing, setPlaying] = useState(false)
  const save = (s: Setup) => {
    setSetup(s)
    try {
      localStorage.setItem(SAVE, JSON.stringify(s))
    } catch {
      /* ignore */
    }
  }
  if (playing) return <Game setup={setup} onExit={() => setPlaying(false)} />
  return (
    <div className="shiritori-setup">
      <div className="row">
        <button className="ghost small" onClick={onExit}>
          ← もどる
        </button>
      </div>
      <h2>国名しりとり</h2>
      <p className="fine">コンピューターと交代で国の名前を言います。前の国の最後の文字から始まる国を答えよう。</p>
      <ul className="rules">
        <li>「ン」で終わる国を言ったら負け</li>
        <li>同じ国は1回しか使えない</li>
        <li>のばす音「ー」はその前の文字、小さい文字は大きい文字にする（ジョージア → ア）</li>
        <li>ひらがなで入力してもOK</li>
      </ul>
      <h3>コンピューターの強さ</h3>
      <div className="seg">
        {LEVELS.map((l) => (
          <button key={l.key} className={setup.level === l.key ? 'on' : ''} onClick={() => save({ ...setup, level: l.key })}>
            {l.label}
          </button>
        ))}
      </div>
      <p className="fine">{LEVELS.find((l) => l.key === setup.level)!.detail}</p>
      <h3>ルール</h3>
      <label className="toggle">
        <input type="checkbox" checked={setup.loose} onChange={(e) => save({ ...setup, loose: e.target.checked })} />
        濁点・半濁点を区別しない（「バ」のあとに「ハ」「パ」もOK）
      </label>
      <label className="toggle">
        <input type="checkbox" checked={setup.timer > 0} onChange={(e) => save({ ...setup, timer: e.target.checked ? 20 : 0 })} />
        1回20秒の時間制限
      </label>
      <button className="primary big-btn" onClick={() => setPlaying(true)}>
        スタート
      </button>
      <p className="fine credit">{WORLD_CREDIT}・国旗：country-flag-icons</p>
    </div>
  )
}

function Game({ setup, onExit }: { setup: Setup; onExit: () => void }) {
  useFocusMode()
  const world = useWorld()
  const same = (a: string, b: string) => (setup.loose ? plain(a) === plain(b) : a === b)
  const [chain, setChain] = useState<Turn[]>([])
  const [input, setInput] = useState('')
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  const [hint, setHint] = useState<Country[] | null>(null)
  const [hints, setHints] = useState(0)
  const [end, setEnd] = useState<{ win: boolean; why: string } | null>(null)
  const [cpuThinking, setCpuThinking] = useState(false)
  const [left, setLeft] = useState(setup.timer)
  const [show, setShow] = useState<number>(-1) // 表示中のカード
  const inputRef = useRef<HTMLInputElement>(null)
  const logged = useRef(false)

  const used = useMemo(() => new Set(chain.map((t) => t.c.i)), [chain])
  const last = chain[chain.length - 1]
  const need = last?.f.tail ?? ''
  const options = (ch: string, u = used) => COUNTRIES.filter((c) => !u.has(c.i) && same(c.forms[0].head, ch))

  // コンピューターが国を選ぶ
  const cpuPick = (ch: string | null, u: Set<number>): Country | null => {
    let cand = ch ? options(ch, u) : COUNTRIES.filter((c) => !u.has(c.i))
    if (!cand.length) return null
    const safe = cand.filter((c) => c.forms[0].tail !== 'ン')
    if (setup.level === 'easy') {
      if (!(Math.random() < 0.2) && safe.length) cand = safe
    } else if (safe.length) {
      cand = safe
      if (!ch) cand = cand.filter((c) => options(c.forms[0].tail, new Set([...u, c.i])).length >= 3)
      if (setup.level === 'hard') {
        const score = (c: Country) => options(c.forms[0].tail, new Set([...u, c.i])).filter((x) => x.forms[0].tail !== 'ン').length
        const min = Math.min(...cand.map(score))
        cand = cand.filter((c) => score(c) === min)
      }
    }
    // やさしい・ふつう：あなたが答えられる国が残るように選ぶ
    if (setup.level !== 'hard') {
      const fair = cand.filter((c) => c.forms[0].tail === 'ン' || options(c.forms[0].tail, new Set([...u, c.i])).length > 0)
      if (fair.length) cand = fair
    }
    return cand[Math.floor(Math.random() * cand.length)] ?? null
  }

  const cpuTurn = (ch: string | null, u: Set<number>, base: Turn[]) => {
    setCpuThinking(true)
    setTimeout(() => {
      const c = cpuPick(ch, u)
      setCpuThinking(false)
      if (!c) {
        sfx.fanfare()
        setEnd({ win: true, why: `「${ch}」から始まる国がもう残っていないので、コンピューターの負け！` })
        return
      }
      const next = [...base, { who: 'cpu' as const, c, f: c.forms[0] }]
      setChain(next)
      setShow(next.length - 1)
      if (c.forms[0].tail === 'ン') {
        sfx.fanfare()
        setEnd({ win: true, why: `コンピューターが「${c.name}」と言いました。「ン」で終わったので、あなたの勝ち！` })
        return
      }
      const nu = new Set([...u, c.i])
      if (!options(c.forms[0].tail, nu).length) {
        sfx.sad()
        setEnd({ win: false, why: `「${c.forms[0].tail}」から始まる国は、もう残っていません。コンピューターの勝ち…` })
        return
      }
      setLeft(setup.timer)
      setTimeout(() => inputRef.current?.focus(), 50)
    }, 900)
  }

  useEffect(() => {
    cpuTurn(null, new Set(), [])
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // 時間制限
  const myTurn = !end && !cpuThinking && last?.who === 'cpu'
  useEffect(() => {
    if (!setup.timer || !myTurn) return
    if (left <= 0) {
      sfx.sad()
      setEnd({ win: false, why: '時間切れ…' })
      return
    }
    if (left <= 5) sfx.tick()
    const t = setTimeout(() => setLeft((x) => x - 1), 1000)
    return () => clearTimeout(t)
  }, [left, myTurn, setup.timer])

  const answer = (text: string) => {
    if (!myTurn) return
    const hit = findCountry(text)
    if (!hit) {
      setMsg({ text: `「${text}」という国は見つかりません。国名をたしかめよう`, bad: true })
      return
    }
    const { c, f } = hit
    if (used.has(c.i)) {
      setMsg({ text: `${c.name}はもう使われています`, bad: true })
      return
    }
    if (!same(f.head, need)) {
      setMsg({ text: `${c.name}は「${f.head}」から始まります。「${need}」から始まる国を答えよう`, bad: true })
      return
    }
    sfx.correct()
    const next = [...chain, { who: 'me' as const, c, f }]
    setChain(next)
    setShow(next.length - 1)
    setInput('')
    setHint(null)
    setMsg(null)
    if (f.tail === 'ン') {
      sfx.sad()
      setEnd({ win: false, why: `「${c.name}」は「ン」で終わるので、あなたの負け…` })
      return
    }
    cpuTurn(f.tail, new Set([...used, c.i]), next)
  }

  const giveHint = () => {
    const all = options(need)
    if (!all.length) return
    const safe = all.filter((c) => c.forms[0].tail !== 'ン')
    const ok = safe.length ? safe : all
    const right = ok[Math.floor(Math.random() * ok.length)]
    const wrong = COUNTRIES.filter((c) => !used.has(c.i) && !same(c.forms[0].head, need))
      .sort(() => Math.random() - 0.5)
      .slice(0, 2)
    setHint([right, ...wrong].sort(() => Math.random() - 0.5))
    setHints((h) => h + 1)
  }

  const mine = chain.filter((t) => t.who === 'me').length
  useEffect(() => {
    if (end && !logged.current) {
      logged.current = true
      logActivity('social', 'shiritori', mine, mine + (end.win ? 0 : 1))
    }
  }, [end, mine])

  const cur = chain[show]
  if (end) {
    const rest = end.win || !need ? [] : options(need).slice(0, 12)
    return (
      <div className="drill shiritori">
        <div className={`sh-end ${end.win ? 'win' : 'lose'}`}>
          <h2>{end.win ? 'かち！' : 'まけ…'}</h2>
          <p>{end.why}</p>
          <div className="big-time">
            {mine}
            <small>か国 答えた</small>
          </div>
          {hints > 0 && <p className="fine">ヒント {hints}回</p>}
        </div>
        {rest.length > 0 && (
          <p className="fine">
            「{need}」から始まる国：{rest.map((c) => c.name).join('、')}
          </p>
        )}
        {cur && <CountryCard c={cur.c} f={cur.f} world={world} who={cur.who === 'me' ? 'あなた' : 'コンピューター'} />}
        <h3>しりとりの記録（タップで地図）</h3>
        <ChainList chain={chain} show={show} onShow={setShow} />
        <div className="row">
          <button className="ghost" onClick={onExit}>
            もどる
          </button>
          <button
            className="primary"
            onClick={() => {
              setChain([])
              setEnd(null)
              setHints(0)
              setShow(-1)
              setMsg(null)
              setHint(null)
              logged.current = false
              cpuTurn(null, new Set(), [])
            }}
          >
            もう一回
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="drill solve shiritori">
      <div className="solve-top">
        <div className="solve-row">
          <button className="ghost" onClick={onExit}>
            <ArrowLeft size={18} /> やめる
          </button>
          <b className="solve-title">国名しりとり</b>
          <span className="solve-count">{mine}か国</span>
        </div>
      </div>
      {cur ? (
        <CountryCard c={cur.c} f={cur.f} world={world} who={cur.who === 'me' ? 'あなた' : 'コンピューター'} />
      ) : (
        <div className="ccard wait">コンピューターが考え中…</div>
      )}
      <div className="sh-turn">
        {cpuThinking && chain.length > 0 ? (
          <p className="fine">コンピューターが考え中…</p>
        ) : (
          myTurn && (
            <>
              <div className="sh-need">
                <span>「</span>
                <b>{need}</b>
                <span>」から始まる国は？</span>
                {setup.timer > 0 && <em className={left <= 5 ? 'hurry' : ''}>{left}秒</em>}
              </div>
              <form
                className="sh-form"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (input.trim()) answer(input.trim())
                }}
              >
                <input
                  ref={inputRef}
                  id="sh-input"
                  value={input}
                  onChange={(e) => (setInput(e.target.value), setMsg(null))}
                  placeholder={`${need}から始まる国名`}
                  autoComplete="off"
                  enterKeyHint="send"
                />
                <button className="primary" type="submit" disabled={!input.trim()}>
                  答える
                </button>
              </form>
              {msg && <p className={msg.bad ? 'error fine' : 'fine'}>{msg.text}</p>}
              {hint ? (
                <div className="choices sh-hint">
                  {hint.map((c) => (
                    <button
                      key={c.i}
                      className="choice"
                      onClick={() => {
                        if (same(c.forms[0].head, need)) answer(c.name)
                        else setMsg({ text: `${c.name}は「${c.forms[0].head}」から始まります`, bad: true })
                      }}
                    >
                      <FlagImg a2={c.a2} name={c.name} size={36} />
                      <span>{c.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="row">
                  <button className="ghost small" onClick={giveHint}>
                    ヒント（3択）
                  </button>
                  <button
                    className="ghost small"
                    onClick={() => {
                      sfx.sad()
                      setEnd({ win: false, why: 'こうさんしました' })
                    }}
                  >
                    こうさん
                  </button>
                </div>
              )}
            </>
          )
        )}
      </div>
      {chain.length > 1 && (
        <>
          <h3>しりとりの記録</h3>
          <ChainList chain={chain} show={show} onShow={setShow} />
        </>
      )}
    </div>
  )
}

function ChainList({ chain, show, onShow }: { chain: Turn[]; show: number; onShow: (i: number) => void }) {
  return (
    <ol className="sh-chain">
      {chain.map((t, k) => (
        <li key={k} className={`${t.who} ${k === show ? 'on' : ''}`}>
          <button onClick={() => onShow(k)}>
            <FlagImg a2={t.c.a2} name={t.c.name} size={30} />
            <span>{t.f.text}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}

/** 国のずかん：国名・州・最初と最後の文字でさがす */
export function CountryBook({ onExit }: { onExit: () => void }) {
  const world = useWorld()
  const [q, setQ] = useState('')
  const [reg, setReg] = useState('')
  const [hd, setHd] = useState('')
  const [tl, setTl] = useState('')
  const [sel, setSel] = useState<Country | null>(null)
  const list = useMemo(() => {
    const nq = norm(q)
    const h = kata(hd.trim())
    const t = kata(tl.trim())
    return COUNTRIES.filter(
      (c) =>
        (!reg || c.region === reg) &&
        (!nq || c.forms.some((f) => norm(f.text).includes(nq) || f.yomi.includes(nq))) &&
        (!h || plain(c.forms[0].head) === plain(h)) &&
        (!t || plain(c.forms[0].tail) === plain(t)),
    )
  }, [q, reg, hd, tl])
  return (
    <div className="country-book">
      <div className="row">
        <button className="ghost small" onClick={onExit}>
          ← もどる
        </button>
      </div>
      <h2>国のずかん</h2>
      {sel && <CountryCard c={sel} world={world} />}
      <input className="cb-q" id="cb-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="国名・よみでさがす（ひらがなでもOK）" />
      <div className="cb-row">
        <label>
          最初の文字
          <input id="cb-hd" maxLength={1} value={hd} onChange={(e) => setHd(e.target.value)} />
        </label>
        <label>
          最後の文字
          <input id="cb-tl" maxLength={1} value={tl} onChange={(e) => setTl(e.target.value)} />
        </label>
      </div>
      <div className="cb-regs">
        <button className={!reg ? 'on' : ''} onClick={() => setReg('')}>
          すべて
        </button>
        {REGION_ORDER.map((r) => (
          <button key={r} className={reg === r ? 'on' : ''} style={{ ['--rc' as string]: REGION_COLOR[r] }} onClick={() => setReg(reg === r ? '' : r)}>
            {r}
          </button>
        ))}
      </div>
      <p className="fine">{list.length}か国</p>
      <ul className="cb-list">
        {list.map((c) => (
          <li key={c.i}>
            <button
              className={sel?.i === c.i ? 'on' : ''}
              style={{ ['--rc' as string]: REGION_COLOR[c.region] }}
              onClick={() => {
                setSel(c)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
            >
              <FlagImg a2={c.a2} name={c.name} size={36} />
              <span className="nm">
                <b>{c.name}</b>
                <small>{c.yomi}</small>
              </span>
              <span className={`ht ${c.forms[0].tail === 'ン' ? 'n' : ''}`}>
                {c.forms[0].head}…{c.forms[0].tail}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="fine credit">{WORLD_CREDIT}・国旗：country-flag-icons（MIT）。国の数は外務省「世界の国の数」による</p>
    </div>
  )
}
