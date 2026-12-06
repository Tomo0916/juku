/**
 * 数学：啓林館『未来へひろがる数学』1・2 の章ごとに、問題を自動で作る（4択）。
 * 数式は $…$（KaTeX）。答えが同じになる選択肢が出ないように、値で重なりを除く。
 */
import { type QA, registerUnits } from './units'
import { PROB_GENS, mixedProb } from '../math/prob'

const rnd = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1))
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
const nz = (lo: number, hi: number) => {
  let v = 0
  while (v === 0) v = rnd(lo, hi)
  return v
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a))

/** 数を TeX に（負の数はマイナス） */
const n = (v: number) => (v < 0 ? `-${-v}` : `${v}`)
/** 式の中の数（負ならかっこ） */
const p = (v: number) => (v < 0 ? `(-${-v})` : `${v}`)
/** 分数 a/b を約分して TeX に */
function frac(a: number, b: number) {
  if (b < 0) {
    a = -a
    b = -b
  }
  const g = gcd(a, b) || 1
  a /= g
  b /= g
  if (b === 1) return n(a)
  return a < 0 ? `-\\dfrac{${-a}}{${b}}` : `\\dfrac{${a}}{${b}}`
}
/** 係数つきの項（1 は省く） */
function term(c: number, v: string, first: boolean) {
  if (c === 0) return ''
  const sign = c < 0 ? (first ? '-' : ' - ') : first ? '' : ' + '
  const a = Math.abs(c)
  return `${sign}${a === 1 && v ? '' : a}${v}`
}
/** 多項式（[係数, 文字] の並び）を TeX に */
function poly(ts: [number, string][]) {
  let out = ''
  for (const [c, v] of ts) {
    const t = term(c, v, out === '')
    out += t
  }
  return out || '0'
}

/** 正解とまちがいの候補から、ちがう4つを選ぶ（足りなければ近い数で埋める） */
function qa(q: string, right: string, wrongs: string[], note?: string, fill?: (k: number) => string): QA {
  const seen = new Set([right])
  const w: string[] = []
  for (const x of wrongs) {
    if (!seen.has(x)) {
      seen.add(x)
      w.push(x)
    }
    if (w.length === 3) break
  }
  // 足りないときは、正解の中の最後の数を少しずらして作る
  const bump = (k: number) => {
    const m = [...right.matchAll(/\d+/g)].pop()
    if (!m || m.index == null) return right + ' '.repeat(k)
    const v = Number(m[0]) + (k % 2 ? Math.ceil(k / 2) : -Math.ceil(k / 2))
    return right.slice(0, m.index) + String(Math.max(0, v)) + right.slice(m.index + m[0].length)
  }
  const f = fill ?? bump
  for (let k = 1; w.length < 3 && k < 40; k++) {
    const x = f(k)
    if (!seen.has(x)) {
      seen.add(x)
      w.push(x)
    }
  }
  return { q, a: right, wrong: w, note }
}
const $ = (s: string) => `$${s}$`
/** 数の答え（まちがいは近い数） */
function numQA(q: string, ans: number, wrongs: number[], unit = '', note?: string) {
  const f = (v: number) => $(`${n(v)}${unit}`)
  return qa(q, f(ans), wrongs.map(f), note, (k) => f(ans + (k % 2 ? k : -k)))
}

// ================= 中1 =================

