/** いま開いているバトル（10秒ごとに確かめる）。ホームと下のメニューのバトルボタンで使う */
import { useEffect, useState } from 'react'
import { type Battle, fetchCurrent, livePhase } from './battle'

export function useCurrentBattle(enabled: boolean): Battle | null {
  const [b, setB] = useState<Battle | null>(null)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    const check = () =>
      document.visibilityState === 'visible' &&
      navigator.onLine &&
      void fetchCurrent()
        .then((v) => alive && setB(v))
        .catch(() => {})
    check()
    const t = setInterval(check, 10000)
    const vis = () => check()
    document.addEventListener('visibilitychange', vis)
    return () => {
      alive = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', vis)
    }
  }, [enabled])
  return b && livePhase(b) !== 'closed' ? b : null
}
