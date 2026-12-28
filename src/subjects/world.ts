/**
 * 世界の国（国旗・州）の一問一答。196か国から自動で作る（src/social/countries.ts）。
 * 練習・確認テスト・バトル・宿題に出る（今日の1問は決まった問題だけなので出ない）
 */
import { COUNTRIES, REGION_ORDER, type Country } from '../social/countries'
import { registerUnits, type QA } from './units'

const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]
const shuffled = <T>(xs: T[]) => [...xs].sort(() => Math.random() - 0.5)

/** まちがいの選択肢：同じ州の国から（少なければほかの州からも） */
function others(c: Country, n: number) {
  const same = shuffled(COUNTRIES.filter((x) => x.region === c.region && x.i !== c.i))
  const rest = shuffled(COUNTRIES.filter((x) => x.region !== c.region))
  return [...same, ...rest].slice(0, n).map((x) => x.name)
}

const FIELD = '地理 世界の国（国旗・州）'
registerUnits([
  {
    id: 'w_flag',
    subject: 'social',
    field: FIELD,
    label: '国旗クイズ（国旗を見て国名）',
    grade: '中1',
    chapter: '地理・世界の国',
    items: [],
    gen: (): QA => {
      const c = pick(COUNTRIES)
      return { q: 'この国旗はどこの国？', a: c.name, wrong: others(c, 3), flag: c.a2, note: `${c.name}（${c.region}・${c.area}）` }
    },
  },
  {
    id: 'w_shu',
    subject: 'social',
    field: FIELD,
    label: 'その国はどの州？',
    grade: '中1',
    chapter: '地理・世界の国',
    items: [],
    gen: (): QA => {
      const c = pick(COUNTRIES)
      return {
        q: `${c.name}はどの州にある国？`,
        a: c.region,
        wrong: shuffled(REGION_ORDER.filter((r) => r !== c.region)).slice(0, 3),
        flag: c.a2,
        note: `${c.name}は${c.region}（${c.area}）の国です。`,
      }
    },
  },
])
