import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState } from 'react'
import { Home, type StartOptions } from './components/Home'
import { Admin } from './components/Admin'
import { News } from './components/News'
import { hasUnread } from './changelog'
import { Login, WaitApproval } from './components/Login'
import { ChangePassword } from './components/ChangePassword'
import { Quiz } from './components/Quiz'
import { Result } from './components/Result'
import { WordList } from './components/WordList'
import { Battle } from './components/Battle'
import { MathHome } from './components/MathHome'
import { SocialHome } from './components/SocialHome'
import { RoomPage } from './components/RoomPage'
import { HomeworkCard } from './components/Homework'
import { DailyCard } from './components/Daily'
import './subjects/math'
import './subjects/social'
import './subjects/world'
import './subjects/science'
import './subjects/japanese'
import './subjects/iimawashi'
import { UnitsHome } from './components/UnitQuiz'
import { Records } from './components/Records'
import { type Assignment, logActivity, setCurrentAssignment, flushActivity, SUBJECT_NAME } from './activity'
import type { GeoKind, RegionKey } from './social/geo'
import { AvatarPage } from './components/AvatarPage'
import { loadProfile, useProfile } from './avatar/profile'
import { loadFixedNames } from './names'
import { BattleHost } from './components/BattleHost'
import { loadWords } from './data'
import { resetAll, sync } from './progress'
import { setVocab, shuffle, supports } from './quiz'
import { setSettings, useSettings } from './settings'
import { SaveAudio } from './components/SaveAudio'
import { availableVoices, clearAudioCache, playWord } from './speech'
import { displayName, fixedName, loginName } from './account'
import { supabase } from './supabase'
import type { Answer, Mode, Question, Word } from './types'
import { ArrowLeft, Bell, Settings } from './icons'
import { HomeHub } from './components/HomeHub'
import { TabBar, type Tab } from './components/TabBar'
import { TrophyPage } from './components/TrophyPage'
import { useCurrentBattle } from './useCurrentBattle'
import { useStudying } from './focus'

/** 端末に保存されているログイン（Supabase が保存したもの）。電波がないときの起動用 */
function savedSession(): Session | null {
  try {
    const ref = new URL(import.meta.env.VITE_SUPABASE_URL as string).hostname.split('.')[0]
    const s = JSON.parse(localStorage.getItem(`sb-${ref}-auth-token`) ?? 'null') as Session | null
    return s?.refresh_token && s.user ? s : null
  } catch {
    return null
  }
}

/** ブラウザに「このサイトの保存データを勝手に消さないで」と頼む（対応ブラウザのみ） */
async function keepStorage() {
  try {
    await navigator.storage?.persist?.()
  } catch {
    /* ignore */
  }
}

type MemberState = { allowed: boolean; admin: boolean }
const MEMBER_KEY = 'member-cache'
function readMemberCache(uid: string): MemberState | null {
  try {
    const c = JSON.parse(localStorage.getItem(MEMBER_KEY) ?? 'null') as (MemberState & { uid: string }) | null
    return c?.uid === uid ? { allowed: c.allowed, admin: c.admin } : null
  } catch {
    return null
  }
}
function writeMemberCache(uid: string, m: MemberState) {
  try {
    localStorage.setItem(MEMBER_KEY, JSON.stringify({ uid, ...m }))
  } catch {
    /* ignore */
  }
}

type View =
  | { kind: 'home' }
  | { kind: 'quiz'; questions: Question[]; mode: Mode | 'mix' }
  | { kind: 'result'; answers: Answer[]; mode: Mode | 'mix' }
  | { kind: 'list'; round: number }
  | { kind: 'settings' }
  | { kind: 'admin' }
  | { kind: 'news' }
  | { kind: 'battle'; id: string }
  | { kind: 'battleHost' }
  | { kind: 'me' }
  | { kind: 'room' }
  | { kind: 'records' }
  | { kind: 'practice' }
  | { kind: 'trophy' }

