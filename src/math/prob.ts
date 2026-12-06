/**
 * 中2・6章「場合の数と確率」（啓林館『未来へひろがる数学2』）の問題を自動で作る。
 * 答えはすべて、起こりうる場合を全部書き出して数えて出す（式で計算しない）ので、まちがいがない。
 * 返す形は一問一答（QA）。分数は $\dfrac{}{}$。
 */
import type { QA, Viz } from '../subjects/units'

const rnd = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1))
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a))
type F = [number, number]
const red = ([n, d]: F): F => {
  const g = gcd(n, d) || 1
  return [n / g, d / g]
}
const tex = (f: F) => {
  const [n, d] = red(f)
  return d === 1 ? `$${n}$` : `$\\dfrac{${n}}{${d}}$`
}
const pctNum = (n: number) => `$${n}$`

/** 正解の分数と、まちがいの分数の候補から QA を作る（重なり・1より大きいものは除く） */
function fq(q: string, right: F, wrongs: F[], note: string, viz?: Viz): QA {
  const r = red(right)
  const seen = new Set([r.join('/')])
  const out: string[] = []
  const push = (f: F) => {
    if (f[1] <= 0 || f[0] <= 0 || f[0] >= f[1]) return
    const g = red(f)
    const k = g.join('/')
    if (seen.has(k)) return
    seen.add(k)
    out.push(tex(g))
  }
  wrongs.forEach(push)
  for (let k = 1; out.length < 3 && k < 40; k++) push([r[0] + (k % 2 ? k : -k), r[1]])
  for (let k = 1; out.length < 3 && k < 40; k++) push([r[0], r[1] + k])
  return { q, a: tex(r), wrong: out.slice(0, 3), note, viz }
}
/** 数の答え（場合の数） */
function nq(q: string, right: number, wrongs: number[], note: string, viz?: Viz): QA {
  const seen = new Set([right])
  const out: string[] = []
  for (const w of [...wrongs, right + 1, right * 2, right - 1, right + 2, Math.max(1, right / 2)]) {
    if (w > 0 && Number.isInteger(w) && !seen.has(w)) {
      seen.add(w)
      out.push(pctNum(w))
    }
    if (out.length === 3) break
  }
  return { q, a: pctNum(right), wrong: out, note, viz }
}

/** 標本空間を全部書き出して数える */
function countIf<T>(all: T[], f: (x: T) => boolean) {
  return all.filter(f).length
}
const D = [1, 2, 3, 4, 5, 6]
const DICE2 = D.flatMap((a) => D.map((b) => [a, b] as [number, number]))
/** n 個から順番に k 個（同じものは選ばない） */
function perms<T>(a: T[], k: number): T[][] {
  if (k === 0) return [[]]
  return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)], k - 1).map((r) => [x, ...r]))
}
/** n 個から k 個の組（順番なし） */
function combs<T>(a: T[], k: number): T[][] {
  if (k === 0) return [[]]
  if (a.length < k) return []
  const [h, ...t] = a
  return [...combs(t, k - 1).map((r) => [h, ...r]), ...combs(t, k)]
}
const NAMES = ['A', 'B', 'C', 'D', 'E', 'F']
const isPrime = (n: number) => n >= 2 && [...Array(n).keys()].slice(2).every((k) => n % k)

// ---------- 図 ----------
const DN = D.map(String)
/** 2つのさいころの表 */
const dice2Viz = (f: (a: number, b: number) => boolean): Viz => ({ t: 'grid', rowTitle: '大', colTitle: '小', rows: DN, cols: DN, hit: D.map((a) => D.map((b) => f(a, b))) })
/** 樹形図（順に選ぶ） */
const treeViz = (heads: string[], paths: string[][], hit: (p: string[]) => boolean): Viz => ({ t: 'tree', heads, paths, hit: paths.map(hit) })
const BALL_COLOR: Record<string, string> = { 赤: '#e05252', 白: '#f4f1ea', 青: '#4a7bd8' }
/** 硬貨 k 枚の樹形図 */
const coinTree = (k: number, hit: (p: string[]) => boolean): Viz => {
  let paths: string[][] = [[]]
  for (let i = 0; i < k; i++) paths = paths.flatMap((p) => [[...p, '表'], [...p, '裏']])
  return treeViz([...Array(k).keys()].map((i) => `${i + 1}枚目`), paths, hit)
}
/** 玉の名前（赤1・白2 など）と色 */
const ballLabel = (id: string, all: string[]) => {
  const col = id[0]
  const no = all.filter((x) => x[0] === col).indexOf(id) + 1
  return { label: `${col}${no}`, color: BALL_COLOR[col] }
}

