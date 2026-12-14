/** 学習の記録（先生が見る）と宿題。送れなかった記録は端末にためて、あとで送る */
import { supabase } from './supabase'
import { rememberStudy } from './study'

export type SubjectKey = 'english' | 'math' | 'social' | 'science' | 'japanese'
export const SUBJECT_NAME: Record<string, string> = { english: '英語', math: '数学', social: '社会', science: '理科', japanese: '国語' }

interface Pending {
  subject: string
  kind: string
  correct: number
  total: number
  ms: number | null
  assignment: string | null
}
const QUEUE = 'activity-queue-v1'
const TODAY = 'activity-local-v1'

/** 宿題をやっている最中なら、その宿題の id（終わった記録に付ける） */
let currentAssignment: string | null = null
export const setCurrentAssignment = (id: string | null) => {
  currentAssignment = id
}

const loadQ = (): Pending[] => {
  try {
    return JSON.parse(localStorage.getItem(QUEUE) ?? '[]') as Pending[]
  } catch {
    return []
  }
}
const saveQ = (q: Pending[]) => {
  try {
    localStorage.setItem(QUEUE, JSON.stringify(q.slice(-200)))
  } catch {
    /* ignore */
  }
}

/** 端末にも日ごとの問題数を残す（オフラインでも毎日の目標が分かるように） */
export const dayKey = (d = new Date()) => {
  const j = new Date(d.getTime() + 9 * 3600_000) // 日本時間
  return j.toISOString().slice(0, 10)
}
export function localDays(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(TODAY) ?? '{}') as Record<string, number>
  } catch {
    return {}
  }
}
const subs = new Set<() => void>()
export const onActivity = (f: () => void) => (subs.add(f), () => void subs.delete(f))

export function logActivity(subject: SubjectKey, kind: string, correct: number, total: number, ms?: number) {
  if (total <= 0) return
  rememberStudy(subject, kind)
  const days = localDays()
  const k = dayKey()
  days[k] = (days[k] ?? 0) + total
  try {
    localStorage.setItem(TODAY, JSON.stringify(days))
  } catch {
    /* ignore */
  }
  const q = loadQ()
  q.push({ subject, kind, correct, total, ms: ms ?? null, assignment: currentAssignment })
  currentAssignment = null
  saveQ(q)
  subs.forEach((f) => f())
  void flushActivity()
}

let flushing = false
export async function flushActivity() {
  if (!supabase || flushing || !navigator.onLine) return
  flushing = true
  try {
    let q = loadQ()
    while (q.length) {
      const p = q[0]
      const { error } = await supabase.rpc('log_activity', { p_subject: p.subject, p_kind: p.kind, p_correct: p.correct, p_total: p.total, p_ms: p.ms, p_assignment: p.assignment })
      if (error) break
      q = q.slice(1)
      saveQ(q)
    }
  } finally {
    flushing = false
  }
  subs.forEach((f) => f())
}
if (typeof window !== 'undefined') window.addEventListener('online', () => void flushActivity())

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('サーバーにつながっていません')
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

// ---------- 宿題 ----------
export interface AssignmentSpec {
  /** 英語：出題のしかたと ROUND */
  mode?: string
  round?: number
  /** 数学：計算の種類 */
  calc?: string
  /** 社会：地方と問題の種類 */
  regions?: string[]
  kinds?: string[]
  /** 理科・国語：単元 */
  unit?: string
}
export interface Assignment {
  id: string
  title: string
  subject: SubjectKey
  spec: AssignmentSpec
  due: string | null
  done?: boolean | string[]
  active?: boolean
  created_at?: string
}
export const assignmentsMine = () => rpc<Assignment[]>('assignments_mine')
export const activityMine = () => rpc<Record<string, number>>('activity_mine', { p_days: 60 })
export const adminAssignmentCreate = (a: { title: string; subject: SubjectKey; spec: AssignmentSpec; due: string | null }) =>
  rpc<string>('admin_assignment_create', { p_title: a.title, p_subject: a.subject, p_spec: a.spec, p_due: a.due })
export const adminAssignmentClose = (id: string) => rpc<void>('admin_assignment_close', { p_id: id })
export const adminAssignmentList = () => rpc<(Assignment & { done: string[] })[]>('admin_assignment_list')

// ---------- 記録（講師） ----------
export interface Summary {
  email: string
  total: number
  correct: number
  days: number
  last_at: string
  by_subject: Record<string, number>
}
export const adminSummary = (days: number) => rpc<Summary[]>('admin_activity_summary', { p_days: days })
export const adminDetail = (email: string) => rpc<{ subject: string; kind: string; total: number; correct: number; last_at: string }[]>('admin_activity_detail', { p_email: email, p_days: 30 })
export interface HistoryItem {
  id: string
  subject: string
  title: string | null
  mode: string
  created_at: string
  sec: number
  players: number
  top: { email: string; score: number; team: number }[] | null
  awards: { key: string; email: string }[] | null
}
export const adminHistory = () => rpc<HistoryItem[]>('admin_battle_history')
