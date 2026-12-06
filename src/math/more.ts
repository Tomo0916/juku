/** 数学：方程式・分数・文字式・確率（4択の問題は TeX の文字で返す） */
import { shuffle } from '../quiz'

import { mixedProb } from './prob'
import type { Viz } from '../subjects/units'

export type ChoiceKind = 'frac' | 'expr' | 'prob'
export const CHOICE_INFO: Record<ChoiceKind, { label: string; detail: string; grade: string }> = {
  frac: { label: '分数の計算', detail: 'たし算・ひき算・かけ算・わり算', grade: '小学校' },
  expr: { label: '文字式', detail: '同類項をまとめる・かっこを外す', grade: '中1' },
  prob: { label: '確率', detail: 'さいころ・コイン・くじ・玉', grade: '中2' },
}
export const CHOICE_KINDS = Object.keys(CHOICE_INFO) as ChoiceKind[]

export interface ChoiceQ {
  kind: ChoiceKind
  /** 問題文（$…$ は数式） */
  prompt: string
  choices: string[]
  answer: string
  note?: string
  /** 解説の図（確率） */
  viz?: Viz
}

const rnd = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1))
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a))

// ---------- 分数 ----------
type F = [number, number]
const red = ([n, d]: F): F => {
  if (d < 0) return red([-n, -d])
  const g = gcd(n, d) || 1
  return [n / g, d / g]
}
const tex = (f: F) => {
  const [n, d] = red(f)
  if (d === 1) return `$${n}$`
  return n < 0 ? `$-\\dfrac{${-n}}{${d}}$` : `$\\dfrac{${n}}{${d}}$`
}
const key = (f: F) => red(f).join('/')
const add = (a: F, b: F): F => red([a[0] * b[1] + b[0] * a[1], a[1] * b[1]])
const sub = (a: F, b: F): F => red([a[0] * b[1] - b[0] * a[1], a[1] * b[1]])
const mul = (a: F, b: F): F => red([a[0] * b[0], a[1] * b[1]])
const div = (a: F, b: F): F => red([a[0] * b[1], a[1] * b[0]])
const ftex = (f: F) => tex(f).slice(1, -1)

/** 正解と、よくあるまちがいから4つの選択肢（値がちがうもの）をつくる */
function choicesOf(right: F, wrongs: F[]): { choices: string[]; answer: string } {
  const seen = new Set([key(right)])
  const out: F[] = []
  for (const w of wrongs) {
    if (w[1] === 0 || seen.has(key(w)) || w[0] <= 0) continue
    seen.add(key(w))
    out.push(w)
    if (out.length === 3) break
  }
  for (let k = 1; out.length < 3 && k < 30; k++) {
    const w = red([right[0] + k, right[1] + (k % 2)])
    if (!seen.has(key(w)) && w[0] > 0 && (right[0] >= right[1] || w[0] < w[1])) {
      seen.add(key(w))
      out.push(w)
    }
  }
  return { choices: shuffle([tex(right), ...out.map(tex)]), answer: tex(right) }
}

function makeFrac(): ChoiceQ {
  const f = (): F => {
    const d = rnd(2, 9)
    return red([rnd(1, d - 1), d])
  }
  let a = f()
  let b = f()
  const op = rnd(0, 3)
  if (op === 1 && a[0] / a[1] <= b[0] / b[1]) [a, b] = [b, a]
  if (op === 1 && key(a) === key(b)) a = red([a[0] + a[1], a[1]])
  const sym = ['+', '-', '\\times', '\\div'][op]
  const right = [add, sub, mul, div][op](a, b)
  // よくあるまちがい：分子どうし・分母どうしをたす など
  const wrongs: F[] = [
    red([a[0] + b[0], a[1] + b[1]]),
    op === 3 ? mul(a, b) : div(a, b),
    op === 0 ? sub(a, b) : add(a, b),
    red([Math.abs(a[0] - b[0]) || 1, a[1] * b[1]]),
  ]
  return { kind: 'frac', prompt: `$${ftex(a)} ${sym} ${ftex(b)}$ を計算すると？`, ...choicesOf(right, wrongs) }
}

