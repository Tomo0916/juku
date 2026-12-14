/**
 * XP とレベル（2026-12-14 先生と決めた「案2」。計算はサーバーの xp_mine）
 * 正解 1問 +1・バトルに参加 +20・表彰 1つ +30・単元ボス（確認テスト）合格 +50・学習した日 +10。
 * 次のレベルまで「今のレベル × 100」
 */
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export interface Xp {
  xp: number
  lv: number
  /** 今のレベルの中でたまった XP */
  cur: number
  /** 次のレベルまでに必要な XP（今のレベルの分） */
  need: number
  parts?: { correct: number; battles: number; awards: number; passes: number; days: number }
}

export const XP_RULES = [
  ['問題に正解', '+1'],
  ['バトルに参加', '+20'],
  ['表彰をもらう', '+30'],
  ['単元ボス（確認テスト）に合格', '+50'],
  ['学習した日', '+10'],
] as const

const KEY = 'xp-cache'
let cache: Xp | null = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Xp | null
  } catch {
    return null
  }
})()
const subs = new Set<(x: Xp | null) => void>()

export async function loadXp(): Promise<Xp | null> {
  if (!supabase) return cache
  const { data, error } = await supabase.rpc('xp_mine')
  if (error || !data) return cache
  cache = data as Xp
  try {
    localStorage.setItem(KEY, JSON.stringify(cache))
  } catch {
    /* ignore */
  }
  subs.forEach((f) => f(cache))
  return cache
}

/** 自分の XP（開いたときと、もどってきたときに読み直す） */
export function useXp(): Xp | null {
  const [x, setX] = useState<Xp | null>(cache)
  useEffect(() => {
    subs.add(setX)
    void loadXp()
    return () => void subs.delete(setX)
  }, [])
  return x
}