// ============ ① 確率の意味（多数回の試行・同様に確からしい） ============
const MEANING: QA[] = [
  { q: 'あることがらの起こりやすさの程度を表す数を何という？', a: '確率', wrong: ['相対度数', '度数', '割合の和'] },
  { q: '多くの回数の実験をくり返すと、相対度数はどうなっていく？', a: 'ある一定の値に近づいていく', wrong: ['どんどん大きくなる', '0に近づく', '毎回ばらばらで決まらない'] },
  { q: 'どの場合が起こることも同じ程度に期待できることを何という？', a: '同様に確からしい', wrong: ['必ず起こる', '確率が0', '相対度数が等しい'] },
  { q: '必ず起こることがらの確率は？', a: '$1$', wrong: ['$0$', '$\\dfrac{1}{2}$', '$100$'] },
  { q: '決して起こらないことがらの確率は？', a: '$0$', wrong: ['$1$', '$-1$', '$\\dfrac{1}{2}$'] },
  { q: '確率 p のとる値の範囲は？', a: '$0 \\leqq p \\leqq 1$', wrong: ['$0 < p < 1$', '$-1 \\leqq p \\leqq 1$', '$0 \\leqq p \\leqq 100$'] },
  { q: '1個のさいころを6回投げたとき、1の目について正しいのは？', a: '1回も出ないこともある', wrong: ['必ず1回出る', '必ず1回以上出る', '6回目には必ず出る'], note: '確率 1/6 は「6回に1回必ず」という意味ではない。多くの回数で、およそ 1/6 の割合で出るということ。' },
  { q: '硬貨を投げて3回続けて表が出た。4回目に表が出る確率は？', a: '$\\dfrac{1}{2}$', wrong: ['$\\dfrac{1}{16}$', '$\\dfrac{1}{4}$', '0（もう出ない）'], note: '前の結果は次の結果に影響しない。毎回 1/2。' },
  { q: '画びょうの上向き・下向きのように、同様に確からしいとはいえないものの確率はどう求める？', a: '多数回の実験の相対度数から求める', wrong: ['必ず 1/2 とする', '求めることはできない', '1回投げた結果で決める'] },
]
function meaning(): QA {
  const t = rnd(0, 3)
  if (t === 0) return pick(MEANING)
  if (t === 1) {
    const n = pick([500, 1000, 2000])
    const r = pick([0.38, 0.42, 0.55, 0.58, 0.62, 0.65, 0.71])
    const k = Math.round(n * r)
    return { q: `ある画びょうを${n}回投げたら、上向きが${k}回だった。上向きになる確率はおよそいくつと考えられる？`, a: `$${r}$`, wrong: [`$${Math.round((1 - r) * 100) / 100}$`, '$0.5$', `$${k}$`], note: `相対度数 ${k} ÷ ${n} = ${r} を確率と考える。` }
  }
  if (t === 2) {
    const n = pick([300, 600, 1200, 1800])
    return nq(`1個のさいころを${n}回投げると、1の目はおよそ何回出ると考えられる？`, n / 6, [n / 2, n / 3, 6, n / 12], `確率 1/6 なので、${n} × 1/6 = ${n / 6}（およそ）。`)
  }
  const r = pick([0.2, 0.25, 0.3, 0.4])
  const n = pick([200, 400, 500, 1000])
  return nq(`ある実験で、Aが起こる確率は ${r} とわかっている。${n}回実験すると、Aはおよそ何回起こると考えられる？`, n * r, [n * (1 - r), n / 2, Math.round(n * r * 2)], `${n} × ${r} = ${n * r}。`)
}

