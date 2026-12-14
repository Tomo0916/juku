import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  isPublished,
  serverNow,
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
  pickableKinds,
  isInputKind,
  WRONG_WAIT_MS,
  kindMul,
  type AnswerResult,
  type BattleKind,
} from '../battle'
import { FeedList, RaidBoard, RaidResult } from './BattleRaid'
import { sfx } from '../fx/sound'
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
  const [missed, setMissed] = useState<{ q: string; a: string; mine?: string }[]>([])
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
  const pub = b ? isPublished(b) : true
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
      // 先生が「結果を生徒に見せる」を押すまでは、待ちながら聞き続ける
      if (!pub) {
        const t = setInterval(() => document.visibilityState === 'visible' && void load(), 3000)
        return () => clearInterval(t)
      }
      const t = setTimeout(() => void load().then(() => setFinal(true)), b && msLeft(b) < -4000 ? 0 : 3500)
      return () => clearTimeout(t)
    }
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), phase === 'run' ? 3000 : 2000)
    return () => clearInterval(t)
  }, [phase, load, final, pub]) // eslint-disable-line react-hooks/exhaustive-deps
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
        {phase === 'run' && <FxToggle />}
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
        {b.pick && <li>問題の種類を選ぼう。むずかしい種類ほど高得点！ 4択は1回だけ（まちがえると8秒お休み）、計算・スペルは直してもう一度。「別の問題にする」で飛ばせます。</li>}
        {b.bonus?.ch && <li>分野の倍率：むずかしい種類ほど点数に倍率がかかります。</li>}
        {b.bonus?.speed && <li>スピード：早く正解するほどボーナス（最大で点数の半分）。</li>}
        {b.bonus?.streak && <li>連続正解：3連続で +5、5連続で +10（まちがえる・飛ばすとリセット）。</li>}
        {b.bonus?.last && <li>ラスト1分は得点2倍！</li>}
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

