import { useEffect, useMemo, useState } from 'react'
import { geoArea, geoBounds, geoCentroid, geoMercator, geoNaturalEarth1, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { Topology, GeometryCollection } from 'topojson-specification'
import type { Feature, Geometry, MultiPolygon } from 'geojson'
import type { Country } from './countries'

type F = Feature<Geometry, { name: string }>

/** 地図データ（Natural Earth 1:50m / world-atlas）。しりとりを開いたときだけ読みこむ */
let cache: Promise<F[]> | null = null
export function loadWorld(): Promise<F[]> {
  cache ??= import('world-atlas/countries-50m.json').then((m) => {
    const t = (m.default ?? m) as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>
    return (feature(t, t.objects.countries) as unknown as { features: F[] }).features
  })
  return cache
}
export function useWorld() {
  const [w, setW] = useState<F[] | null>(null)
  useEffect(() => {
    let on = true
    loadWorld().then((x) => on && setW(x))
    return () => {
      on = false
    }
  }, [])
  return w
}

/** 地図にない小さな国の位置（経度, 緯度） */
const PIN: Record<string, [number, number]> = { TV: [179.2, -8.5] }

function find(world: F[], c: Country) {
  return world.find((f) => (c.a2 === 'XK' ? f.properties.name === 'Kosovo' : String(f.id) === c.num)) ?? null
}

/** 海外の領土などをのぞいた、国のおもな部分（大きい島の 1/4 以上の島だけ） */
function mainPart(f: F): F {
  if (f.geometry.type !== 'MultiPolygon') return f
  const polys = (f.geometry as MultiPolygon).coordinates
  const areas = polys.map((c) => geoArea({ type: 'Polygon', coordinates: c }))
  const max = Math.max(...areas)
  return { ...f, geometry: { type: 'MultiPolygon', coordinates: polys.filter((_, k) => areas[k] >= max / 4) } }
}

export const WORLD_CREDIT = '世界地図：Natural Earth（world-atlas）'

/** 国の場所：その国のまわりを大きく、右上に世界全体を小さく */
export function CountryMap({ world, c }: { world: F[] | null; c: Country }) {
  const W = 340
  const H = 210
  const view = useMemo(() => {
    if (!world) return null
    const f = find(world, c)
    const m = f ? mainPart(f) : null
    const center: [number, number] = m ? geoCentroid(m) : (PIN[c.a2] ?? [0, 0])
    let dx = 0
    let dy = 0
    if (f) {
      const [[x0, y0], [x1, y1]] = geoBounds(m!)
      dx = x1 >= x0 ? x1 - x0 : x1 + 360 - x0
      dy = y1 - y0
    }
    const lat = Math.max(-70, Math.min(70, center[1]))
    const spanX = Math.min(Math.max(dx * 1.8, 22), 120)
    const spanY = Math.max(dy * 1.8, (spanX * H) / W)
    const rad = Math.PI / 180
    const k = Math.min(W / (spanX * rad), (H * Math.cos(lat * rad)) / (spanY * rad))
    const p = geoMercator()
      .rotate([-center[0], 0])
      .center([0, lat])
      .scale(k)
      .translate([W / 2, H / 2])
      .clipExtent([
        [0, 0],
        [W, H],
      ])
    const path = geoPath(p)
    const pin = p([center[0], center[1]])
    const small = !f || Math.max(dx, dy) < 2.5
    // 世界全体
    const wp = geoNaturalEarth1().fitSize([110, 58], { type: 'Sphere' })
    const wpath = geoPath(wp)
    const wpin = wp(center)
    return {
      paths: world.map((g) => ({ d: path(g) ?? '', hit: g === f })),
      pin,
      small,
      wpaths: world.map((g) => ({ d: wpath(g) ?? '', hit: g === f })),
      sphere: wpath({ type: 'Sphere' }) ?? '',
      wpin,
    }
  }, [world, c])
  if (!view) return <div className="cmap loading">地図を読みこみ中…</div>
  return (
    <div className="cmap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${c.name}の場所`}>
        <rect width={W} height={H} className="sea" />
        {view.paths.map((x, k) => x.d && <path key={k} d={x.d} className={x.hit ? 'hit' : 'land'} />)}
        {view.pin && <circle cx={view.pin[0]} cy={view.pin[1]} r={view.small ? 9 : 5} className={view.small ? 'ring' : 'dot'} />}
      </svg>
      <svg className="cmap-world" viewBox="0 0 110 58" aria-hidden="true">
        <path d={view.sphere} className="sea" />
        {view.wpaths.map((x, k) => x.d && <path key={k} d={x.d} className={x.hit ? 'hit' : 'land'} />)}
        {view.wpin && <circle cx={view.wpin[0]} cy={view.wpin[1]} r={3.2} className="ring" />}
      </svg>
    </div>
  )
}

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
