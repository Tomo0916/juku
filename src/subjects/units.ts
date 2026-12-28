/** 一問一答の単元（理科・国語・社会の歴史や世界地理など）。中身は subjects/*.ts で足していく */
import { shuffle } from '../quiz'

export type UnitSubject = 'science' | 'japanese' | 'social' | 'math'
export interface QA {
  q: string
  a: string
  wrong: string[]
  note?: string
  /** 解説の図（確率の表・樹形図など） */
  viz?: Viz
  /** 問題といっしょに見せる国旗（ISO 2文字） */
  flag?: string
}

/** 解説の図 */
export type Viz =
  // 表（2つのさいころ・じゃんけんなど）：hit[r][c] が条件に合うところ
  | { t: 'grid'; rowTitle: string; colTitle: string; rows: string[]; cols: string[]; hit: boolean[][] }
  // 樹形図：葉ごとの道すじ（左から順に）と、条件に合うか
  | { t: 'tree'; heads: string[]; paths: string[][]; hit: boolean[] }
  // ものの集まり（玉・カード・くじ・さいころの目）：1つ取り出す
  | { t: 'items'; items: { label: string; color?: string; hit: boolean }[] }
  // 組の一覧（同時に2つ取り出す）
  | { t: 'pairs'; pairs: { a: { label: string; color?: string }; b: { label: string; color?: string }; hit: boolean }[] }
export interface Unit {
  id: string
  subject: UnitSubject
  /** 分野（例：理科の「生物」、社会の「歴史」） */
  field: string
  label: string
  grade: string
  /** 決まった問題（一問一答） */
  items: QA[]
  /** 自動で問題を作る単元（数学など）。あれば items より優先 */
  gen?: () => QA
  /** 問題文・選択肢に数式（$…$）がある */
  tex?: boolean
  /** 教科書の章（例：「中2・3章」）。並び順にも使う */
  chapter?: string
}

export const UNITS: Unit[] = []
export function registerUnits(us: Unit[]) {
  for (const u of us) if (!UNITS.some((x) => x.id === u.id)) UNITS.push(u)
}

export interface UnitQ {
  key: string
  unit: string
  tex?: boolean
  prompt: string
  choices: string[]
  answer: string
  note?: string
  viz?: Viz
  flag?: string
}
/** 単元から1問（choices は4つ） */
export function makeUnitQ(unitIds: string[]): UnitQ {
  const us = UNITS.filter((u) => unitIds.includes(u.id))
  const u = us[Math.floor(Math.random() * us.length)] ?? UNITS[0]
  const it = u.gen ? u.gen() : u.items[Math.floor(Math.random() * u.items.length)]
  return { key: `${u.id}:${it.q}${it.flag ? `:${it.flag}` : ''}`, unit: u.id, tex: u.tex, prompt: it.q, choices: shuffle([it.a, ...it.wrong.slice(0, 3)]), answer: it.a, note: it.note, viz: it.viz, flag: it.flag }
}

/** 単元の問題数（自動の単元は「∞」） */
export const unitSize = (u: Unit) => (u.gen ? '自動' : `${u.items.length}問`)

/**
 * 一問一答を、1行1問の文字で書く：「問題|正解|まちがい1|まちがい2|まちがい3|解説（なくてもよい）」
 * 空の行と # で始まる行は飛ばす
 */
export function lines(text: string): QA[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const [q, a, w1, w2, w3, note] = l.split('|').map((s) => s.trim())
      return { q, a, wrong: [w1, w2, w3], note: note || undefined }
    })
}