export function Play({ b, range, pool, myTeam, onWrong, onMiss }: { b: B; range: Word[]; pool: Word[]; myTeam: number; onWrong: (id: number) => void; onMiss: (m: { q: string; a: string; mine?: string }) => void }) {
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
  // 生徒が問題の種類を選ぶ（SQLアプリのクイズバトルの形）
  const pickMode = !!b.pick
  const kindsCanPick = pickableKinds(b)
  const [kind, setKind] = useState<BattleKind | undefined>(() => (pickMode ? kindsCanPick[0] : undefined))
  const [q, setQ] = useState<BQuestion>(() => next(pickMode ? kindsCanPick[0] : undefined))
  const [chosen, setChosen] = useState<string | null>(null)
  const shownAt = useRef(Date.now())
  // 待っている間に別の問題へ移ったら、前の問題の「次へ」「直してもう一度」は無視する
  const curKey = useRef(q.key)
  curKey.current = q.key
  const [retry, setRetry] = useState(0)
  const [waitUntil, setWaitUntil] = useState(0)
  const [score, setScore] = useState(() => b.players.find((p) => p.me)?.score ?? 0)
  const [streak, setStreak] = useState(0)
  const [pop, setPop] = useState<{ n: number; text: string; lucky?: boolean } | null>(null)
  const answered = chosen != null
  const left = msLeft(b)

  const goNext = useCallback(
    (k?: BattleKind) => {
      setChosen(null)
      setWaitUntil(0)
      setQ(next(pickMode ? (k ?? kind) : undefined))
      shownAt.current = Date.now()
    },
    [next, pickMode, kind],
  )
  /** 飛ばす（点は減らない。連続正解は 0 に） */
  const skip = (k?: BattleKind) => {
    const ms = Date.now() - shownAt.current
    if (chosen == null && ms > 1200) {
      void sendAnswer(b.id, q.kind, false, questionText(q), { ms, skip: true })
      setStreak(0)
    }
    goNext(k)
  }

  const [shields, setShields] = useState(() => b.players.find((p) => p.me)?.shields ?? 0)
  const answer = (value: string, correct: boolean) => {
    if (answered) return
    setChosen(value)
    const shielded = !correct && b.fun !== false && shields > 0
    // 点数はサーバーが決める（ラッキー・ラストチャンス・ハンデ・ボーナスがあるため）。表示は返事が来てから
    const qa = questionText(q)
    if (!correct) onMiss({ ...qa, mine: value })
    void sendAnswer(b.id, q.kind, correct, qa, { ms: Date.now() - shownAt.current, ans: value }).then((r) => {
      if (!r) return
      setShields(r.shields ?? 0)
      if (r.add) setScore((x) => x + r.add)
      const tags = [r.lucky && 'ラッキー！×2', r.last && (b.bonus?.last ? 'ラスト1分×2' : 'ラストチャンス×2'), r.shield_got && 'シールドGET', r.shield_used && 'シールドで守った！', r.weak && '弱点×2', r.hero && 'ヒーロー×3！', r.sealed && '封印中！ 点が入らない'].filter(Boolean)
      if (r.add || tags.length) setPop({ n: Date.now(), text: `${r.add ? `+${r.add}` : ''}${popStreak(b, r, correct)}${chips(r)}${tags.length ? `\n${tags.join(' ')}` : ''}`, lucky: !!r.lucky })
    })
    const k0 = q.key
    const onSame = (f: () => void) => () => {
      if (curKey.current === k0) f()
    }
    if (correct) {
      setStreak((s) => s + 1)
      setTimeout(onSame(() => goNext()), 450)
    } else if (pickMode && isInputKind(q.kind)) {
      // 入力の問題：直してもう一度（答えは見せない）
      if (!shielded) setStreak(0)
      if (q.word) {
        record(q.word.id, false)
        onWrong(q.word.id)
      }
      setTimeout(
        onSame(() => {
          setChosen(null)
          setRetry((x) => x + 1)
        }),
        900,
      )
    } else if (pickMode) {
      // 4択：1回だけ。まちがえたら正解を見せて 8 秒お休み
      if (!shielded) setStreak(0)
      if (q.word) {
        record(q.word.id, false)
        onWrong(q.word.id)
      }
      setWaitUntil(Date.now() + WRONG_WAIT_MS)
      setTimeout(onSame(() => goNext()), WRONG_WAIT_MS)
    } else {
      if (!shielded) setStreak(0)
      if (q.word) {
        record(q.word.id, false) // まちがえた単語は「苦手」に入る
        onWrong(q.word.id)
      }
      setTimeout(onSame(() => goNext()), (shielded ? 300 : PENALTY_MS) + (q.proof ? 2600 : q.geo || q.unitq || q.mathq ? 1400 : 400))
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
  const fx = useRivalFx(b, myTeam)
  // ボス戦の封印・ヒーロー指名
  const sealedNow = b.raid?.seal && b.raid.seal.until > serverNow(b) ? b.raid.seal.k : null
  const meId = b.players.find((p) => p.me)?.user_id
  const heroMe = !!(b.raid?.hero && b.raid.hero.u === meId && b.raid.hero.until > serverNow(b))

  return (
    <div className="battle-play solve">
      <RivalToast fx={fx} />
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
            {b.mode === 'team' && myTeam >= 0 ? teamName(myTeam) : 'あなた'}は いま <b>{pl[mine]}位</b>（{ranks.length}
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
      {pickMode && kindsCanPick.length > 0 && (
        <div className="kind-pick" role="tablist" aria-label="問題の種類">
          {kindsCanPick.map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={kind === k}
              className={`${kind === k ? 'on' : ''} ${b.mode === 'raid' && b.raid?.weak === k ? 'weak' : ''} ${sealedNow === k ? 'sealed' : ''}`}
              disabled={waitUntil > Date.now()}
              onClick={() => {
                if (kind === k) return
                setKind(k)
                skip(k)
              }}
            >
              <b>{KIND_INFO[k].label}</b>
              <small>
                {KIND_INFO[k].pts}点{b.bonus?.ch && kindMul(k) > 1 ? ` ×${kindMul(k)}` : ''}
                {b.mode === 'raid' && b.raid?.weak === k ? ' 弱点×2' : ''}
                {sealedNow === k ? ' 封印' : ''}
              </small>
            </button>
          ))}
        </div>
      )}
      {b.mode === 'raid' && b.raid?.weak === q.kind && <div className="weak-now">弱点の問題！ ダメージ2倍</div>}
      {sealedNow === q.kind && <div className="seal-now">この種類は封印中！ 答えても点が入りません{pickMode ? '（別の種類を選ぼう）' : ''}</div>}
      {heroMe && <div className="hero-now">あなたがヒーローに指名された！ 次の正解はダメージ3倍</div>}
      {waitUntil > Date.now() && <div className="wrong-wait">ざんねん！ 次の問題まで {Math.ceil((waitUntil - Date.now()) / 1000)}秒</div>}
      <BattleQuestion key={`${q.key}-${retry}`} q={q} chosen={chosen} onAnswer={answer} retry={pickMode && isInputKind(q.kind)} />
      {pickMode && chosen == null && (
        <button className="ghost skip-btn" onClick={() => skip()}>
          別の問題にする <small className="fine">（点数は減りません）</small>
        </button>
      )}
      <FeedList b={b} max={2} />
    </div>
  )
}