// ============ ② 場合の数（樹形図・並べ方・組み合わせ） ============
function cases(): QA {
  const t = rnd(0, 6)
  if (t === 0) {
    const n = rnd(3, 5)
    const all = perms(NAMES.slice(0, n), n).length
    return nq(`${NAMES.slice(0, n).join('・')}の${n}人がリレーで走る順番を決める。順番は全部で何通り？`, all, [n * n, all / 2, n * (n - 1)], `樹形図をかくと、1番目が${n}通り、2番目が${n - 1}通り…なので ${[...Array(n).keys()].map((i) => n - i).join(' × ')} = ${all}通り。`, n <= 4 ? treeViz([...Array(n).keys()].map((i) => `${i + 1}番`), perms(NAMES.slice(0, n), n), () => true) : undefined)
  }
  if (t === 1) {
    const n = rnd(4, 6)
    const all = perms(NAMES.slice(0, n), 2).length
    return nq(`${n}人の中から、委員長と副委員長を1人ずつ選ぶ。選び方は何通り？`, all, [all / 2, n * n, n * 2], `委員長が${n}通り、そのそれぞれに副委員長が${n - 1}通りなので ${n} × ${n - 1} = ${all}通り（順番がある）。`, treeViz(['委員長', '副委員長'], perms(NAMES.slice(0, n), 2), () => true))
  }
  if (t === 2) {
    const n = rnd(4, 6)
    const all = combs(NAMES.slice(0, n), 2).length
    return nq(`${n}人の中から、そうじ当番を2人選ぶ。選び方は何通り？`, all, [all * 2, n * n, n * 2], `順番がないので、委員長・副委員長のときの ${all * 2}通り を 2 でわって ${all}通り（「AとB」と「BとA」は同じ）。`, { t: 'pairs', pairs: combs(NAMES.slice(0, n), 2).map(([a, b]) => ({ a: { label: a }, b: { label: b }, hit: true })) })
  }
  if (t === 3) {
    const n = rnd(4, 6)
    const all = combs(NAMES.slice(0, n), 2).length
    return nq(`${n}チームが、どのチームとも1回ずつ試合をする（総当たり）。試合は全部で何試合？`, all, [all * 2, n * (n - 1) * 2, n * 2], `2チームの組み合わせの数。${n} × ${n - 1} ÷ 2 = ${all}試合。`, { t: 'pairs', pairs: combs(NAMES.slice(0, n), 2).map(([a, b]) => ({ a: { label: a }, b: { label: b }, hit: true })) })
  }
  if (t === 4) {
    const hasZero = Math.random() < 0.5
    const cards = hasZero ? [0, 1, 2, 3] : [1, 2, 3, 4]
    const k = pick([2, 3])
    const all = perms(cards, k).filter((p) => p[0] !== 0).length
    const naive = perms(cards, k).length
    return nq(`${cards.join('、')}の4枚のカードから${k}枚を並べて${k}けたの整数をつくる。整数は何通りできる？`, all, [naive, naive / 2, 4 ** k], hasZero ? `一番上の位に 0 は置けないので注意。上の位が${3}通り、そのあと…で ${all}通り。` : `一番上の位が4通り、次が3通り${k === 3 ? '、その次が2通り' : ''}で ${all}通り。`, treeViz(k === 2 ? ['十の位', '一の位'] : ['百の位', '十の位', '一の位'], perms(cards.map(String), k), (p) => p[0] !== '0'))
  }
  if (t === 5) {
    const k = rnd(2, 4)
    return nq(`${k}枚の硬貨を投げるとき、表・裏の出方は全部で何通り？`, 2 ** k, [k * 2, k + 1, 2 ** k / 2], `1枚ごとに2通りなので 2 を${k}回かけて ${2 ** k}通り。`, coinTree(k, () => true))
  }
  const k = rnd(1, 2)
  return nq(`大小${k + 1}個のさいころを投げるとき、目の出方は全部で何通り？`, 6 ** (k + 1), [6 * (k + 1), 6 + k + 1, 6 ** (k + 1) / 2], `6 を${k + 1}回かけて ${6 ** (k + 1)}通り。`, k === 1 ? dice2Viz(() => true) : undefined)
}

