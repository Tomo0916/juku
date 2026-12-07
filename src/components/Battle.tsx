import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  type Battle as B,
  type BQuestion,
  KIND_INFO,
  PENALTY_MS,
  makeMathStream,
  makeSocialStream,
  roomClose,
  roomStart,
  STREAK_BONUS,
  fetchBattle,
  isHiddenNow,
  isLastChance,
  joinBattle,
  livePhase,
  makeQuestionStream,
  mmss,
  msLeft,
  msToStart,
  places,
  ranking,
  sendAnswer,
  teamName,
  playerName,
  SUBJECT_LABEL,
  questionText,
  raidCheck,
} from '../battle'
import { FeedList, RaidBoard, RaidResult } from './BattleRaid'
import { record } from '../progress'
import { normalize, meaningText, posText } from '../quiz'
import { playWord, prefetchWords, stopSpeaking } from '../speech'
import type { Word } from '../types'
import { ArrowLeft, Flame, Shield, Sparkles, Trophy, Volume2 } from '../icons'
import { Awards, RankList } from './BattleParts'
import { Avatar } from '../avatar/Avatar'
import { loadProfile, titleLabel } from '../avatar/profile'
import { CalcPrompt, ChoiceView } from './MathHome'
import { NumPad } from './NumPad'
import { GeoQuestionView } from './SocialHome'
import { UnitQuestionView } from './UnitQuiz'
import { parseAnswer } from '../math/calc'
import { texHtml } from '../math/tex'

/** 生徒の画面：参加 → 待機 → カウントダウン → 問題 → 結果 */
export function Battle({ id, words, onExit, onPractice }: { id: string; words: Word[]; onExit: () => void; onPractice: (ids: number[]) => void }) {
  const [b, setB] = useState<B | null>(null)
  const [err, setErr] = useState('')
  const [, tick] = useState(0)
  const [wrong, setWrong] = useState<number[]>([])
  // 振り返り：まちがえた問題（英単語以外も）
  const [missed, setMissed] = useState<{ q: string; a: string }[]>([])
  const byId = useMemo(() => new Map(words.map((w) => [w.id, w])), [words])

  // 参加して、そのあとは数秒ごとに様子を聞く
  const [final, setFinal] = useState(false)
  const load = useCallback(async (first = false) => {
    try {
      const v = first ? await joinBattle(id) : await fetchBattle(id)
      if (v) setB(v)
      setErr('')
    } catch (e) {
      setErr(String((e as Error).message ?? e))
    }
  }, [id])
  useEffect(() => {
    void load(true)
  }, [load])
  const phase = b ? livePhase(b) : null
  // 表彰が記録されたら、自分のトロフィーの数を読み直す
  useEffect(() => {
    if (!final) return
    const t = setTimeout(() => void loadProfile(), 5000)
    return () => clearTimeout(t)
  }, [final])
  useEffect(() => {
    if (!phase || phase === 'closed') return
    // 終わったら、答えが全部届くのを待ってから最後に1回だけ聞く
    if (phase === 'done') {
      if (final) return
      const t = setTimeout(() => void load().then(() => setFinal(true)), 3500)
      return () => clearTimeout(t)
    }
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), phase === 'run' ? 3000 : 2000)
    return () => clearInterval(t)
  }, [phase, load, final])
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(t)
  }, [])
  // ボス戦：クラスのHPが0になったら決着を記録してもらう（先生の画面が閉じていても終わるように）
  useEffect(() => {
    if (b?.mode === 'raid' && phase === 'run' && b.raid && b.raid.party <= 0 && b.raid.win == null) void raidCheck(b.id)
  }, [b, phase])

  const range = useMemo(() => (b ? b.word_ids.map((i) => byId.get(i)).filter((w): w is Word => !!w) : []), [b?.id, byId]) // eslint-disable-line react-hooks/exhaustive-deps
  // 聞き取りがあるときは、音声を先に読み込んでおく
  useEffect(() => {
    if (b?.kinds.includes('listen') && range.length) void prefetchWords(range, ['w'])
  }, [b?.kinds, range]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!b) return <div className="center">{err ? `参加できませんでした：${err}` : 'バトルに参加しています…'}</div>
  const me = b.players.find((p) => p.me)

  return (
    <div className="battle">
      <div className="battle-top">
        <button
          className="ghost"
          onClick={() => {
            if (phase !== 'run' || window.confirm('バトルをぬけますか？（ここまでの点数は残ります）')) {
              stopSpeaking()
              onExit()
            }
          }}
        >
          <ArrowLeft size={18} /> {phase === 'run' ? 'ぬける' : 'ホーム'}
        </button>
        <b>{SUBJECT_LABEL[b.subject ?? 'english'].replace('英語', '英単語')}バトル{b.title ? `：${b.title}` : ''}</b>
      </div>
      {err && <p className="error fine">通信がうまくいっていません：{err}</p>}
      {(phase === 'ready' || phase === 'countdown') && <Lobby b={b} onStart={() => void roomStart(b.id).then((v) => v && setB(v)).catch((e: Error) => setErr(e.message))} onClose={() => void roomClose(b.id).then(onExit)} />}
      {phase === 'run' && (b.subject !== 'english' || range.length > 0) && <Play b={b} range={range} pool={words} myTeam={me?.team ?? 0} onWrong={(i) => setWrong((ws) => (ws.includes(i) ? ws : [...ws, i]))} onMiss={(m) => setMissed((xs) => (xs.some((x) => x.q === m.q) ? xs : [...xs, m]))} />}
      {(phase === 'done' || phase === 'closed') && <Result b={b} final={final || phase === 'closed'} byId={byId} wrongIds={wrong} missed={missed} onPractice={onPractice} />}
    </div>
  )
}

