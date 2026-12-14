/**
 * 解いている間は、上のバー・下のメニュー・教科の列をかくす（問題に集中できるように）。
 * 問題を出す部品で useFocusMode() を呼ぶだけ
 */
import { useEffect, useSyncExternalStore } from 'react'

let n = 0
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

export function useFocusMode() {
  useEffect(() => {
    n++
    emit()
    return () => {
      n--
      emit()
    }
  }, [])
}

export function useStudying(): boolean {
  return useSyncExternalStore(
    (f) => (subs.add(f), () => void subs.delete(f)),
    () => n > 0,
  )
}