// ============ ③ 確率の求め方（1回取り出す・1個投げる） ============
function basic(): QA {
  const t = rnd(0, 4)
  if (t === 0) {
    const conds: [string, (v: number) => boolean][] = [
      ['偶数の目', (v) => v % 2 === 0],
      ['3の倍数の目', (v) => v % 3 === 0],
      ['4以上の目', (v) => v >= 4],
      ['素数の目', isPrime],
      ['6の約数の目', (v) => 6 % v === 0],
      ['5未満の目', (v) => v < 5],
    ]
    const [name, f] = pick(conds)
    const c = countIf(D, f)
    return fq(`1個のさいころを投げるとき、${name}が出る確率は？`, [c, 6], [[6 - c, 6], [1, 6], [c, 5]], `目の出方は6通りで、どれも同様に確からしい。${name}は ${D.filter(f).join('、')} の${c}通りなので ${c}/6。`, { t: 'items', items: D.map((v) => ({ label: `⚀⚁⚂⚃⚄⚅`[v - 1], hit: f(v) })) })
  }
  if (t === 1) {
    const n = pick([8, 9, 10, 12, 15, 20])
    const conds: [string, (v: number) => boolean][] = [
      ['偶数', (v) => v % 2 === 0],
      ['3の倍数', (v) => v % 3 === 0],
      ['素数', isPrime],
      [`${Math.ceil(n / 2)}以上`, (v) => v >= Math.ceil(n / 2)],
      ['4の倍数', (v) => v % 4 === 0],
    ]
    const [name, f] = pick(conds)
    const all = [...Array(n).keys()].map((i) => i + 1)
    const c = countIf(all, f)
    return fq(`1から${n}までの数字が1つずつ書かれた${n}枚のカードから1枚ひくとき、${name}のカードをひく確率は？`, [c, n], [[n - c, n], [1, n], [c, n - 1]], `カードは${n}通り。${name}は ${all.filter(f).join('、')} の${c}通り。`, { t: 'items', items: all.map((v) => ({ label: String(v), hit: f(v) })) })
  }
  if (t === 2) {
    const r = rnd(1, 5)
    const w = rnd(1, 5)
    const b = rnd(0, 4)
    const total = r + w + b
    const ask = pick(['赤玉', '白玉', '赤玉か白玉'] as const)
    const c = ask === '赤玉' ? r : ask === '白玉' ? w : r + w
    return fq(`袋の中に赤玉${r}個、白玉${w}個${b ? `、青玉${b}個` : ''}が入っている。1個取り出すとき、${ask}である確率は？`, [c, total], [[c, total - c || 1], [1, total], [total - c, total], [1, b ? 3 : 2]], `玉は全部で${total}個。どの玉が出ることも同様に確からしい。${ask}は${c}個。`, { t: 'items', items: [...Array(r).fill('赤'), ...Array(w).fill('白'), ...Array(b).fill('青')].map((col) => ({ label: col, color: BALL_COLOR[col], hit: ask === '赤玉か白玉' ? col !== '青' : ask === `${col}玉` })) })
  }
  if (t === 3) {
    const n = rnd(5, 15)
    const m = rnd(1, Math.min(5, n - 1))
    return fq(`${n}本のうち当たりが${m}本入っているくじがある。1本ひくとき、はずれる確率は？`, [n - m, n], [[m, n], [1, n], [n - m, m]], `はずれは ${n} − ${m} = ${n - m}本。または 1 − ${m}/${n}。`, { t: 'items', items: [...Array(n).keys()].map((i) => ({ label: i < m ? '当' : 'はずれ', hit: i >= m })) })
  }
  // トランプ（ジョーカーなし52枚）
  const conds: [string, number][] = [
    ['ハート', 13],
    ['絵札（J・Q・K）', 12],
    ['エース（A）', 4],
    ['赤いカード', 26],
    ['ハートの絵札', 3],
  ]
  const [name, c] = pick(conds)
  const SUITS = ['♠', '♥', '♦', '♣']
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
  const ok = (su: string, ra: string) =>
    name === 'ハート' ? su === '♥' : name === '絵札（J・Q・K）' ? 'JQK'.includes(ra) && ra !== '10' : name === 'エース（A）' ? ra === 'A' : name === '赤いカード' ? su === '♥' || su === '♦' : su === '♥' && 'JQK'.includes(ra) && ra !== '10'
  return fq(`ジョーカーを除く52枚のトランプから1枚ひくとき、${name}をひく確率は？`, [c, 52], [[1, 13], [c, 13], [1, 52], [c, 26]], `52枚のうち${name}は${c}枚。`, { t: 'grid', rowTitle: 'マーク', colTitle: '数', rows: SUITS, cols: RANKS, hit: SUITS.map((su) => RANKS.map((ra) => ok(su, ra))) })
}