/** 1章 正の数・負の数：四則と累乗 */
function signedCalc(): QA {
  const t = rnd(0, 4)
  if (t === 0) {
    const a = nz(-9, 9)
    const b = nz(-9, 9)
    const c = nz(-9, 9)
    const ans = a + b * c
    return numQA(`${$(`${n(a)} + ${p(b)} \\times ${p(c)}`)} を計算すると？`, ans, [(a + b) * c, a - b * c, -ans], '', 'かけ算を先に計算する。')
  }
  if (t === 1) {
    const b = nz(-6, 6)
    const q = nz(-6, 6)
    const a = nz(-9, 9)
    const ans = a - q
    return numQA(`${$(`${n(a)} - ${p(b * q)} \\div ${p(b)}`)} を計算すると？`, ans, [a + q, -ans, (a - b * q) / b], '', `わり算を先に計算する（${p(b * q)} ÷ ${p(b)} = ${n(q)}）。`)
  }
  if (t === 2) {
    const a = rnd(2, 5)
    const e = rnd(2, 3)
    const neg = Math.random() < 0.5
    const ans = neg ? -(a ** e) : (-a) ** e
    const expr = neg ? `-${a}^{${e}}` : `(-${a})^{${e}}`
    return numQA(`${$(expr)} を計算すると？`, ans, [-ans, a * e, -a * e], '', neg ? `${a}^${e} にマイナスをつける。` : `(-${a}) を ${e} 回かける。`)
  }
  if (t === 3) {
    const a = nz(-8, 8)
    const b = nz(-8, 8)
    const c = nz(-8, 8)
    const ans = a - b + c
    return numQA(`${$(`${n(a)} - ${p(b)} + ${p(c)}`)} を計算すると？`, ans, [a + b + c, a - b - c, -ans])
  }
  const a = nz(-5, 5)
  const b = nz(-5, 5)
  const c = nz(-5, 5)
  const ans = a * b * c
  return numQA(`${$(`${p(a)} \\times ${p(b)} \\times ${p(c)}`)} を計算すると？`, ans, [-ans, a + b + c, a * b + c], '', '負の数が奇数個なら答えはマイナス。')
}

/** 2章 文字の式：式の値・1次式の計算 */
function letterExpr(): QA {
  const t = rnd(0, 2)
  if (t === 0) {
    const x = nz(-5, 5)
    const a = nz(-4, 4)
    const b = nz(-9, 9)
    const ans = a * x * x + b
    return numQA(`$x = ${n(x)}$ のとき、${$(`${poly([[a, 'x^2'], [b, '']])}`)} の値は？`, ans, [a * x * 2 + b, -a * x * x + b, a * x + b], '', `x² は ${p(x)}×${p(x)} = ${x * x}。`)
  }
  if (t === 1) {
    const a = rnd(2, 5)
    const b = nz(-6, 6)
    const c = nz(-4, 4)
    const d = nz(-6, 6)
    const X = a * 2 + c
    const C = a * b + c * d
    const right = $(poly([[X, 'x'], [C, '']]))
    const w = [$(poly([[X, 'x'], [a * b + d, '']])), $(poly([[a * 2 - c, 'x'], [a * b - c * d, '']])), $(poly([[X, 'x'], [a * b - c * d, '']])), $(poly([[X + 1, 'x'], [C, '']]))]
    return qa(`${$(`${a}(2x${term(b, '', false)}) ${c < 0 ? '-' : '+'} ${Math.abs(c)}(x${term(d, '', false)})`)} を計算すると？`, right, w)
  }
  const a = rnd(2, 9)
  const b = rnd(2, 9)
  const k = rnd(2, 6)
  const right = $(poly([[a * k, 'x']]))
  return qa(`${$(`${a}x \\times ${k}`)} を計算すると？`, right, [$(poly([[a + k, 'x']])), $(`${a * k}x^2`), $(poly([[a * k + b, 'x']]))])
}