// ---------- 文字式 ----------
const term = (c: number, v: string, first: boolean) => {
  if (c === 0) return ''
  const sign = c < 0 ? (first ? '-' : ' - ') : first ? '' : ' + '
  const a = Math.abs(c)
  return `${sign}${a === 1 && v ? '' : a}${v}`
}
const lin = (a: number, b: number) => {
  const s = term(a, 'x', true) + term(b, '', a === 0)
  return `$${s || '0'}$`
}

function makeExpr(): ChoiceQ {
  const t = rnd(0, 2)
  let prompt = ''
  let R: [number, number] = [0, 0]
  let W: [number, number][] = []
  if (t === 0) {
    // ax + b + cx + d
    const a = rnd(2, 9) * (Math.random() < 0.3 ? -1 : 1)
    const c = rnd(1, 9) * (Math.random() < 0.5 ? -1 : 1)
    const b = rnd(1, 9) * (Math.random() < 0.5 ? -1 : 1)
    const d = rnd(1, 9) * (Math.random() < 0.5 ? -1 : 1)
    prompt = `$${term(a, 'x', true)}${term(b, '', false)}${term(c, 'x', false)}${term(d, '', false)}$ を簡単にすると？`
    R = [a + c, b + d]
    W = [[a - c, b + d], [a + c, b - d], [a + c + b + d, 0], [a + b, c + d]]
  } else if (t === 1) {
    // a(x + b)
    const a = rnd(2, 9) * (Math.random() < 0.3 ? -1 : 1)
    const b = rnd(1, 9) * (Math.random() < 0.5 ? -1 : 1)
    prompt = `$${a < 0 ? `-${-a}` : a}(x${term(b, '', false)})$ のかっこを外すと？`
    R = [a, a * b]
    W = [[a, b], [a, -a * b], [1, a * b], [-a, a * b]]
  } else {
    // a(x + b) + c(x + d)
    const a = rnd(2, 5)
    const b = rnd(1, 6)
    const c = rnd(2, 5) * (Math.random() < 0.5 ? -1 : 1)
    const d = rnd(1, 6) * (Math.random() < 0.5 ? -1 : 1)
    prompt = `$${a}(x + ${b}) ${c < 0 ? '-' : '+'} ${Math.abs(c)}(x${term(d, '', false)})$ を計算すると？`
    R = [a + c, a * b + c * d]
    W = [[a + c, a * b - c * d], [a - c, a * b + c * d], [a + c, b + d], [a + c, a * b + d]]
  }
  const seen = new Set([R.join()])
  const ws: [number, number][] = []
  for (const w of [...W, [R[0] + 1, R[1]], [R[0], R[1] + 1], [R[0] - 1, R[1]], [R[0], R[1] - 2], [R[0] + 2, R[1] + 1]] as [number, number][]) {
    if (seen.has(w.join())) continue
    seen.add(w.join())
    ws.push(w)
    if (ws.length === 3) break
  }
  const right = lin(R[0], R[1])
  return { kind: 'expr', prompt, choices: shuffle([right, ...ws.map(([x, y]) => lin(x, y))]), answer: right }
}

// ---------- 確率 ----------
function makeProb(): ChoiceQ {
  // 中2・6章の問題（src/math/prob.ts）からまぜて出す
  const x = mixedProb()
  const choices = [x.a, ...x.wrong]
  for (let i = choices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[choices[i], choices[j]] = [choices[j], choices[i]]
  }
  return { kind: 'prob', prompt: x.q, note: x.note, choices, answer: x.a, viz: x.viz }
}

export function makeChoice(kind: ChoiceKind): ChoiceQ {
  return kind === 'frac' ? makeFrac() : kind === 'expr' ? makeExpr() : makeProb()
}