const ALL_MODES: Mode[] = ['en2ja', 'ja2en', 'cloze', 'order', 'spell', 'forms']

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(!supabase)
  const [words, setWords] = useState<Word[] | null>(null)
  const [error, setError] = useState('')
  const [view, setView] = useState<View>({ kind: 'home' })
  type Sub = 'english' | 'math' | 'social' | 'science' | 'japanese'
  const [subject, setSubjectState] = useState<Sub>(() => {
    const v = localStorage.getItem('home-subject')
    return v === 'math' || v === 'social' || v === 'science' || v === 'japanese' ? v : 'english'
  })
  const setSubject = (s: Sub) => {
    setSubjectState(s)
    try {
      localStorage.setItem('home-subject', s)
    } catch {
      /* ignore */
    }
  }
  const settings = useSettings()

  useEffect(() => {
    if (!supabase) return
    const sb = supabase
    // 電波が弱いとログインの更新に時間がかかるので、3秒待っても終わらなければ保存済みのログインで先に開く
    const timer = setTimeout(() => {
      const saved = savedSession()
      if (saved) {
        setSession((cur) => cur ?? saved)
        setAuthReady(true)
      }
    }, 3000)
    sb.auth.getSession().then(({ data }) => {
      clearTimeout(timer)
      // 電波がなく、ログインの更新ができなかっただけなら、保存済みのログインで続ける（ログイン画面を出さない）
      setSession(data.session ?? savedSession())
      setAuthReady(true)
    })
    const { data } = sb.auth.onAuthStateChange((e, s) => {
      // 通信の失敗でログインが外れたように見えても、保存済みのログインがあれば保つ（本当のログアウト時だけ外す）
      setSession(s ?? (e === 'SIGNED_OUT' ? null : savedSession()))
      if (s) void keepStorage()
    })
    // 電波が戻ったらログインを更新し、学習記録を同期する
    const online = () => void sb.auth.refreshSession().then(() => sync())
    window.addEventListener('online', online)
    return () => {
      clearTimeout(timer)
      data.subscription.unsubscribe()
      window.removeEventListener('online', online)
    }
  }, [])

  // メンバー（許可リストに入っている）か・講師か。まだなら登録を申請する（受付中なら自動承認）
  const [member, setMember] = useState<{
    allowed: boolean
    admin: boolean
  } | null>(null)
  const [recheck, setRecheck] = useState(0)
  const uid = session?.user.id
  useEffect(() => {
    if (!supabase || !uid) return setMember(null)
    const sb = supabase
    let alive = true
    // 前回の確認結果があれば、まずそれで開く（電波が弱くても待たせない）。確認できたら更新
    const cached = readMemberCache(uid)
    if (cached?.allowed) setMember(cached)
    void (async () => {
      const r = await sb.rpc('is_allowed')
      if (r.error && cached) return // 確認できなかったら前回の結果のまま
      let allowed = r.error ? true : !!r.data // 確認できないときは通す（データ自体は RLS で守られている）
      if (!allowed) {
        const j = await sb.rpc('request_join')
        allowed = j.data === 'approved'
      }
      const a = await sb.rpc('is_admin')
      const m = { allowed, admin: !a.error && !!a.data }
      if (!r.error) writeMemberCache(uid, m)
      if (alive) setMember(m)
    })()
    return () => {
      alive = false
    }
  }, [uid, recheck])

  // お知らせの未読（ベルの赤い点）。講師かどうかが分かってから判定
  const [unread, setUnread] = useState(false)
  useEffect(() => setUnread(hasUnread(!!member?.admin)), [member?.admin])

  // 講師ボタンの数字（承認待ち＋未対応の修正リクエスト）
  const [teacherBadge, setTeacherBadge] = useState(0)
  const [badgeTick, setBadgeTick] = useState(0)
  useEffect(() => {
    if (!supabase || !member?.admin) return
    const sb = supabase
    let alive = true
    const count = async () => {
      const [r, p] = await Promise.all([sb.rpc('admin_list_requests'), sb.rpc('admin_list_reports', { p_status: 'open' })])
      const n = ((r.data as { status: string }[] | null) ?? []).filter((x) => x.status === 'pending').length + ((p.data as unknown[] | null) ?? []).length
      if (alive) setTeacherBadge(n)
    }
    void count()
    const t = setInterval(() => document.visibilityState === 'visible' && void count(), 60000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [member?.admin, badgeTick])

  useProfile()
  const canLoad = !supabase || (!!session && !!member?.allowed)
  useEffect(() => {
    if (canLoad && supabase) void loadProfile()
  }, [canLoad])
  // 先生が決めた名前（読み込めたら画面を描き直す）
  const [, setNamesTick] = useState(0)
  useEffect(() => {
    if (canLoad) void loadFixedNames().then(() => setNamesTick((n) => n + 1))
  }, [canLoad])
  useEffect(() => {
    if (!canLoad) return
    loadWords()
      .then((ws) => (setVocab(ws), setWords(ws)))
      .catch((e) => setError(String(e?.message ?? e)))
    void sync()
  }, [canLoad])

  const byId = useMemo(() => new Map((words ?? []).map((w) => [w.id, w])), [words])

  const logEnglish = (answers: Answer[], mode: string) => {
    if (!answers.length) return
    logActivity(
      'english',
      mode,
      answers.filter((a) => a.correct).length,
      answers.length,
      answers.reduce((t, a) => t + a.ms, 0),
    )
  }
  // 宿題をタップしたとき
  const [launch, setLaunch] = useState<{
    calc?: string
    regions?: RegionKey[]
    kinds?: GeoKind[]
    unit?: string
    n: number
  } | null>(null)
  const launchHomework = (a: Assignment) => {
    setCurrentAssignment(a.id)
    const sp = a.spec
    if (a.subject === 'english' && words) {
      const ids = words.filter((w) => w.round === sp.round).map((w) => w.id)
      start({ mode: (sp.mode as Mode) ?? 'en2ja', ids })
      return
    }
    if (a.subject === 'math' || a.subject === 'social' || a.subject === 'science' || a.subject === 'japanese') {
      setSubject(a.subject)
      setLaunch({
        calc: sp.calc,
        regions: sp.regions as RegionKey[],
        kinds: sp.kinds as GeoKind[],
        unit: sp.unit,
        n: Date.now(),
      })
    }
  }
  useEffect(() => {
    if (canLoad) void flushActivity()
  }, [canLoad])

  const start = ({ mode, ids }: StartOptions) => {
    const ws = shuffle(ids.map((id) => byId.get(id)!).filter(Boolean)).slice(0, settings.count)
    const questions = ws.map((w) => {
      if (mode !== 'mix') return { word: w, mode }
      const ok = ALL_MODES.filter((m) => supports(w, m) && m !== 'forms')
      return {
        word: w,
        mode: ok[Math.floor(Math.random() * ok.length)] ?? 'en2ja',
      }
    })
    if (questions.length) setView({ kind: 'quiz', questions, mode })
  }

  const current = useCurrentBattle(canLoad)
  const studying = useStudying()
  const TAB_OF: Partial<Record<View['kind'], Tab | null>> = {
    home: 'home',
    practice: 'practice',
    trophy: 'trophy',
    me: 'me',
    room: 'battle',
    news: null,
    settings: null,
    list: null,
  }
  const tab = TAB_OF[view.kind]

  if (!authReady) return <div className="center">読み込み中…</div>
  if (supabase && !session) return <Login />
  if (supabase && !member) return <div className="center">読み込み中…</div>
  if (supabase && session && member && !member.allowed) return <WaitApproval email={session.user.email ?? ''} onApproved={() => setRecheck((n) => n + 1)} />

  return (
    <div className="app">
      {view.kind !== 'quiz' && view.kind !== 'battle' && view.kind !== 'battleHost' && !studying && (
        <header className="topbar">
          <button className="brand" onClick={() => setView({ kind: 'home' })}>
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width={28} height={28} />
            学習アプリ
          </button>
          {member?.admin && (
            <button className="ghost teacher-btn" onClick={() => setView({ kind: 'admin' })}>
              講師
              {teacherBadge > 0 && <span className="count-badge">{teacherBadge}</span>}
            </button>
          )}
          <button
            className={`ghost news-btn ${member?.admin ? '' : 'solo'}`}
            onClick={() => (setView({ kind: 'news' }), setUnread(false))}
            aria-label="お知らせ"
          >
            <Bell />
            {unread && <span className="dot" />}
          </button>
          <button className="ghost" onClick={() => setView({ kind: 'settings' })} aria-label="設定">
            <Settings />
          </button>
        </header>
      )}
      <main>
        {error && <p className="error">単語データを読み込めませんでした：{error}</p>}
        {!words && !error && <div className="center">単語データを読み込み中…</div>}
        {view.kind === 'home' && (
          <HomeHub
            name={displayName(session?.user.email) || 'ゲスト'}
            battle={current}
            onBattle={(id) => setView({ kind: 'battle', id })}
            onUnit={(sj, unit) => {
              if (sj === 'math' || sj === 'social' || sj === 'science' || sj === 'japanese') setSubject(sj)
              setLaunch({ unit, n: Date.now() })
              setView({ kind: 'practice' })
            }}
            onHomework={(a) => {
              launchHomework(a)
              if (a.subject !== 'english') setView({ kind: 'practice' })
            }}
            onSubject={(sj) => {
              if (sj === 'english' || sj === 'math' || sj === 'social' || sj === 'science' || sj === 'japanese') setSubject(sj)
              setView({ kind: 'practice' })
            }}
            onTrophy={() => setView({ kind: 'trophy' })}
            onMe={() => setView({ kind: 'me' })}
          />
        )}
        {view.kind === 'home' && <DailyCard words={words} />}
        {view.kind === 'trophy' && <TrophyPage />}
        {words && view.kind === 'records' && <Records words={words} onBack={() => setView({ kind: 'admin' })} />}
        {words && view.kind === 'room' && <RoomPage words={words} onOpen={(id) => setView({ kind: 'battle', id })} onBack={() => setView({ kind: 'home' })} />}
        {view.kind === 'practice' && (
          <div className={`practice ${studying ? 'focus' : ''}`}>
            {!studying && (
              <nav className="subject-rail" aria-label="教科">
                {(['english', 'math', 'social', 'science', 'japanese'] as const).map((sub) => (
                  <button
                    key={sub}
                    className={`rail-btn s-${sub} ${subject === sub ? 'on' : ''}`}
                    aria-current={subject === sub ? 'true' : undefined}
                    onClick={() => setSubject(sub)}
                  >
                    <span className="rail-icon">{SUBJECT_NAME[sub][0]}</span>
                    {SUBJECT_NAME[sub]}
                  </button>
                ))}
              </nav>
            )}
            <div className="practice-main">
              {supabase && <HomeworkCard onLaunch={launchHomework} />}
              {subject === 'math' && <MathHome launch={launch?.calc || launch?.unit ? launch : null} onLaunched={() => setLaunch(null)} />}
              {subject === 'science' && (
                <UnitsHome
                  subject="science"
                  intro="教科書（啓林館「未来へひろがるサイエンス」）の章ごとの一問一答。単元を選ぶと10問、「まぜる」で複数の単元をまぜられます。"
                  launch={launch?.unit ? launch : null}
                  onLaunched={() => setLaunch(null)}
                />
              )}
              {subject === 'japanese' && (
                <UnitsHome
                  subject="japanese"
                  intro="教科書（光村図書「国語」）の文法・漢字・言葉・古典の一問一答と、発展の「難しい言い回し」。単元を選ぶと10問。"
                  launch={launch?.unit ? launch : null}
                  onLaunched={() => setLaunch(null)}
                />
              )}
              {subject === 'social' && <SocialHome launch={launch?.regions?.length || launch?.unit ? launch : null} onLaunched={() => setLaunch(null)} />}
              {words && subject === 'english' && <Home words={words} onStart={start} onList={(round) => setView({ kind: 'list', round })} />}
            </div>
          </div>
        )}
        {words && view.kind === 'battle' && (
          <Battle id={view.id} words={words} onExit={() => setView({ kind: 'home' })} onPractice={(ids) => start({ mode: 'en2ja', ids })} />
        )}
        {words && view.kind === 'battleHost' && <BattleHost words={words} onBack={() => setView({ kind: 'admin' })} />}
        {words && view.kind === 'quiz' && (
          <Quiz
            questions={view.questions}
            pool={words}
            onFinish={(answers) => {
              logEnglish(answers, view.mode)
              setView({ kind: 'result', answers, mode: view.mode })
            }}
            onQuit={(answers) => {
              logEnglish(answers, view.mode)
              setView(answers.length ? { kind: 'result', answers, mode: view.mode } : { kind: 'home' })
            }}
          />
        )}
        {view.kind === 'result' && (
          <Result answers={view.answers} onHome={() => setView({ kind: 'home' })} onAgainWrong={(ids) => start({ mode: view.mode, ids })} />
        )}
        {words && view.kind === 'list' && <WordList words={words} round={view.round} onBack={() => setView({ kind: 'home' })} />}
        {view.kind === 'me' && <AvatarPage words={words} onBack={() => setView({ kind: 'home' })} />}
        {view.kind === 'news' && <News admin={!!member?.admin} onBack={() => setView({ kind: 'home' })} />}
        {view.kind === 'admin' && session && (
          <Admin
            me={session.user.email ?? ''}
            words={words}
            onBattle={() => setView({ kind: 'battleHost' })}
            onRecords={() => setView({ kind: 'records' })}
            onBack={() => (setView({ kind: 'home' }), setBadgeTick((n) => n + 1))}
          />
        )}
        {view.kind === 'settings' && (
          <div className="settings">
            <h2>設定</h2>
            <label className="toggle">
              <input type="checkbox" checked={settings.autoSpeak} onChange={(e) => setSettings({ autoSpeak: e.target.checked })} />
              発音を自動で再生する
            </label>
            <label className="toggle">
              <input type="checkbox" checked={settings.readJa} onChange={(e) => setSettings({ readJa: e.target.checked })} />
              英語のあとに日本語（意味・和訳）も読む
            </label>
            <label className="toggle">
              <input type="checkbox" checked={settings.autoNext} onChange={(e) => setSettings({ autoNext: e.target.checked })} />
              正解したら自動で次の問題へ進む（クイズ画面のスイッチでも切り替えられます）
            </label>
            {settings.autoNext && (
              <div className="voice-pick">
                <span>次へ進むまでの時間（読み上げがあるときは、聞き終わってから）</span>
                <div className="seg">
                  {(
                    [
                      ['fast', '速い'],
                      ['normal', 'ふつう'],
                      ['slow', 'ゆっくり'],
                    ] as const
                  ).map(([k, label]) => (
                    <button key={k} className={settings.autoNextSpeed === k ? 'on' : ''} onClick={() => setSettings({ autoNextSpeed: k })}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="voice-pick">
              <span>声</span>
              <div className="seg">
                {availableVoices().map((v) => (
                  <button
                    key={v.key}
                    className={settings.voice === v.key ? 'on' : ''}
                    onClick={() => {
                      setSettings({ voice: v.key })
                      const sample = words?.find((w) => w.id === 2)
                      if (sample) void playWord(sample)
                    }}
                  >
                    {v.label}
                    {!v.ready && '（準備中）'}
                  </button>
                ))}
              </div>
              <p className="fine">準備中の声は、端末の標準の読み上げで代用します。</p>
            </div>
            {words && (
              <div className="save-all">
                <span>音声の保存</span>
                <p className="fine">Wi-Fi のときに保存しておくと、どの単語もすぐに鳴り、電波がなくても使えます（いま選んでいる声のみ）。</p>
                <SaveAudio key={settings.voice} list={words} label="全単語の音声を保存" detail />
              </div>
            )}
            <label>
              4択の制限時間
              <select value={settings.timeLimit} onChange={(e) => setSettings({ timeLimit: Number(e.target.value) })}>
                <option value={0}>なし</option>
                {[2, 3, 4, 5, 8].map((s) => (
                  <option key={s} value={s}>
                    {s}秒
                  </option>
                ))}
              </select>
            </label>
            <label>
              これより遅い正解は「うろ覚え」扱い
              <select value={settings.slowSec} onChange={(e) => setSettings({ slowSec: Number(e.target.value) })}>
                {[3, 5, 8, 15].map((s) => (
                  <option key={s} value={s}>
                    {s}秒
                  </option>
                ))}
              </select>
            </label>
            {session && <ChangePassword />}
            {member?.admin && (
              <button className="ghost" onClick={() => setView({ kind: 'admin' })}>
                講師用ページ
              </button>
            )}
            {session && (
              <p className="fine">
                ログイン中：{loginName(session.user.email)}
                {fixedName(session.user.email) ? `（表示名：${fixedName(session.user.email)}）` : ''}
                <button className="link" onClick={() => supabase?.auth.signOut()}>
                  ログアウト
                </button>
              </p>
            )}
            <button className="ghost" onClick={() => void clearAudioCache().then(() => window.alert('端末に保存した音声を消去しました'))}>
              保存した音声を消去
            </button>
            <button
              className="danger"
              onClick={() => {
                if (window.confirm('学習記録をすべて消去します。よろしいですか？')) resetAll()
              }}
            >
              学習記録をリセット
            </button>
            <button className="ghost" onClick={() => setView({ kind: 'home' })}>
              <ArrowLeft size={18} /> 戻る
            </button>
          </div>
        )}
      </main>
      {tab !== undefined && !studying && (
        <TabBar
          tab={tab}
          live={!!current}
          onTab={(t) => {
            if (t === 'battle') return setView(current ? { kind: 'battle', id: current.id } : { kind: 'room' })
            setView({ kind: t })
          }}
        />
      )}
    </div>
  )
}
