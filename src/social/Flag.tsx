import { useEffect, useState } from 'react'

/** 国旗：使う画面でだけ読みこむ */
let flagMod: Promise<typeof import('./flags')> | null = null
let flagFn: ((a2: string) => string | undefined) | null = null
function useFlagUrl() {
  const [f, setF] = useState(() => flagFn)
  useEffect(() => {
    if (f) return
    let on = true
    flagMod ??= import('./flags')
    flagMod.then((m) => {
      flagFn = m.flagUrl
      if (on) setF(() => m.flagUrl)
    })
    return () => {
      on = false
    }
  }, [f])
  return f
}
export function FlagImg({ a2, name, size = 64 }: { a2: string; name: string; size?: number }) {
  const url = useFlagUrl()?.(a2)
  const h = (size * 2) / 3
  return url ? <img className="flag" src={url} alt={`${name}の国旗`} width={size} height={h} /> : <span className="flag" style={{ width: size, height: h }} />
}