/** 3章 方程式：1次方程式・比例式 */
function equation(): QA {
  const t = rnd(0, 2)
  const x = nz(-9, 9)
  if (t === 0) {
    const a = rnd(2, 7)
    const d = rnd(1, a - 1)
    const b = rnd(-12, 12)
    const e = (a - d) * x + b
    const right = $(`x = ${n(x)}`)
    return qa(`方程式 ${$(`${a}x${term(b, '', false)} = ${d === 1 ? '' : d}x${term(e, '', false)}`)} を解くと？`, right, [$(`x = ${n(-x)}`), $(`x = ${n(x + 1)}`), $(`x = ${n(x - 2)}`)], '文字の項を左に、数の項を右に移項する。')
  }
  if (t === 1) {
    const d = rnd(2, 5)
    const xx = d * rnd(1, 6) * (Math.random() < 0.3 ? -1 : 1)
    const b = rnd(1, 6)
    const c = xx / d + b
    const right = $(`x = ${n(xx)}`)
    return qa(`方程式 ${$(`\\dfrac{x}{${d}} + ${b} = ${n(c)}`)} を解くと？`, right, [$(`x = ${n(c - b)}`), $(`x = ${n(xx + d)}`), $(`x = ${n(c * d)}`)], `両辺に ${d} をかけて分母をはらう。`)
  }
  // 比例式 x : a = b : c
  const c = rnd(2, 6)
  const k = rnd(2, 5)
  const a = c * k
  const b = rnd(1, 9)
  const ans = (a * b) / c
  return qa(`比例式 ${$(`x : ${a} = ${b} : ${c}`)} の x の値は？`, $(`x = ${ans}`), [$(`x = ${frac(b * c, a)}`), $(`x = ${a * b}`), $(`x = ${ans + c}`)], '外側の積 = 内側の積（x × ' + c + ' = ' + a + ' × ' + b + '）。')
}

/** 4章 変化と対応：比例・反比例 */
function proportion(): QA {
  const t = rnd(0, 2)
  if (t === 0) {
    const a = nz(-6, 6)
    const x1 = nz(-4, 4)
    const x2 = nz(-6, 6)
    return numQA(`y は x に比例し、$x = ${n(x1)}$ のとき $y = ${n(a * x1)}$ です。$x = ${n(x2)}$ のときの y の値は？`, a * x2, [-a * x2, a + x2, a * x1 + x2], '', `比例の式は y = ${a}x。`)
  }
  if (t === 1) {
    const a = pick([6, 8, 12, 18, 24, 36]) * (Math.random() < 0.4 ? -1 : 1)
    const xs = [1, 2, 3, 4, 6, 8, 12].filter((v) => a % v === 0)
    const x1 = pick(xs)
    const x2 = pick(xs.filter((v) => v !== x1))
    const k = a
    return numQA(`y は x に反比例し、$x = ${x1}$ のとき $y = ${n(k / x1)}$ です。$x = ${x2}$ のときの y の値は？`, k / x2, [-(k / x2), (k / x1) * x2, k * x2], '', `反比例の式は y = ${k}/x（xy = ${k}）。`)
  }
  const a = nz(-5, 5)
  const x = nz(-4, 4)
  return qa(`比例 $y = ax$ のグラフが点 $(${n(x)},\\ ${n(a * x)})$ を通るとき、a の値は？`, $(`a = ${n(a)}`), [$(`a = ${n(-a)}`), $(`a = ${frac(x, a * x)}`), $(`a = ${n(a * x)}`)], 'y = ax に x と y を代入する。')
}

/** 5章 平面図形：おうぎ形の弧の長さと面積 */
function sector(): QA {
  const r = pick([2, 3, 4, 6, 8, 9, 10, 12])
  const deg = pick([30, 45, 60, 90, 120, 135, 150, 210, 240, 270])
  const area = Math.random() < 0.5
  const piC = (num: number, den: number) => {
    const g = gcd(num, den)
    const a = num / g
    const b = den / g
    if (b === 1) return a === 1 ? '\\pi' : `${a}\\pi`
    return `\\dfrac{${a}}{${b}}\\pi`
  }
  if (area) {
    const right = $(`${piC(r * r * deg, 360)}\\ \\mathrm{cm}^2`)
    return qa(`半径 ${r}cm、中心角 ${deg}° のおうぎ形の面積は？`, right, [$(`${piC(2 * r * deg, 360)}\\ \\mathrm{cm}^2`), $(`${piC(r * r * (360 - deg), 360)}\\ \\mathrm{cm}^2`), $(`${piC(r * r, 1)}\\ \\mathrm{cm}^2`), $(`${piC(r * r * deg, 180)}\\ \\mathrm{cm}^2`)], '面積 = πr² × 中心角/360')
  }
  const right = $(`${piC(2 * r * deg, 360)}\\ \\mathrm{cm}`)
  return qa(`半径 ${r}cm、中心角 ${deg}° のおうぎ形の弧の長さは？`, right, [$(`${piC(r * r * deg, 360)}\\ \\mathrm{cm}`), $(`${piC(r * deg, 360)}\\ \\mathrm{cm}`), $(`${piC(2 * r, 1)}\\ \\mathrm{cm}`), $(`${piC(2 * r * (360 - deg), 360)}\\ \\mathrm{cm}`)], '弧の長さ = 2πr × 中心角/360')
}