function Lobby({ b, onStart, onClose }: { b: B; onStart: () => void; onClose: () => void }) {
  const me = b.players.find((p) => p.me)
  const phase = livePhase(b)
  if (phase === 'countdown') {
    return (
      <div className="battle-count">
        <span>まもなくスタート</span>
        <b>{Math.max(1, Math.ceil(msToStart(b) / 1000))}</b>
      </div>
    )
  }
  return (
    <div className="battle-lobby">
      {me && (
        <div className="lobby-me">
          <Avatar value={me.avatar} size={84} />
          <span className="title-tag">
            Lv.{me.lv ?? 1}
            {me.title ? ` ${titleLabel(me.title)}` : ''}
          </span>
        </div>
      )}
      {b.mode === 'team' && me && <div className={`team-badge t${me.team}`}>あなたは {teamName(me.team)}</div>}
      {b.room ? (
        <div className="room-code">
          <span>合言葉</span>
          <b>{b.code}</b>
          <small>友だちは「対戦ルーム」→「合言葉で入る」から参加できます</small>
        </div>
      ) : (
        <p className="lobby-wait">先生がスタートするまで待っていてください</p>
      )}
      {b.room && (
        <ul className="host-names center-list">
          {b.players.map((p) => (
            <li key={p.user_id}>
              <Avatar value={p.avatar} size={22} />
              {playerName(p.email)}
            </li>
          ))}
        </ul>
      )}
      {b.room && b.owner_me && (
        <div className="row host-actions">
          <button className="ghost" onClick={onClose}>
            ルームを閉じる
          </button>
          <button className="start-btn" disabled={b.players.length < 1} onClick={onStart}>
            スタート
          </button>
        </div>
      )}
      {b.room && !b.owner_me && <p className="lobby-wait">ルームを作った人がスタートするまで待っていてください</p>}
      <ul className="lobby-rules">
        <li>
          制限時間 <b>{mmss(b.sec * 1000)}</b>。時間内に、できるだけ多く正解しよう。
        </li>
        <li>
          {b.kinds.map((k) => `${KIND_INFO[k].label} ${KIND_INFO[k].pts}点`).join('・')}
        </li>
        <li>3問続けて正解するたびに +{STREAK_BONUS}点。まちがえると1秒止まります。</li>
        {b.fun !== false && <li>ときどき「ラッキー問題」（点数2倍）。最後の30秒は「ラストチャンス」（点数2倍）。5問連続正解で「シールド」がもらえ、ミスしても連続が切れません。</li>}
        {b.handicap && me?.mult != null && Number(me.mult) !== 1 && <li>ハンデ：あなたの得点は ×{Number(me.mult).toFixed(2)} になります。</li>}
        {b.mode === 'team' && <li>チームの順位は、メンバーの平均点で決まります。</li>}
        {b.mode === 'raid' && (
          <>
            <li>ボス戦：クラス全員でボスをたおそう。正解の点がボスへのダメージになります。</li>
            <li>まちがえるとクラスのHPが少しへります。ボスはときどき攻撃してきます（クラスのHPが0になると負け）。</li>
            {b.gim !== false && <li>「弱点」の種類の問題はダメージ2倍。「必殺技」の予告が出たら、みんなでたくさん正解するとボスがひるみます。</li>}
          </>
        )}
        {b.hide_last && b.sec > 90 && <li>最後の1分は順位がひみつになります。</li>}
      </ul>
      <p className="fine">参加者 {b.players.length}人</p>
    </div>
  )
}

