/**
 * 確認テスト：単元ごとに10問。8割以上で合格 → Lv が上がり、教科ごとの装備が強くなる。
 * 「たくさん遊んだ量」ではなく「できるようになったこと」で増える（SQL練習アプリと同じ考え方）。
 */
import { supabase } from './supabase'
import { CALC_INFO, CALC_KINDS, type CalcKind, makeCalc } from './math/calc'
import { makeProof } from './math/proof'
import { CHOICE_INFO, CHOICE_KINDS, makeChoice } from './math/more'
import { meaningText, pickDistractors, shuffle } from './quiz'
import { GEO_INFO, type GeoKind, type GeoQ, REGIONS, makeGeo } from './social/geo'
import { UNITS, makeUnitQ, type Viz } from './subjects/units'
import type { Word } from './types'

export type CheckSubject = 'english' | 'math' | 'social' | 'science' | 'japanese'
export const CHECK_COUNT = 10
export const PASS_RATE = 0.8

export interface CheckQ {
  prompt: string
  /** 数式（$…$）を含む */
  tex?: boolean
  figure?: string
  /** 国旗（ISO 2文字） */
  flag?: string
  /** 解説の図（確率） */
  viz?: Viz
  geo?: GeoQ
  choices?: string[]
  /** 数字で答える問題 */
  number?: number
  minus?: boolean
  answer: string
  note?: string
}
export interface CheckUnit {
  id: string
  subject: CheckSubject
  label: string
  make: () => CheckQ
}

/** いま使える確認テストの一覧 */
export function checkUnits(words: Word[]): CheckUnit[] {
  const out: CheckUnit[] = []
  const main = words.filter((w) => w.round <= 12)
  for (const r of [...new Set(main.map((w) => w.round))].sort((a, b) => a - b)) {
    const ws = main.filter((w) => w.round === r)
    out.push({
      id: `en:r${r}`,
      subject: 'english',
      label: `ROUND ${r}（No.${Math.min(...ws.map((w) => w.id))}〜${Math.max(...ws.map((w) => w.id))}）`,
      make: () => {
        const w = ws[Math.floor(Math.random() * ws.length)]
        const wrong = pickDistractors(w, main, 3, meaningText).map(meaningText)
        return { prompt: `「${w.word}」の意味は？`, choices: shuffle([meaningText(w), ...wrong]), answer: meaningText(w) }
      },
    })
  }
  for (const k of CALC_KINDS) {
    out.push({
      id: `math:${k}`,
      subject: 'math',
      label: `${CALC_INFO[k].label}（${CALC_INFO[k].grade}）`,
      make: () => {
        const c = makeCalc(k as CalcKind)
        return { prompt: c.ask ? `${c.text}　${c.ask.replace(' =', '')}` : c.text, number: c.answer, minus: k === 'signed' || k === 'eq', answer: String(c.answer) }
      },
    })
  }
  for (const k of CHOICE_KINDS) {
    out.push({
      id: `math:${k}`,
      subject: 'math',
      label: `${CHOICE_INFO[k].label}（${CHOICE_INFO[k].grade}）`,
      make: () => {
        const c = makeChoice(k)
        return { prompt: c.prompt, tex: true, choices: c.choices, answer: c.answer, note: c.note }
      },
    })
  }
  out.push({
    id: 'math:proof',
    subject: 'math',
    label: '図形の証明・合同（中2）',
    make: () => {
      const kinds = ['pcond', 'preason', 'pcorr'] as const
      const p = makeProof(kinds[Math.floor(Math.random() * 3)])
      return { prompt: p.prompt, tex: true, figure: p.figure, choices: p.choices.map((c) => c.label), answer: p.choices.find((c) => c.correct)!.label, note: p.explain }
    },
  })
  for (const r of REGIONS) {
    out.push({
      id: `geo:${r.key}`,
      subject: 'social',
      label: `日本地理：${r.label}`,
      make: () => {
        const ks = Object.keys(GEO_INFO) as GeoKind[]
        const g = makeGeo(ks[Math.floor(Math.random() * ks.length)], [r.key])
        return { prompt: g.prompt, geo: g, choices: g.choices, answer: g.answer, note: g.note }
      },
    })
  }
  for (const u of UNITS) {
    out.push({
      id: `unit:${u.id}`,
      subject: u.subject,
      label: `${u.field}：${u.label}`,
      make: () => {
        const q = makeUnitQ([u.id])
        return { prompt: q.prompt, tex: q.tex, choices: q.choices, answer: q.answer, note: q.note, viz: q.viz, flag: q.flag }
      },
    })
  }
  return out
}

/** 10問（同じ問題はなるべく出さない） */
export function makeCheck(u: CheckUnit): CheckQ[] {
  const out: CheckQ[] = []
  for (let i = 0; i < 60 && out.length < CHECK_COUNT; i++) {
    const q = u.make()
    if (!out.some((x) => x.prompt === q.prompt && x.answer === q.answer)) out.push(q)
  }
  while (out.length < CHECK_COUNT) out.push(u.make())
  return out
}

export async function sendCheck(unit: string, correct: number, total: number) {
  if (!supabase) return false
  const { data, error } = await supabase.rpc('check_result', { p_unit: unit, p_correct: correct, p_total: total })
  if (error) throw new Error(error.message)
  return !!data
}

// ---------- 装備と Lv ----------

export const GEAR: Record<CheckSubject, { name: string; icon: string }> = {
  english: { name: '魔法の本', icon: 'book' },
  math: { name: '剣', icon: 'sword' },
  social: { name: '盾', icon: 'shield' },
  science: { name: '杖', icon: 'wand' },
  japanese: { name: '筆', icon: 'brush' },
}
export const TIERS = [
  { name: 'なし', color: '#bbb' },
  { name: '木の', color: '#a0663f' },
  { name: '鉄の', color: '#8a93a0' },
  { name: '銀の', color: '#c9d1dc' },
  { name: '金の', color: '#ffc61a' },
  { name: '伝説の', color: 'rainbow' },
]
/** 教科の合格数 → 段階（1つ合格で木、4分の1で鉄、半分で銀、4分の3で金、全部で伝説） */
export function tierOf(passed: number, total: number) {
  if (!passed || !total) return 0
  const r = passed / total
  return r >= 1 ? 5 : r >= 0.75 ? 4 : r >= 0.5 ? 3 : r >= 0.25 ? 2 : 1
}
export const levelOf = (passes: Record<string, number>) => 1 + Object.keys(passes).length
