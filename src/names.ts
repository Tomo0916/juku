/** 先生が決めた名前（固定の名前）を読み込む。読めないときは前回の分（この端末に保存）を使う */
import { supabase } from './supabase'
import { setFixedNames } from './account'

const KEY = 'fixed-names'

export async function loadFixedNames(): Promise<boolean> {
  try {
    setFixedNames(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, string>)
  } catch {
    /* ignore */
  }
  if (!supabase) return false
  const { data, error } = await supabase.rpc('member_names')
  if (error || !data) return false
  setFixedNames(data as Record<string, string>)
  try {
    localStorage.setItem(KEY, JSON.stringify(data))
  } catch {
    /* ignore */
  }
  return true
}
