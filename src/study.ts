/** ホームの「次にやること」の材料：先生が配った今日の単元・前回のつづき */
import { supabase } from './supabase'
import { UNITS } from './subjects/units'
import type { SubjectKey } from './activity'

export interface TodayUnit {
  subject: SubjectKey
  unit: string
  label: string
  at: string
}

export async function fetchTodayUnit(): Promise<TodayUnit | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('today_unit_get')
  if (error) return null
  return (data as TodayUnit | null) ?? null
}

/** 講師：今日の単元を配る（null でやめる） */
export async function setTodayUnit(u: { subject: string; unit: string; label: string } | null) {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('admin_today_unit_set', { p_subject: u?.subject ?? null, p_unit: u?.unit ?? null, p_label: u?.label ?? null })
  if (error) throw new Error(error.message)
  return data as TodayUnit | null
}

/** 前回やったこと（この端末） */
export interface LastStudy {
  subject: SubjectKey
  kind: string
  at: number
}
const LAST = 'last-study-v1'
export function rememberStudy(subject: SubjectKey, kind: string) {
  // バトル・今日の1問・確認テストは「つづき」にしない
  if (kind === 'daily' || kind === 'battle' || kind.startsWith('check:') || kind === 'mix') return
  try {
    localStorage.setItem(LAST, JSON.stringify({ subject, kind, at: Date.now() }))
  } catch {
    /* ignore */
  }
}
export function lastStudy(): LastStudy | null {
  try {
    return JSON.parse(localStorage.getItem(LAST) ?? 'null') as LastStudy | null
  } catch {
    return null
  }
}
/** 単元の名前（一問一答・数学の単元なら） */
export const unitLabel = (id: string) => UNITS.find((u) => u.id === id)?.label
export const unitOf = (id: string) => UNITS.find((u) => u.id === id)