/** 6章 空間図形：体積と表面積 */
function solid(): QA {
  const t = rnd(0, 4)
  const pi = (v: number, unit = '\\mathrm{cm}^3') => $(`${v === 1 ? '' : v}\\pi\\ ${unit}`)
  const num = (v: number, unit = '\\mathrm{cm}^3') => $(`${v}\\ ${unit}`)
  if (t === 0) {
    const r = rnd(2, 6)
    const h = rnd(3, 10)
    return qa(`底面の半径 ${r}cm、高さ ${h}cm の円柱の体積は？`, pi(r * r * h), [pi(2 * r * h), pi((r * r * h) / 3 === Math.floor((r * r * h) / 3) ? (r * r * h) / 3 : r * r * h + h), pi(r * h * h)], '体積 = 底面積 × 高さ')
  }
  if (t === 1) {
    const r = pick([3, 6])
    const h = rnd(2, 9)
    return qa(`底面の半径 ${r}cm、高さ ${h}cm の円錐の体積は？`, pi((r * r * h) / 3), [pi(r * r * h), pi((2 * r * h) / 3 === Math.floor((2 * r * h) / 3) ? (2 * r * h) / 3 : 2 * r * h), pi((r * h * h) / 3 === Math.floor((r * h * h) / 3) ? (r * h * h) / 3 : r * h)], '錐体の体積 = 1/3 × 底面積 × 高さ')
  }
  if (t === 2) {
    const a = rnd(2, 9)
    const h = pick([3, 6, 9, 12])
    return qa(`底面が 1辺 ${a}cm の正方形、高さ ${h}cm の正四角錐の体積は？`, num((a * a * h) / 3), [num(a * a * h), num((a * h) / 3 === Math.floor((a * h) / 3) ? (a * h) / 3 : a * h), num(a * a + h)], '錐体の体積 = 1/3 × 底面積 × 高さ')
  }
  if (t === 3) {
    const r = pick([3, 6])
    return qa(`半径 ${r}cm の球の体積は？`, pi((4 * r ** 3) / 3), [pi(4 * r * r, '\\mathrm{cm}^3'), pi(r ** 3), pi((4 * r * r) / 3 === Math.floor((4 * r * r) / 3) ? (4 * r * r) / 3 : 2 * r ** 3)], '球の体積 = 4/3 πr³')
  }
  const r = rnd(2, 7)
  return qa(`半径 ${r}cm の球の表面積は？`, pi(4 * r * r, '\\mathrm{cm}^2'), [pi(2 * r * r, '\\mathrm{cm}^2'), pi(r * r, '\\mathrm{cm}^2'), pi(4 * r, '\\mathrm{cm}^2')], '球の表面積 = 4πr²')
}