function Play({ b, range, pool, myTeam, onWrong, onMiss }: { b: B; range: Word[]; pool: Word[]; myTeam: number; onWrong: (id: number) => void; onMiss: (m: { q: string; a: string }) => void }) {
  const kinds = b.kinds.join(',')
  const subject = b.subject ?? 'english'
  const regionIdx = b.word_ids.join(',')
  const unitIds = (b.units ?? []).join(',')
  const next = useMemo(() => {
    const ks = kinds.split(',') as B['kinds']
    if (subject === 'math') return makeMathStream(ks, unitIds ? unitIds.split(',') : [])
    if (subject === 'social' || subject === 'science' || subject === 'japanese') return makeSocialStream(ks, regionIdx ? regionIdx.split(',').map(Number) : [], unitIds ? unitIds.split(',') : [])
    return makeQuestionStream(range, ks, pool)
  }, [subject, regionIdx, unitIds, range, kinds, pool])
  const [q, setQ] = useState<BQuestion>(() => next())
  const [chosen, setChosen] = useState<string | null>(null)
  const [score, setScore] = useState(() => b.players.find((p) => p.me)?.score ?? 0)
  const [streak, setStreak] = useState(0)
  const [pop, setPop] = useState<{ n: number; text: string; lucky?: boolean } | null>(null)
  const answered = chosen != null
  const left = msLeft(b)

  const goNext = useCallback(() => {
    setChosen(null)
    setQ(next())
  }, [next])

  const [shields, setShields] = useState(() => b.players.find((p) => p.me)?.shields ?? 0)
  const answer = (value: string, correct: boolean) => {
    if (answered) return
    setChosen(value)
    const shielded = !correct && b.fun !== false && shields > 0
    // 点数はサーバーが決める（ラッキー・ラストチャンス・ハンデがあるため）。表示は返事が来てから
    const qa = questionText(q)
    if (!correct) onMiss(qa)
    void sendAnswer(b.id, q.kind, correct, qa).then((r) => {
      if (!r) return
      setShields(r.shields ?? 0)
      if (r.add) setScore((x) => x + r.add)
      const tags = [r.lucky && 'ラッキー！×2', r.last && 'ラストチャンス×2', r.shield_got && 'シールドGET', r.shield_used && 'シールドで守った！', r.weak && '弱点×2'].filter(Boolean)
      if (r.add || tags.length) setPop({ n: Date.now(), text: `${r.add ? `+${r.add}` : ''}${r.streak >= 3 && correct && r.streak % 3 === 0 ? `  ${r.streak}連続！` : ''}${tags.length ? `\n${tags.join(' ')}` : ''}`, lucky: !!r.lucky })
    })
    if (correct) {
      setStreak((s) => s + 1)
      setTimeout(goNext, 450)
    } else {
      if (!shielded) setStreak(0)
      if (q.word) {
        record(q.word.id, false) // まちがえた単語は「苦手」に入る
        onWrong(q.word.id)
      }
      setTimeout(goNext, (shielded ? 300 : PENALTY_MS) + (q.proof ? 2600 : q.geo || q.unitq || q.mathq ? 1400 : 400))
    }
  }

  // 聞き取りは、出たときに自動で流す
  useEffect(() => {
    if (q.kind === 'listen' && q.word) void playWord(q.word, false)
  }, [q])

  const hidden = isHiddenNow(b)
  const ranks = ranking(b)
  const pl = places(ranks)
  const mine = ranks.findIndex((r) => (b.mode === 'team' ? r.team === myTeam : r.me))

  return (
    <div className="battle-play">
      <div className="battle-hud">
        <div className={`hud-time ${left < 10_000 ? 'hurry' : ''}`}>{mmss(left)}</div>
        <div className="hud-score">
          <b>{score}</b>点
        </div>
        <div className={`hud-streak ${streak >= 2 ? 'hot' : ''}`}>
          {shields > 0 && (
            <span className="hud-shield" title="シールド：ミスしても連続が切れない">
              <Shield size={16} />
              {shields > 1 ? shields : ''}
            </span>
          )}
          <Flame size={18} /> {streak}
        </div>
      </div>
      {b.mode === 'raid' && <RaidBoard b={b} />}
      {b.mode !== 'raid' && <div className="hud-rank">
        {hidden ? (
          <span>最後の1分！ 順位はひみつ</span>
        ) : mine >= 0 ? (
          <span>
            {b.mode === 'team' ? teamName(myTeam) : 'あなた'}は いま <b>{pl[mine]}位</b>（{ranks.length}
            {b.mode === 'team' ? 'チーム' : '人'}中）
          </span>
        ) : null}
      </div>}
      {isLastChance(b) && (
        <div className="last-chance">
          <Sparkles size={16} /> ラストチャンス！ 正解すると点数2倍
        </div>
      )}
      {pop && (
        <div key={pop.n} className={`score-pop ${pop.lucky ? 'lucky' : ''}`}>
          {pop.text}
        </div>
      )}
      {b.mode === 'raid' && b.raid?.weak === q.kind && <div className="weak-now">弱点の問題！ ダメージ2倍</div>}
      <BattleQuestion key={q.key} q={q} chosen={chosen} onAnswer={answer} />
      <FeedList b={b} max={2} />
    </div>
  )
}