// ============ ④ 2つのさいころ ============
function twoDice(): QA {
  const conds: [string, (a: number, b: number) => boolean][] = [
    [`出る目の和が${rnd(3, 11)}になる`, () => true],
    [`出る目の和が${rnd(4, 10)}以下になる`, () => true],
    ['同じ目が出る', (a, b) => a === b],
    ['出る目の積が奇数になる', (a, b) => (a * b) % 2 === 1],
    ['出る目の積が偶数になる', (a, b) => (a * b) % 2 === 0],
    [`出る目の差が${rnd(1, 3)}になる`, () => true],
    ['大きいさいころの目が小さいさいころの目より大きい', (a, b) => a > b],
    ['出る目の和が素数になる', (a, b) => isPrime(a + b)],
    ['出る目の積が12の約数になる', (a, b) => 12 % (a * b) === 0],
    ['一方の目がもう一方の目の約数になる', (a, b) => b % a === 0 || a % b === 0],
  ]
  let [name, f] = pick(conds)
  const m = name.match(/和が(\d+)になる/)
  if (m) f = (a, b) => a + b === Number(m[1])
  const m2 = name.match(/和が(\d+)以下/)
  if (m2) f = (a, b) => a + b <= Number(m2[1])
  const m3 = name.match(/差が(\d+)/)
  if (m3) f = (a, b) => Math.abs(a - b) === Number(m3[1])
  const c = countIf(DICE2, ([a, b]) => f(a, b))
  const lst = DICE2.filter(([a, b]) => f(a, b))
  const show = lst.length <= 8 ? `（${lst.map(([a, b]) => `(${a}, ${b})`).join('、')}）` : ''
  // 和が s のときの「和の種類（11通り）を分母にする」まちがい
  return fq(`大小2つのさいころを同時に投げるとき、${name}確率は？`, [c, 36], [[36 - c, 36], [c, 18], [1, 11], [c, 12], [c, 6]], `目の出方は 6 × 6 = 36通り（表をかくとわかりやすい）。条件に合うのは${c}通り${show}。だから ${c}/36。`, dice2Viz(f))
}