/** 7章 データの活用（中1）：代表値・範囲・相対度数 */
function dataRep(): QA {
  const t = rnd(0, 3)
  const len = pick([5, 6, 7, 8])
  const xs = Array.from({ length: len }, () => rnd(1, 20)).sort((a, b) => a - b)
  const list = xs.join(',\\ ')
  if (t === 0) {
    const m = len % 2 ? xs[(len - 1) / 2] : (xs[len / 2 - 1] + xs[len / 2]) / 2
    const f = (v: number) => $(Number.isInteger(v) ? `${v}` : `${v}`)
    return qa(`データ ${$(list)} の中央値は？`, f(m), [f(xs.reduce((a, b) => a + b, 0) / len), f(xs[Math.floor(len / 2)] + 1), f(xs[len - 1] - xs[0])].map(String), len % 2 ? '小さい順に並べて真ん中の値。' : '真ん中の2つの平均。', (k) => f(m + k))
  }
  if (t === 1) {
    const sum = xs.reduce((a, b) => a + b, 0)
    const ys = [...xs]
    ys[len - 1] += (len - (sum % len)) % len
    const s2 = ys.reduce((a, b) => a + b, 0)
    ys.sort((a, b) => a - b)
    return numQA(`データ ${$(ys.join(',\\ '))} の平均値は？`, s2 / len, [ys[Math.floor(len / 2)], s2 / len + 1, ys[len - 1] - ys[0]], '', '合計 ÷ 個数')
  }
  if (t === 2) {
    return numQA(`データ ${$(list)} の範囲は？`, xs[len - 1] - xs[0], [xs[len - 1], xs[len - 1] + xs[0], xs[len - 1] - xs[1]], '', '範囲 = 最大値 − 最小値')
  }
  const total = pick([20, 25, 40, 50])
  const f = rnd(1, total / 2)
  const r = f / total
  return qa(`度数の合計が ${total} のとき、度数 ${f} の階級の相対度数は？`, $(`${r}`), [$(`${f}`), $(`${(total - f) / total}`), $(`${Math.round((f / total) * 100)}`)], '相対度数 = その階級の度数 ÷ 度数の合計')
}

// ================= 中2 =================

/** 1章 式の計算 */
function polyCalc(): QA {
  const t = rnd(0, 3)
  if (t === 0) {
    const a = nz(-6, 6)
    const b = nz(-6, 6)
    const c = nz(-6, 6)
    const d = nz(-6, 6)
    const right = $(poly([[a - c, 'a'], [b - d, 'b']]))
    return qa(`${$(`(${poly([[a, 'a'], [b, 'b']])}) - (${poly([[c, 'a'], [d, 'b']])})`)} を計算すると？`, right, [$(poly([[a + c, 'a'], [b + d, 'b']])), $(poly([[a - c, 'a'], [b + d, 'b']])), $(poly([[a + c, 'a'], [b - d, 'b']]))], 'ひく式のかっこを外すと、符号がすべて変わる。', (k) => $(poly([[a - c + k, 'a'], [b - d, 'b']])))
  }
  if (t === 1) {
    const a = rnd(2, 6)
    const b = rnd(2, 6)
    const right = $(`${a * b}a^{2}b`)
    return qa(`${$(`${a}ab \\times ${b}a`)} を計算すると？`, right, [$(`${a + b}a^{2}b`), $(`${a * b}ab`), $(`${a * b}a^{2}b^{2}`)])
  }
  if (t === 2) {
    const a = rnd(2, 6)
    const k = rnd(2, 5)
    const right = $(`${k}a`)
    return qa(`${$(`${a * k}a^{2}b \\div ${a}ab`)} を計算すると？`, right, [$(`${k}ab`), $(`${a * k - a}a`), $(`${k}a^{2}`)], '係数どうし・文字どうしでわる。')
  }
  // 等式の変形
  const a = rnd(2, 6)
  const b = rnd(2, 6)
  const c = b * rnd(1, 6)
  const cx = (u: number, v: number) => {
    const t = frac(u, v)
    return t === '1' ? '' : t === '-1' ? '-' : t
  }
  const right = $(`y = ${cx(-a, b)}x + ${c / b}`)
  return qa(`${$(`${a}x + ${b}y = ${c}`)} を y について解くと？`, right, [$(`y = ${cx(a, b)}x + ${c / b}`), $(`y = ${cx(-b, a)}x + ${frac(c, a)}`), $(`y = ${cx(-a, 1)}x + ${c - b}`)], `${a}x を移項して、両辺を ${b} でわる。`)
}

