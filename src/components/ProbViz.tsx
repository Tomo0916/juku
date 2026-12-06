/**
 * 確率の解説の図：表（2つのさいころなど）・樹形図・玉やカード・組の一覧。
 * 条件に合うところに色をつけ、「○通り／全部で△通り」を下に出す。
 */
import type { Viz } from '../subjects/units'

function Count({ hit, all }: { hit: number; all: number }) {
  if (hit === all)
    return (
      <p className="pv-count">
        全部で <b>{all}通り</b>
      </p>
    )
  return (
    <p className="pv-count">
      <span className="pv-mark" /> 条件に合う：<b>{hit}通り</b>　／　全部で <b>{all}通り</b>
    </p>
  )
}

function Grid({ v }: { v: Extract<Viz, { t: 'grid' }> }) {
  const hit = v.hit.flat().filter(Boolean).length
  return (
    <div className="pv">
      <div className="pv-scroll">
        <table className="pv-grid">
          <thead>
            <tr>
              <th className="pv-corner">
                <span>{v.rowTitle}＼{v.colTitle}</span>
              </th>
              {v.cols.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {v.rows.map((r, i) => (
              <tr key={r}>
                <th>{r}</th>
                {v.cols.map((c, j) => (
                  <td key={c} className={v.hit[i][j] ? 'hit' : ''}>
                    {v.hit[i][j] ? '●' : ''}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Count hit={hit} all={v.rows.length * v.cols.length} />
    </div>
  )
}

/** 樹形図：左から右へ枝分かれ。同じところは上の行にまとめて、線でつなぐ */
function Tree({ v }: { v: Extract<Viz, { t: 'tree' }> }) {
  const hit = v.hit.filter(Boolean).length
  const all = v.paths.length
  const show = v.paths.slice(0, 40)
  return (
    <div className="pv">
      <div className="pv-scroll">
        <table className="pv-tree">
          <thead>
            <tr>
              {v.heads.map((h) => (
                <th key={h}>{h}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {show.map((p, i) => {
              const prev = show[i - 1]
              // 前の行と同じ枝の部分は、名前を書かずに縦線だけ
              let same = true
              return (
                <tr key={i} className={v.hit[i] ? 'hit' : ''}>
                  {p.map((x, k) => {
                    same = same && !!prev && prev[k] === x
                    return (
                      <td key={k} className={`${same ? 'cont' : 'node'} ${k === p.length - 1 ? 'last' : ''}`}>
                        {!same && <span className="pv-node">{x}</span>}
                      </td>
                    )
                  })}
                  <td className="pv-leaf">{v.hit[i] ? '●' : ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {all > show.length && <p className="fine">（ほかに {all - show.length}通り）</p>}
      </div>
      <Count hit={hit} all={all} />
    </div>
  )
}

function Items({ v }: { v: Extract<Viz, { t: 'items' }> }) {
  const hit = v.items.filter((x) => x.hit).length
  return (
    <div className="pv">
      <div className="pv-items">
        {v.items.map((x, i) => (
          <span key={i} className={`pv-item ${x.hit ? 'hit' : ''} ${x.color ? 'ball' : ''}`} style={x.color ? { background: x.color } : undefined}>
            {x.label}
          </span>
        ))}
      </div>
      <Count hit={hit} all={v.items.length} />
    </div>
  )
}

function Pairs({ v }: { v: Extract<Viz, { t: 'pairs' }> }) {
  const hit = v.pairs.filter((x) => x.hit).length
  const one = (x: { label: string; color?: string }) => (
    <span className={`pv-chip ${x.color ? 'ball' : ''}`} style={x.color ? { background: x.color } : undefined}>
      {x.label}
    </span>
  )
  return (
    <div className="pv">
      <div className="pv-pairs">
        {v.pairs.map((p, i) => (
          <span key={i} className={`pv-pair ${p.hit ? 'hit' : ''}`}>
            {one(p.a)}
            {one(p.b)}
          </span>
        ))}
      </div>
      <Count hit={hit} all={v.pairs.length} />
    </div>
  )
}

export function ProbViz({ v }: { v: Viz }) {
  if (v.t === 'grid') return <Grid v={v} />
  if (v.t === 'tree') return <Tree v={v} />
  if (v.t === 'items') return <Items v={v} />
  return <Pairs v={v} />
}