function BattleQuestion({ q, chosen, onAnswer }: { q: BQuestion; chosen: string | null; onAnswer: (v: string, ok: boolean) => void }) {
  if (q.calc) return <CalcQuestion q={q} chosen={chosen} onAnswer={onAnswer} />
  if (q.proof) return <ProofQuestion q={q} chosen={chosen} onAnswer={onAnswer} />
  if (q.mathq)
    return (
      <div className="battle-q">
        <div className="kind-tag">
          {KIND_INFO[q.kind].label} <span>{KIND_INFO[q.kind].pts}点</span>
        </div>
        <ChoiceView q={q.mathq} chosen={chosen} onAnswer={(c) => onAnswer(c, c === q.answer)} />
      </div>
    )
  if (q.unitq)
    return (
      <div className="battle-q">
        <div className="kind-tag">
          {KIND_INFO[q.kind].label} <span>{KIND_INFO[q.kind].pts}点</span>
        </div>
        <UnitQuestionView q={q.unitq} chosen={chosen} onAnswer={(c) => onAnswer(c, c === q.answer)} />
      </div>
    )
  if (q.geo)
    return (
      <div className="battle-q">
        <div className="kind-tag">
          {KIND_INFO[q.kind].label} <span>{KIND_INFO[q.kind].pts}点</span>
        </div>
        <GeoQuestionView q={q.geo} chosen={chosen} onAnswer={(c) => onAnswer(c, c === q.answer)} />
      </div>
    )
  return <WordQuestion q={q} chosen={chosen} onAnswer={onAnswer} />
}