/** 2章 連立方程式 */
function simultaneous(): QA {
  let x = nz(-6, 6)
  let y = nz(-6, 6)
  let a1 = 0
  let b1 = 0
  let a2 = 0
  let b2 = 0
  do {
    a1 = nz(-5, 5)
    b1 = nz(-5, 5)
    a2 = nz(-5, 5)
    b2 = nz(-5, 5)
  } while (a1 * b2 - a2 * b1 === 0)
  if (Math.random() < 0.3) [x, y] = [y, x]
  const c1 = a1 * x + b1 * y
  const c2 = a2 * x + b2 * y
  const eq = (a: number, b: number, c: number) => `${poly([[a, 'x'], [b, 'y']])} = ${n(c)}`
  const ans = (u: number, v: number) => $(`x = ${n(u)},\\ y = ${n(v)}`)
  return qa(`連立方程式 ${$(`\\begin{cases} ${eq(a1, b1, c1)} \\\\ ${eq(a2, b2, c2)} \\end{cases}`)} を解くと？`, ans(x, y), [ans(y, x), ans(-x, y), ans(x, -y), ans(-x, -y)], '加減法か代入法で、1つの文字を消す。')
}

/** 3章 一次関数 */
function linearFn(): QA {
  const t = rnd(0, 3)
  const a = nz(-4, 4)
  const b = nz(-6, 6)
  const lin = (u: number, v: number) => $(`y = ${poly([[u, 'x'], [v, '']])}`)
  if (t === 0) {
    const x1 = rnd(-3, 2)
    const x2 = x1 + rnd(1, 4)
    return qa(`2点 $(${n(x1)},\\ ${n(a * x1 + b)})$、$(${n(x2)},\\ ${n(a * x2 + b)})$ を通る直線の式は？`, lin(a, b), [lin(-a, b), lin(a, -b), lin(b, a)], '傾き = y の増加量 ÷ x の増加量。それから1点を代入して切片を求める。', (k) => lin(a, b + k))
  }
  if (t === 1) {
    const d = rnd(2, 5)
    return numQA(`一次関数 ${lin(a, b)} で、x の値が ${d} 増加したときの y の増加量は？`, a * d, [a, a + d, b * d], '', '変化の割合 × x の増加量')
  }
  if (t === 2) {
    const x1 = nz(-3, 3)
    return qa(`傾きが ${n(a)} で、点 $(${n(x1)},\\ ${n(a * x1 + b)})$ を通る直線の式は？`, lin(a, b), [lin(a, a * x1 + b), lin(a, -b), lin(-a, b)], 'y = ax + b に傾きと点の座標を代入して b を求める。', (k) => lin(a, b + k))
  }
  return qa(`一次関数 ${lin(a, b)} のグラフの傾きと切片は？`, `傾き ${$(n(a))}、切片 ${$(n(b))}`, [`傾き ${$(n(b))}、切片 ${$(n(a))}`, `傾き ${$(n(-a))}、切片 ${$(n(b))}`, `傾き ${$(n(a))}、切片 ${$(n(-b))}`])
}

/** 4章 図形の調べ方：角と平行線・多角形の角 */
function angles(): QA {
  const t = rnd(0, 4)
  const deg = (v: number) => $(`${v}^\\circ`)
  const dq = (q: string, v: number, ws: number[], note?: string) => qa(q, deg(v), ws.map(deg), note, (k) => deg(v + k * 5))
  if (t === 0) {
    const k = rnd(5, 12)
    return dq(`${k}角形の内角の和は？`, 180 * (k - 2), [180 * k, 180 * (k - 1), 360], 'n角形の内角の和 = 180° × (n − 2)')
  }
  if (t === 1) {
    const k = pick([5, 6, 8, 9, 10, 12, 15, 18, 20])
    return dq(`正${k}角形の1つの外角の大きさは？`, 360 / k, [180 / k, (180 * (k - 2)) / k, 360 / (k - 1) === Math.floor(360 / (k - 1)) ? 360 / (k - 1) : 360 / k + 10], '多角形の外角の和は 360°')
  }
  if (t === 2) {
    const k = pick([5, 6, 8, 9, 10, 12])
    return dq(`正${k}角形の1つの内角の大きさは？`, (180 * (k - 2)) / k, [360 / k, (180 * k) / k + 0 === 180 ? 160 : 170, (180 * (k - 1)) / k === Math.floor((180 * (k - 1)) / k) ? (180 * (k - 1)) / k : 100], '内角の和 ÷ 角の数')
  }
  if (t === 3) {
    const a = rnd(30, 80)
    const b = rnd(30, 80)
    return dq(`三角形の2つの内角が ${a}° と ${b}° のとき、残りの角に隣り合う外角の大きさは？`, a + b, [180 - a - b, 180 - a, 360 - a - b], '三角形の外角は、それと隣り合わない2つの内角の和に等しい。')
  }
  const a = rnd(35, 145)
  return dq(`平行な2直線に1本の直線が交わってできる角のうち、1つの角が ${a}° のとき、その角の錯角の大きさは？`, a, [180 - a, 90 - (a % 90), a + 10], '平行線の錯角は等しい。')
}