function BattleQuestion({ q, chosen, onAnswer, retry }: { q: BQuestion; chosen: string | null; onAnswer: (v: string, ok: boolean) => void; retry?: boolean }) {
  if (q.calc) return <CalcQuestion q={q} chosen={chosen} onAnswer={onAnswer} retry={retry} />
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
  return <WordQuestion q={q} chosen={chosen} onAnswer={onAnswer} retry={retry} />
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

function CalcQuestion({ q, chosen, onAnswer, retry }: { q: BQuestion; chosen: string | null; onAnswer: (v: string, ok: boolean) => void; retry?: boolean }) {
  const [val, setVal] = useState('')
  const answered = chosen != null
  const right = answered && parseAnswer(val) === q.calc!.answer
  return (
    <div className="question battle-q">
      <div className="kind-tag">
        {KIND_INFO[q.kind].label} <span>{KIND_INFO[q.kind].pts}点</span>
      </div>
      <CalcPrompt q={q.calc!} val={val} shown={answered ? (right ? 'right' : 'wrong') : null} hideNote />
      {answered && !right && (retry ? <p className="answer-line retry">ちがいます。直してもう一度（「別の問題にする」もできます）</p> : <p className="answer-line">正解：<b>{q.calc!.answer}</b></p>)}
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

function WordQuestion({ q, chosen, onAnswer, retry }: { q: BQuestion; chosen: string | null; onAnswer: (v: string, ok: boolean) => void; retry?: boolean }) {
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
          {answered && normalize(val) !== normalize(w.word) &&
            (retry ? (
              <p className="answer-line retry">ちがいます。直してもう一度（「別の問題にする」もできます）</p>
            ) : (
              <p className="answer-line" lang="en">
                正解：<b>{w.word}</b>
              </p>
            ))}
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

function Result({ b, final, byId, wrongIds, missed, onPractice }: { b: B; final: boolean; byId: Map<number, Word>; wrongIds: number[]; missed: { q: string; a: string; mine?: string }[]; onPractice: (ids: number[]) => void }) {
  const me = b.players.find((p) => p.me)
  const ranks = ranking(b)
  const pl = places(ranks)
  const mine = ranks.findIndex((r) => (b.mode === 'team' ? r.team === me?.team : r.me))

  const review = missed.length > 0 && b.subject !== 'english' && (
    <section className="b-wrong">
      <h3>振り返り：まちがえた問題（{missed.length}問）</h3>
      <p className="fine">自分の答えとお手本を見比べよう。</p>
      <ul>
        {missed.slice(0, 30).map((m) => (
          <li key={m.q}>
            {m.q}
            <br />
            {m.mine && (
              <>
                <span className="rv-mine">あなたの答え：{m.mine}</span>
                <br />
              </>
            )}
            <b className="rv-model">お手本：{m.a}</b>
          </li>
        ))}
      </ul>
    </section>
  )
  if (!isPublished(b))
    return (
      <div className="battle-result">
        <div className="result-wait">
          <Trophy size={36} />
          <b>おつかれさま！</b>
          <p>結果発表を待っています。先生の画面を見てね。</p>
          {me && (
            <p className="fine">
              あなたの点数 {me.score}点 ・ 正解 {me.correct}/{me.answered}問 ・ 最高 {me.best_streak}連続
            </p>
          )}
        </div>
        {review}
      </div>
    )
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
      {review}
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


/** 連続正解の表示（ボーナスの連続正解は 3・5 連続から、そうでなければ 3 の倍数ごと） */
function popStreak(b: B, r: AnswerResult, correct: boolean) {
  if (!correct || r.streak < 3) return ''
  if (b.bonus?.streak || r.streak % 3 === 0) return `  ${r.streak}連続！`
  return ''
}
/** 点の内訳（ボーナスがあるとき）：分野 ×1.2　スピード +6　3連続 +5 */
function chips(r: AnswerResult) {
  const xs = [r.mul && r.mul > 1 ? `分野×${r.mul}` : '', r.speed ? `スピード +${r.speed}` : '', r.sb ? `${r.streak}連続 +${r.sb}` : ''].filter(Boolean)
  return xs.length ? `\n${xs.join('　')}` : ''
}

/**
 * ドキドキの演出（SQLアプリのバトルと同じ）：抜かれた・逆転・猛攻・迫ってきた。
 * 前に聞いた順位と比べて出す。最後の1分で順位がひみつのときは出さない
 */
const CLOSE_GAP = { team: 10, solo: 30 }
const SURGE = { team: 15, solo: 60 }
function useRivalFx(b: B, myTeam: number) {
  const [fx, setFx] = useState<{ key: number; text: string; tone?: string } | null>(null)
  const prev = useRef<{ at: string; list: { key: string; name: string; score: number; me: boolean }[]; last: boolean } | null>(null)
  const closeShown = useRef<Record<string, number>>({})
  const lastShown = useRef(0)
  const stamp = `${b.id}:${b.now}`
  useEffect(() => {
    if (b.mode === 'raid') return
    // 問題のじゃまにならないように：画面の上に小さく出す。続けて出すのは8秒あけてから（オフにもできる）
    const show = (text: string, tone?: string, force = false) => {
      if (fxOff()) return
      const t = Date.now()
      if (!force && t - lastShown.current < 8000) return
      lastShown.current = t
      setFx({ key: t + Math.random(), text, tone })
    }
    const lastOn = isLastChance(b) && !!b.bonus?.last
    const list = isHiddenNow(b)
      ? null
      : ranking(b).map((r) => ({ key: r.key, name: r.name, score: r.score, me: b.mode === 'team' ? r.team === myTeam : !!r.me }))
    const p = prev.current
    prev.current = { at: stamp, list: list ?? [], last: lastOn }
    if (!p) return
    if (lastOn && !p.last) {
      if (!fxOff()) sfx.lastMinute()
      return show('ラスト1分！ 得点2倍！', 'hot', true)
    }
    if (!list || !p.list.length) return
    const me = list.find((x) => x.me)
    const meBefore = p.list.find((x) => x.me)
    if (!me || !meBefore) return
    const before = (k: string) => p.list.find((x) => x.key === k)?.score ?? 0
    const rank = (l: typeof list, k: string) => 1 + l.filter((x) => x.score > (l.find((y) => y.key === k)?.score ?? 0)).length
    const was = rank(p.list, me.key)
    const is = rank(list, me.key)
    const team = b.mode === 'team'
    const passer = list.find((x) => !x.me && x.score > me.score && before(x.key) <= meBefore.score)
    if (is > was && passer) {
      return show(`${passer.name}に抜かれた！`, 'danger')
    }
    if (is < was && is === 1) {
      return show('逆転！ トップに立った！', 'good', true)
    }
    if (team) {
      const surge = list.find((x) => !x.me && x.score - before(x.key) >= SURGE.team)
      if (surge) return show(`${surge.name}の猛攻！`, 'hot')
    }
    const gap = team ? CLOSE_GAP.team : CLOSE_GAP.solo
    const close = list.find((x) => !x.me && x.score < me.score && me.score - x.score <= gap && x.score > before(x.key))
    const now = Date.now()
    if (close && now - (closeShown.current[close.key] ?? 0) > 20000) {
      closeShown.current[close.key] = now
      show(`⚠ ${close.name}が迫ってきた！`, 'hot')
    }
  }, [stamp]) // eslint-disable-line react-hooks/exhaustive-deps
  return fx
}

/** 演出（抜かれた・逆転など）をオフにしているか（この端末に保存） */
const FX_KEY = 'battle-fx-off'
function fxOff() {
  try {
    return localStorage.getItem(FX_KEY) === '1'
  } catch {
    return false
  }
}
/** 画面の上の小さな知らせ（問題にかぶらない・押せる場所をふさがない） */
function RivalToast({ fx }: { fx: { key: number; text: string; tone?: string } | null }) {
  const [show, setShow] = useState(fx)
  useEffect(() => {
    if (!fx) return
    setShow(fx)
    const t = setTimeout(() => setShow(null), 1600)
    return () => clearTimeout(t)
  }, [fx])
  if (!show) return null
  return (
    <div key={show.key} className={`rival-toast ${show.tone ?? ''}`} role="status">
      {show.text}
    </div>
  )
}
/** 演出のオン・オフ */
export function FxToggle() {
  const [off, setOff] = useState(fxOff)
  return (
    <button
      className="ghost small fx-toggle"
      onClick={() => {
        try {
          localStorage.setItem(FX_KEY, off ? '0' : '1')
        } catch {
          /* ignore */
        }
        setOff(!off)
      }}
    >
      演出：{off ? 'オフ' : 'オン'}
    </button>
  )
}