function ProofQuestion({ q, chosen, onAnswer }: { q: BQuestion; chosen: string | null; onAnswer: (v: string, ok: boolean) => void }) {
  const p = q.proof!
  const answered = chosen != null
  return (
    <div className="question battle-q proof-q">
      <div className="kind-tag">
        {KIND_INFO[q.kind].label} <span>{KIND_INFO[q.kind].pts}点</span>
      </div>
      <div className="proof-fig" dangerouslySetInnerHTML={{ __html: p.figure }} />
      <p className="proof-prompt" dangerouslySetInnerHTML={{ __html: texHtml(p.prompt) }} />
      <div className="choices">
        {p.choices.map((c, i) => {
          const cls = !answered ? '' : c.correct ? 'right' : c.label === chosen ? 'wrong' : 'dim'
          return (
            <button key={c.label + i} className={`choice ${cls}`} disabled={answered} onClick={() => onAnswer(c.label, c.correct)}>
              <span className="key">{i + 1}</span>
              <span dangerouslySetInnerHTML={{ __html: texHtml(c.label) }} />
            </button>
          )
        })}
      </div>
      {answered && chosen !== q.answer && <p className="fine proof-explain" dangerouslySetInnerHTML={{ __html: texHtml(p.explain) }} />}
    </div>
  )
}

function CalcQuestion({ q, chosen, onAnswer }: { q: BQuestion; chosen: string | null; onAnswer: (v: string, ok: boolean) => void }) {
  const [val, setVal] = useState('')
  const answered = chosen != null
  const right = answered && parseAnswer(val) === q.calc!.answer
  return (
    <div className="question battle-q">
      <div className="kind-tag">
        {KIND_INFO[q.kind].label} <span>{KIND_INFO[q.kind].pts}点</span>
      </div>
      <CalcPrompt q={q.calc!} val={val} shown={answered ? (right ? 'right' : 'wrong') : null} hideNote />
      {answered && !right && <p className="answer-line">正解：<b>{q.calc!.answer}</b></p>}
      <NumPad
        value={val}
        onChange={setVal}
        minus={q.kind === 'signed' || q.kind === 'eq'}
        disabled={answered}
        onSubmit={() => {
          const a = parseAnswer(val)
          if (a !== null) onAnswer(val, a === q.calc!.answer)
        }}
      />
    </div>
  )
}

