/**
 * 練習の星（単元ごと）：★ 練習した ／ ★★ 8割以上できた ／ ★★★ 単元ボス（確認テスト）に合格
 */
import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { onActivity } from './activity'

export type UnitStats = Record<string, { n: number; best: number }>
const KEY = 'unit-stats-v1'
let cache: UnitStats = (() => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as UnitStats
  } catch {
    return {}
  }
})()

async function load(): Promise<UnitStats> {
  if (!supabase || !navigator.onLine) return cache
  const { data, error } = await supabase.rpc('unit_stats_mine')
  if (error || !data) return cache
  cache = data as UnitStats
  try {
    localStorage.setItem(KEY, JSON.stringify(cache))
  } catch {
    /* ignore */
  }
  return cache
}

export function useUnitStats(): UnitStats {
  const [s, setS] = useState(cache)
  useEffect(() => {
    let alive = true
    const go = () => void load().then((x) => alive && setS({ ...x }))
    go()
    const off = onActivity(() => setTimeout(go, 1500))
    return () => {
      alive = false
      off()
    }
  }, [])
  return s
}

export function starsOf(unitId: string, stats: UnitStats, passes: Record<string, number>): number {
  if (passes[`unit:${unitId}`] != null) return 3
  const s = stats[unitId]
  if (!s) return 0
  return s.best >= 80 ? 2 : 1
}