// ============ ⑤ 硬貨・くじ・玉を2つ以上（同時・順番・もどさない） ============
function multi(): QA {
  const t = rnd(0, 5)
  if (t === 0) {
    const k = rnd(2, 3)
    const all = [...Array(2 ** k).keys()].map((m) => [...Array(k).keys()].map((i) => (m >> i) & 1))
    const h = rnd(1, k - 1)
    const c = countIf(all, (x) => x.filter((v) => v === 1).length === h)
    return fq(`${k}枚の硬貨を同時に投げるとき、${h}枚が表で${k - h}枚が裏になる確率は？`, [c, 2 ** k], [[1, 2 ** k], [1, k + 1], [h, k], [1, 2]], `表裏の出方は全部で ${2 ** k}通り。樹形図でかくと、表が${h}枚になるのは${c}通り。`, coinTree(k, (p) => p.filter((v) => v === '表').length === h))
  }
  if (t === 1) {
    const r = rnd(2, 4)
    const w = rnd(1, 3)
    const balls = [...Array(r).fill('赤'), ...Array(w).fill('白')].map((c, i) => `${c}${i}`)
    const all = combs(balls, 2)
    const ask = pick(['2個とも赤玉', '赤玉と白玉が1個ずつ', '2個とも白玉'] as const)
    const f = (x: string[]) => {
      const rc = x.filter((v) => v.startsWith('赤')).length
      return ask === '2個とも赤玉' ? rc === 2 : ask === '2個とも白玉' ? rc === 0 : rc === 1
    }
    const c = countIf(all, f)
    if (c === 0) return multi()
    const ord = perms(balls, 2)
    return fq(`袋の中に赤玉${r}個、白玉${w}個が入っている。同時に2個取り出すとき、${ask}である確率は？`, [c, all.length], [[c, ord.length], [1, 3], [c * 2, all.length], [r, r + w]], `玉に番号をつけて区別する（赤1、赤2…）。2個の取り出し方は全部で${all.length}通り。そのうち${ask}は${c}通り。`, { t: 'pairs', pairs: all.map((x) => ({ a: ballLabel(x[0], balls), b: ballLabel(x[1], balls), hit: f(x) })) })
  }
  if (t === 2) {
    const n = rnd(4, 6)
    const m = rnd(1, 2)
    const lots = [...Array(n).keys()].map((i) => i < m)
    const ord = perms(lots.map((v, i) => [v, i] as const), 2)
    const who = pick(['先にひくA', 'あとにひくB'] as const)
    const c = countIf(ord, (x) => (who === '先にひくA' ? x[0][0] : x[1][0]))
    return fq(`${n}本のうち当たりが${m}本入っているくじを、AとBの2人がこの順に1本ずつひく（ひいたくじはもどさない）。${who}が当たる確率は？`, [c, ord.length], [[m, n - 1], [1, 2], [m - 1 || 1, n - 1], [m, n * 2]], `くじに番号をつけて、A・B のひき方を全部書くと${ord.length}通り。${who}が当たるのは${c}通りで、約分すると ${m}/${n}。先にひいても、あとにひいても、当たる確率は同じ。`, treeViz(['A', 'B'], ord.map((x) => x.map(([v, i]) => (v ? `当${i + 1}` : `はずれ${i - m + 1}`))), (p) => (who === '先にひくA' ? p[0] : p[1]).startsWith('当')))
  }
  if (t === 3) {
    const k = 2
    const hands = ['グー', 'チョキ', 'パー']
    const all = hands.flatMap((a) => hands.map((b) => [a, b]))
    const ask = pick(['あいこになる', 'Aが勝つ'] as const)
    const win = (a: string, b: string) => (a === 'グー' && b === 'チョキ') || (a === 'チョキ' && b === 'パー') || (a === 'パー' && b === 'グー')
    const c = countIf(all, ([a, b]) => (ask === 'あいこになる' ? a === b : win(a, b)))
    return fq(`A、Bの${k}人がじゃんけんを1回するとき、${ask}確率は？`, [c, 9], [[1, 2], [1, 9], [2, 3], [1, 6]], `手の出し方は 3 × 3 = 9通り。${ask === 'あいこになる' ? '同じ手を出すのは3通り' : 'Aが勝つのは（グー,チョキ）（チョキ,パー）（パー,グー）の3通り'}。`, { t: 'grid', rowTitle: 'A', colTitle: 'B', rows: hands, cols: hands, hit: hands.map((a) => hands.map((b) => (ask === 'あいこになる' ? a === b : win(a, b)))) })
  }
  if (t === 4) {
    const hands = ['グー', 'チョキ', 'パー']
    const all = hands.flatMap((a) => hands.flatMap((b) => hands.map((c) => [a, b, c])))
    const c = countIf(all, (x) => new Set(x).size !== 2)
    return fq('A、B、Cの3人がじゃんけんを1回するとき、あいこになる確率は？', [c, 27], [[1, 3], [3, 27], [1, 9], [2, 3]], '手の出し方は 3 × 3 × 3 = 27通り。あいこは「3人とも同じ」3通りと「3人ともちがう」6通りの 9通り。だから 9/27 = 1/3。', treeViz(['A', 'B', 'C'], all, (x) => new Set(x).size !== 2))
  }
  // 2枚のカードで2けたの整数
  const cards = [1, 2, 3, 4, 5].slice(0, rnd(4, 5))
  const all = perms(cards, 2)
  const conds: [string, (x: number) => boolean][] = [
    ['偶数', (x) => x % 2 === 0],
    ['3の倍数', (x) => x % 3 === 0],
    [`${cards.length * 10}以上`, (x) => x >= cards.length * 10],
    ['奇数', (x) => x % 2 === 1],
  ]
  const [name, f] = pick(conds)
  const c = countIf(all, (p) => f(p[0] * 10 + p[1]))
  if (c === 0) return multi()
  return fq(`${cards.join('、')}の${cards.length}枚のカードから2枚を続けてひき、ひいた順に並べて2けたの整数をつくる。その整数が${name}になる確率は？`, [c, all.length], [[c, cards.length * cards.length], [c, combs(cards, 2).length], [1, 2], [c, all.length * 2]], `2けたの整数は ${cards.length} × ${cards.length - 1} = ${all.length}通り。${name}は${c}通り。`, treeViz(['十の位', '一の位'], all.map((p) => p.map(String)), (p) => f(Number(p[0]) * 10 + Number(p[1]))))
}