function WordQuestion({ q, chosen, onAnswer }: { q: BQuestion; chosen: string | null; onAnswer: (v: string, ok: boolean) => void }) {
  const w = q.word!
  const answered = chosen != null
  const [val, setVal] = useState('')

  useEffect(() => {
    if (q.kind === 'spell') return
    const h = (e: KeyboardEvent) => {
      const n = Number(e.key)
      if (!answered && n >= 1 && n <= q.options.length) onAnswer(q.options[n - 1], q.options[n - 1] === q.answer)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [answered, q, onAnswer])

  return (
    <div className="question battle-q">
      <div className="kind-tag">
        {KIND_INFO[q.kind].label} <span>{KIND_INFO[q.kind].pts}点</span>
      </div>
      <div className="prompt">
        {q.kind === 'en2ja' && (
          <div className="prompt-word" lang="en">
            {w.word}
          </div>
        )}
        {q.kind === 'listen' && (
          <button className="listen-btn" onClick={() => void playWord(w, false)} aria-label="もう一度聞く">
            <Volume2 size={40} />
            <span>{answered ? w.word : 'タップでもう一度'}</span>
          </button>
        )}
        {(q.kind === 'ja2en' || q.kind === 'spell') && (
          <>
            <div className="prompt-ja">{meaningText(w)}</div>
            <div className="prompt-sub">
              {posText(w)}
              {q.kind === 'spell' && `・${w.word.length}文字・${w.word[0]}で始まる`}
            </div>
          </>
        )}
      </div>
      {q.kind === 'spell' ? (
        <form
          className="spell"
          onSubmit={(e) => {
            e.preventDefault()
            if (!answered && val.trim()) onAnswer(val, normalize(val) === normalize(w.word))
          }}
        >
          <label className={`spell-box ${answered ? (normalize(val) === normalize(w.word) ? 'right' : 'wrong') : ''}`}>
            <input
              autoFocus
              value={val}
              onChange={(e) => setVal(e.target.value)}
              disabled={answered}
              autoCapitalize="none"
              inputMode="email" /* 英字のキーボードを出す */
              enterKeyHint="done"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              lang="en"
              aria-label="スペルを入力"
              placeholder="スペルを入力"
            />
          </label>
          {answered && normalize(val) !== normalize(w.word) && (
            <p className="answer-line" lang="en">
              正解：<b>{w.word}</b>
            </p>
          )}
          {!answered && (
            <div className="row">
              <button type="button" className="ghost" onClick={() => onAnswer('', false)}>
                パス
              </button>
              <button className="primary" disabled={!val.trim()}>
                決定
              </button>
            </div>
          )}
        </form>
      ) : (
        <div className={`choices ${q.kind === 'ja2en' ? 'en' : ''}`}>
          {q.options.map((o, i) => {
            const cls = !answered ? '' : o === q.answer ? 'right' : o === chosen ? 'wrong' : 'dim'
            return (
              <button key={o + i} className={`choice ${cls}`} disabled={answered} onClick={() => onAnswer(o, o === q.answer)}>
                <span className="key">{i + 1}</span>
                <span lang={q.kind === 'ja2en' ? 'en' : 'ja'}>{o}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Result({ b, final, byId, wrongIds, missed, onPractice }: { b: B; final: boolean; byId: Map<number, Word>; wrongIds: number[]; missed: { q: string; a: string }[]; onPractice: (ids: number[]) => void }) {
  const me = b.players.find((p) => p.me)
  const ranks = ranking(b)
  const pl = places(ranks)
  const mine = ranks.findIndex((r) => (b.mode === 'team' ? r.team === me?.team : r.me))

  if (!final) return <div className="battle-count small">集計中…</div>
  return (
    <div className="battle-result">
      <div className="result-head">
        <Trophy size={36} />
        <b>結果発表</b>
      </div>
      {mine >= 0 && (
        <div className="my-result">
          {b.mode === 'team' ? teamName(me?.team ?? 0) : 'あなた'}は <b>{pl[mine]}位</b>
          {me && (
            <p className="fine">
              あなたの点数 {me.score}点 ・ 正解 {me.correct}/{me.answered}問 ・ 最高 {me.best_streak}連続
            </p>
          )}
        </div>
      )}
      {b.mode === 'raid' && <RaidResult b={b} />}
      <Awards b={b} />
      <RankList b={b} />
      {missed.length > 0 && b.subject !== 'english' && (
        <section className="b-wrong">
          <h3>振り返り：まちがえた問題（{missed.length}問）</h3>
          <ul>
            {missed.slice(0, 30).map((m) => (
              <li key={m.q}>
                {m.q}
                <br />
                <b>答え：{m.a}</b>
              </li>
            ))}
          </ul>
        </section>
      )}
      {wrongIds.length > 0 && (
        <section className="b-wrong">
          <h3>まちがえた単語（{wrongIds.length}語）</h3>
          <p className="fine">「苦手」に入れました。いま練習しておくと次のバトルで強くなれます。</p>
          <ul>
            {wrongIds.slice(0, 30).map((i) => {
              const w = byId.get(i)!
              return (
                <li key={i}>
                  <b lang="en">{w.word}</b> {meaningText(w)}
                </li>
              )
            })}
          </ul>
          <button className="primary" onClick={() => onPractice(wrongIds)}>
            まちがえた単語を練習する
          </button>
        </section>
      )}
    </div>
  )
}

