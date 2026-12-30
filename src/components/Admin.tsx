import { useCallback, useEffect, useState } from 'react'
import { displayName, isNickAccount, loginName, toAuthEmail } from '../account'
import { loadFixedNames } from '../names'
import { supabase } from '../supabase'
import type { Word } from '../types'
import { AdminReports } from './AdminReports'
import { AdminScores } from './AdminScores'
import { TodayUnitPanel } from './TodayUnitPanel'
import { ArrowLeft, ChevronRight, ClipboardList, Play, Square, Swords } from '../icons'

type Request = { email: string; status: 'pending' | 'rejected'; created_at: string }
type Member = { email: string; note: string | null; is_admin: boolean; created_at: string; last_sign_in_at: string | null; registered: boolean; display_name?: string | null }

const day = (s: string | null) => (s ? new Date(s).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' }) : '')
const time = (s: string) => new Date(s).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

/** 紛らわしい文字を使わない仮パスワード */
function tempPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789'
  return Array.from(crypto.getRandomValues(new Uint32Array(8)), (n) => chars[n % chars.length]).join('')
}

async function copy(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
    window.alert(done)
  } catch {
    window.prompt('コピーして使ってください', text)
  }
}

/**
 * 講師用ページ（講師＝管理者だけが開ける）
 * - 新規登録の受付：受付中は登録した生徒を自動承認。停止中は「承認待ち」に入り、ここで手動承認
 * - メンバーの一覧・仮パスワード・利用停止
 */