// ============ ⑥ 起こらない確率（余事象・少なくとも） ============
function complement(): QA {
  const t = rnd(0, 4)
  if (t === 0) {
    const k = rnd(2, 4)
    return fq(`${k}枚の硬貨を同時に投げるとき、少なくとも1枚は表が出る確率は？`, [2 ** k - 1, 2 ** k], [[1, 2 ** k], [k, 2 ** k], [1, 2], [k - 1, k]], `「少なくとも1枚は表」＝「全部裏」ではないこと。全部裏は1通りなので 1 − 1/${2 ** k} = ${2 ** k - 1}/${2 ** k}。`, coinTree(k, (p) => p.includes('表')))
  }
  if (t === 1) {
    const f = rnd(1, 6)
    const c = countIf(DICE2, ([a, b]) => a === f || b === f)
    return fq(`大小2つのさいころを投げるとき、少なくとも一方は${f}の目が出る確率は？`, [c, 36], [[1, 3], [2, 6], [25, 36], [1, 36]], `どちらも${f}以外の目は 5 × 5 = 25通り。だから 1 − 25/36 = 11/36。`, dice2Viz((a, b) => a === f || b === f))
  }
  if (t === 2) {
    const n = rnd(5, 7)
    const m = rnd(2, 3)
    const lots = [...Array(n).keys()]
    const all = combs(lots, 2)
    const c = countIf(all, (x) => x.some((v) => v < m))
    const none = all.length - c
    return fq(`${n}本のうち当たりが${m}本入っているくじから、同時に2本ひく。少なくとも1本は当たる確率は？`, [c, all.length], [[none, all.length], [m * 2, n], [m, n], [1, 2]], `2本のひき方は${all.length}通り。2本ともはずれは${none}通りなので、1 − ${none}/${all.length} = ${red([c, all.length]).join('/')}。`, { t: 'pairs', pairs: all.map(([x, y]) => ({ a: { label: x < m ? `当${x + 1}` : `は${x - m + 1}` }, b: { label: y < m ? `当${y + 1}` : `は${y - m + 1}` }, hit: x < m || y < m })) })
  }
  if (t === 3) {
    const c = countIf(DICE2, ([a, b]) => a !== b)
    return fq('大小2つのさいころを投げるとき、ちがう目が出る確率は？', [c, 36], [[1, 6], [30, 36 * 2], [11, 36], [1, 2]], '同じ目が出るのは6通り。だから 1 − 6/36 = 5/6。', dice2Viz((a, b) => a !== b))
  }
  const s = rnd(3, 10)
  const c = countIf(DICE2, ([a, b]) => a + b !== s)
  return fq(`大小2つのさいころを投げるとき、出る目の和が${s}にならない確率は？`, [c, 36], [[36 - c, 36], [10, 11], [c, 35], [5, 6]], `和が${s}になるのは${36 - c}通り。だから 1 − ${36 - c}/36。`, dice2Viz((a, b) => a + b !== s))
}

export const PROB_GENS = { meaning, cases, basic, twoDice, multi, complement }
/** いろいろまぜて1問（4択の「確率」・バトル・まとめの単元で使う） */
export function mixedProb(): QA {
  return pick([basic, basic, twoDice, twoDice, multi, complement, cases])()
}