/** 5章 図形の性質と証明：二等辺三角形・平行四辺形（計算＋性質） */
const SHAPE_FACTS: QA[] = [
  { q: '二等辺三角形の2つの底角は？', a: '等しい', wrong: ['足すと 90° になる', '頂角の2倍', '大きさは関係ない'] },
  { q: '二等辺三角形の頂角の二等分線は、底辺をどのように分ける？', a: '垂直に2等分する', wrong: ['3等分する', '斜めに2等分する', '分けない'] },
  { q: '直角三角形の合同条件の1つは？', a: '斜辺と1つの鋭角がそれぞれ等しい', wrong: ['3つの角がそれぞれ等しい', '斜辺だけが等しい', '直角以外の1つの角が等しい'] },
  { q: '直角三角形の合同条件のもう1つは？', a: '斜辺と他の1辺がそれぞれ等しい', wrong: ['2つの鋭角がそれぞれ等しい', '直角をはさむ1辺が等しい', '面積が等しい'] },
  { q: '平行四辺形の性質として正しいものは？', a: '2組の対辺はそれぞれ等しい', wrong: ['対角線の長さは必ず等しい', '4つの角はすべて直角', '対角線は必ず垂直に交わる'] },
  { q: '平行四辺形の対角線の性質は？', a: 'それぞれの中点で交わる', wrong: ['長さが等しい', '垂直に交わる', '交わらない'] },
  { q: '長方形の対角線の性質は？', a: '長さが等しく、それぞれの中点で交わる', wrong: ['垂直に交わり、長さはちがう', '交わらない', '一方だけが他方を2等分する'] },
  { q: 'ひし形の対角線の性質は？', a: '垂直に交わり、それぞれの中点で交わる', wrong: ['長さが必ず等しい', '平行になる', '中点では交わらない'] },
  { q: '正方形の対角線の性質は？', a: '長さが等しく、垂直に交わり、それぞれの中点で交わる', wrong: ['垂直だが長さはちがう', '長さは等しいが垂直ではない', '中点で交わらない'] },
  { q: '四角形が平行四辺形になるための条件として正しいものは？', a: '1組の対辺が平行でその長さが等しい', wrong: ['1組の対辺が平行', '2つの角が等しい', '対角線の長さが等しい'] },
  { q: '「AならばB」の仮定と結論を入れかえたものを何という？', a: '逆', wrong: ['裏', '対偶', '定義'] },
  { q: 'あることがらが成り立たない例を何という？', a: '反例', wrong: ['仮定', '定理', '逆'] },
  { q: '用語の意味をはっきり述べたものを何という？', a: '定義', wrong: ['定理', '仮定', '結論'] },
  { q: '証明されたことがらのうち、よく使われる重要なものを何という？', a: '定理', wrong: ['定義', '仮定', '反例'] },
]
function shapeProps(): QA {
  const t = rnd(0, 3)
  const deg = (v: number) => $(`${v}^\\circ`)
  if (t === 0) {
    const top = pick([20, 30, 36, 40, 44, 50, 56, 60, 70, 80, 90, 100, 110, 120])
    return qa(`二等辺三角形の頂角が ${top}° のとき、1つの底角の大きさは？`, deg((180 - top) / 2), [deg(180 - top), deg(top), deg(90 - top / 2 === (180 - top) / 2 ? top / 2 : 90 - top / 2)], '底角は等しいので (180° − 頂角) ÷ 2', (k) => deg((180 - top) / 2 + k * 5))
  }
  if (t === 1) {
    const a = rnd(40, 140)
    return qa(`平行四辺形 ABCD で ∠A = ${a}° のとき、∠B の大きさは？`, deg(180 - a), [deg(a), deg(360 - a), deg(90)], '平行四辺形のとなり合う角の和は 180°', (k) => deg(180 - a + k * 5))
  }
  return pick(SHAPE_FACTS)
}