export function Admin({ me, words, onBack, onBattle, onRecords }: { me: string; words: Word[] | null; onBack: () => void; onBattle: () => void; onRecords: () => void }) {
  const [open, setOpen] = useState<boolean | null>(null)
  const [requests, setRequests] = useState<Request[] | null>(null)
  const [members, setMembers] = useState<Member[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [newNote, setNewNote] = useState('')
  const [showMembers, setShowMembers] = useState(false)
  // 名前を決めている生徒（メールアドレス）と、入力中の名前
  const [naming, setNaming] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')

  const load = useCallback(async () => {
    if (!supabase) return
    const sb0 = supabase
    // 名前つきの一覧（admin_list_members2）がまだないときは、前の一覧
    const members = async () => {
      const m2 = await sb0.rpc('admin_list_members2')
      return m2.error ? sb0.rpc('admin_list_members') : m2
    }
    const [o, r, m] = await Promise.all([supabase.rpc('admin_get_signup'), supabase.rpc('admin_list_requests'), members()])
    const e = o.error ?? r.error ?? m.error
    if (e) return setErr(e.message)
    setErr('')
    setOpen(!!o.data)
    setRequests(r.data as Request[])
    setMembers(m.data as Member[])
  }, [])

  // 開いている間は10秒ごとに新しい申請を確かめる
  useEffect(() => {
    void load()
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), 10000)
    return () => clearInterval(t)
  }, [load])

  if (!supabase) return null
  const sb = supabase
  const run = async (p: PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(true)
    const { error } = await p
    setBusy(false)
    if (error) window.alert(`うまくいきませんでした：${error.message}`)
    await load()
    return !error
  }

  const pending = requests?.filter((r) => r.status === 'pending') ?? []
  const rejected = requests?.filter((r) => r.status === 'rejected') ?? []
  const approve = (emails: string[]) => run(sb.rpc('admin_approve', { p_emails: emails }))

  return (
    <div className="admin">
      <div className="list-top">
        <button className="ghost" onClick={onBack}>
          <ArrowLeft size={18} /> 戻る
        </button>
        <h2>講師用ページ</h2>
      </div>
      {err && (
        <p className="error">
          読み込めませんでした：{err}
          <br />
          Supabase で supabase/members.sql を実行したか確認してください。
        </p>
      )}

      <button className="battle-banner host" onClick={onBattle} disabled={!words}>
        <Swords size={28} />
        <span>
          <b>バトルの司令室</b>
          <small>ワンタッチでバトルを開く・今日のバトル・つまずいた問題の解説</small>
        </span>
        <ChevronRight />
      </button>

      <button className="battle-banner host" onClick={onRecords} disabled={!words}>
        <ClipboardList size={28} />
        <span>
          <b>生徒の様子（学習の記録・宿題・バトルの記録）</b>
          <small>だれがどれだけ練習したか、苦手なところ、宿題を出す</small>
        </span>
        <ChevronRight />
      </button>

      <TodayUnitPanel />

      {/* ---------- 新規登録の受付 ---------- */}
      <section className={`signup-panel ${open ? 'on' : 'off'}`}>
        <div className="signup-state">
          <span className="dot" />
          <div>
            <b>{open == null ? '確認中…' : open ? '新規登録を受付中' : '新規登録は停止中'}</b>
            <p className="fine">
              {open
                ? '登録した生徒はすぐに使えます（自動承認）。授業が終わったら停止してください。'
                : '登録した生徒は「承認待ち」に入ります。下で確認して承認してください。'}
            </p>
          </div>
        </div>
        {open != null &&
          (open ? (
            <button className="stop-btn" disabled={busy} onClick={() => void run(sb.rpc('admin_set_signup', { p_open: false }))}>
              <Square size={18} fill="currentColor" /> 受付を停止する
            </button>
          ) : (
            <button className="start-btn" disabled={busy} onClick={() => void run(sb.rpc('admin_set_signup', { p_open: true }))}>
              <Play size={18} fill="currentColor" /> 新規登録の受付を開始する
            </button>
          ))}
        <p className="fine">
          生徒への案内：アプリ（{location.origin}
          {import.meta.env.BASE_URL}）を開き、「はじめての方」でニックネーム（またはメールアドレス）とパスワードを決めて登録
          <button
            className="link"
            onClick={() =>
              void copy(
                `学習アプリ（英単語・数学）\n${location.origin}${import.meta.env.BASE_URL}\nこのページを開き、「はじめての方」でニックネーム（またはメールアドレス）とパスワード（自分で決める）を入れて登録してください。`,
                '案内文をコピーしました。',
              )
            }
          >
            案内文をコピー
          </button>
        </p>
      </section>

      {/* ---------- 承認待ち ---------- */}
      <section>
        <div className="section-head">
          <h3>承認待ち（{pending.length}人）</h3>
          {pending.length > 1 && (
            <button
              className="primary small"
              disabled={busy}
              onClick={() => window.confirm(`${pending.length}人をまとめて承認しますか？`) && void approve(pending.map((r) => r.email))}
            >
              全員承認
            </button>
          )}
        </div>
        {requests && pending.length === 0 && <p className="fine">承認待ちの人はいません。</p>}
        <ul className="admin-list">
          {pending.map((r) => (
            <li key={r.email}>
              <div className="row">
                <b className="email">{displayName(r.email)}</b>
                {isNickAccount(r.email) && <span className="badge">ニックネーム</span>}
              </div>
              <div className="fine">{time(r.created_at)} に登録</div>
              <div className="row">
                <button className="primary small" disabled={busy} onClick={() => void approve([r.email])}>
                  承認
                </button>
                <button
                  className="ghost danger-text"
                  disabled={busy}
                  onClick={() => window.confirm(`${displayName(r.email)} を却下しますか？\n（あとから「却下した人」で承認し直せます）`) && void run(sb.rpc('admin_reject', { p_email: r.email }))}
                >
                  却下
                </button>
              </div>
            </li>
          ))}
        </ul>
        {rejected.length > 0 && (
          <details className="rejected">
            <summary>却下した人（{rejected.length}人）</summary>
            <ul className="admin-list">
              {rejected.map((r) => (
                <li key={r.email} className="off">
                  <div className="row">
                    <b className="email">{displayName(r.email)}</b>
                    <button className="ghost" disabled={busy} onClick={() => void approve([r.email])}>
                      承認し直す
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      {/* ---------- 成績アップ ---------- */}
      <AdminScores />

      {/* ---------- 修正リクエスト ---------- */}
      <AdminReports words={words} />

      {/* ---------- メンバー ---------- */}
      <section>
        <div className="section-head">
          <h3>メンバー（{members?.length ?? '…'}人）</h3>
          <button className="ghost small" onClick={() => setShowMembers(!showMembers)}>
            {showMembers ? '閉じる' : '一覧を見る'}
          </button>
        </div>
        {showMembers && (
          <>
            <form
              className="admin-form"
              onSubmit={async (e) => {
                e.preventDefault()
                if (await run(sb.rpc('admin_add_member', { p_email: toAuthEmail(newEmail), p_note: newNote }))) {
                  window.alert(`${newEmail} を追加しました。本人がこの${newEmail.includes('@') ? 'メールアドレス' : 'ニックネーム'}で登録すると、すぐに使えます。`)
                  setNewEmail('')
                  setNewNote('')
                }
              }}
            >
              <label>
                ニックネームかメールアドレスで先に追加（家族など）
                <input required value={newEmail} onChange={(e) => setNewEmail(e.target.value)} autoCapitalize="none" />
              </label>
              <label>
                メモ
                <input value={newNote} onChange={(e) => setNewNote(e.target.value)} />
              </label>
              <button className="primary" disabled={busy}>
                追加
              </button>
            </form>
            <ul className="admin-list">
              {members?.map((m) => (
                <li key={m.email}>
                  <div className="row">
                    <b className="email">{m.display_name || loginName(m.email)}</b>
                    {m.display_name && <span className="badge fixed">名前固定</span>}
                    {m.is_admin && <span className="badge">講師</span>}
                    {!m.registered && <span className="badge warn">未登録</span>}
                  </div>
                  {m.display_name && <div className="fine">ログインの{isNickAccount(m.email) ? 'ニックネーム' : 'メールアドレス'}：{loginName(m.email)}</div>}
                  {naming === m.email ? (
                    <form
                      className="row name-edit"
                      onSubmit={async (e) => {
                        e.preventDefault()
                        if (await run(sb.rpc('admin_set_name', { p_email: m.email, p_name: nameDraft }))) {
                          setNaming(null)
                          void loadFixedNames()
                        }
                      }}
                    >
                      <input autoFocus value={nameDraft} maxLength={20} placeholder="例：山田 太郎" onChange={(e) => setNameDraft(e.target.value)} aria-label="表示する名前" />
                      <button className="primary small" disabled={busy}>
                        保存
                      </button>
                      <button type="button" className="ghost small" onClick={() => setNaming(null)}>
                        やめる
                      </button>
                    </form>
                  ) : null}
                  <div className="fine">
                    {m.note && `${m.note}・`}
                    {m.last_sign_in_at ? `最終ログイン ${day(m.last_sign_in_at)}` : 'まだログインしていません'}
                  </div>
                  <div className="row">
                    {naming !== m.email && (
                      <button
                        className="ghost"
                        disabled={busy}
                        onClick={() => {
                          setNaming(m.email)
                          setNameDraft(m.display_name ?? '')
                        }}
                      >
                        {m.display_name ? '名前を変える' : '名前を固定する'}
                      </button>
                    )}
                    {m.display_name && naming !== m.email && (
                      <button
                        className="ghost"
                        disabled={busy}
                        onClick={async () => {
                          if (!window.confirm(`${m.display_name} の名前の固定を外して、ログインの名前「${loginName(m.email)}」に戻しますか？`)) return
                          if (await run(sb.rpc('admin_set_name', { p_email: m.email, p_name: '' }))) void loadFixedNames()
                        }}
                      >
                        固定を外す
                      </button>
                    )}
                  </div>
                  {m.email.toLowerCase() !== me.toLowerCase() && (
                    <div className="row">
                      {m.registered && (
                        <button
                          className="ghost"
                          disabled={busy}
                          onClick={async () => {
                            const pw = tempPassword()
                            if (!window.confirm(`${displayName(m.email)} のパスワードを、仮のパスワード「${pw}」に変えますか？`)) return
                            if (await run(sb.rpc('admin_reset_password', { p_email: m.email, p_password: pw })))
                              void copy(
                                `仮のパスワード：${pw}\nログイン後、設定画面の「パスワードを変える」で自分のパスワードに変えてください。`,
                                `仮のパスワード「${pw}」を設定し、案内文をコピーしました。本人に伝えてください。`,
                              )
                          }}
                        >
                          仮パスワードを発行
                        </button>
                      )}
                      <button
                        className="ghost danger-text"
                        disabled={busy}
                        onClick={() =>
                          window.confirm(`${displayName(m.email)} の利用を止めますか？\n（学習記録は残ります。もう一度追加すれば元どおり使えます）`) &&
                          void run(sb.rpc('admin_remove_member', { p_email: m.email }))
                        }
                      >
                        利用を止める
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  )
}