/** 7章 箱ひげ図：四分位数 */
function quartile(): QA {
  const len = pick([7, 8, 9, 10, 11])
  const xs = Array.from({ length: len }, () => rnd(1, 30)).sort((a, b) => a - b)
  const med = (a: number[]) => (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2)
  const half = Math.floor(len / 2)
  const lower = xs.slice(0, half)
  const upper = xs.slice(len - half)
  const q1 = med(lower)
  const q3 = med(upper)
  const t = rnd(0, 2)
  const f = (v: number) => $(`${v}`)
  const list = $(xs.join(',\\ '))
  if (t === 0) return qa(`データ ${list} の第1四分位数は？`, f(q1), [f(med(xs)), f(q3), f(xs[0])], 'データを小さい順に並べ、前半の中央値。', (k) => f(q1 + k))
  if (t === 1) return qa(`データ ${list} の第3四分位数は？`, f(q3), [f(med(xs)), f(q1), f(xs[len - 1])], 'データを小さい順に並べ、後半の中央値。', (k) => f(q3 + k))
  return qa(`データ ${list} の四分位範囲は？`, f(q3 - q1), [f(xs[len - 1] - xs[0]), f(q3), f(med(xs) - q1)], '四分位範囲 = 第3四分位数 − 第1四分位数', (k) => f(q3 - q1 + k))
}

/** 6章 確率（4択トレーニングの確率と同じ） */

const M = (id: string, grade: string, chapter: string, label: string, gen: () => QA) => ({ id, subject: 'math' as const, field: grade === '中1' ? '中1（未来へひろがる数学1）' : '中2（未来へひろがる数学2）', label: `${chapter} ${label}`, grade, chapter: `${grade}・${chapter}`, items: [], gen, tex: true })

registerUnits([
  M('m1_signed', '中1', '1章', '正の数・負の数', signedCalc),
  M('m1_letter', '中1', '2章', '文字の式', letterExpr),
  M('m1_eq', '中1', '3章', '方程式', equation),
  M('m1_prop', '中1', '4章', '変化と対応（比例・反比例）', proportion),
  M('m1_plane', '中1', '5章', '平面図形（おうぎ形）', sector),
  M('m1_solid', '中1', '6章', '空間図形（体積・表面積）', solid),
  M('m1_data', '中1', '7章', 'データの活用', dataRep),
  M('m2_poly', '中2', '1章', '式の計算', polyCalc),
  M('m2_simul', '中2', '2章', '連立方程式', simultaneous),
  M('m2_linear', '中2', '3章', '一次関数', linearFn),
  M('m2_angle', '中2', '4章', '図形の調べ方（角と平行線・多角形）', angles),
  M('m2_shape', '中2', '5章', '図形の性質と証明（三角形・四角形）', shapeProps),
  M('m2_p1', '中2', '6章', '確率① 確率の意味', PROB_GENS.meaning),
  M('m2_p2', '中2', '6章', '確率② 場合の数（樹形図・並べ方・組み合わせ）', PROB_GENS.cases),
  M('m2_p3', '中2', '6章', '確率③ 確率の求め方（さいころ・カード・玉・くじ）', PROB_GENS.basic),
  M('m2_p4', '中2', '6章', '確率④ 2つのさいころ', PROB_GENS.twoDice),
  M('m2_p5', '中2', '6章', '確率⑤ 硬貨・じゃんけん・くじ・玉を2つ以上', PROB_GENS.multi),
  M('m2_p6', '中2', '6章', '確率⑥ 起こらない確率（少なくとも）', PROB_GENS.complement),
  M('m2_prob', '中2', '6章', '場合の数と確率（まとめ）', mixedProb),
  M('m2_box', '中2', '7章', '箱ひげ図とデータの活用', quartile),
])
