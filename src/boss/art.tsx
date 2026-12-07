import type { ReactElement } from "react"
import { ART24 } from "./art24"
/**
 * ボス戦のボス（16×16 のドット絵）。CPU は 4 体、先生がボスのときは「まおう先生」。
 */
const PAL: Record<string, string> = {
  k: '#2b2b2b',
  g: '#3fa34d',
  l: '#9be0a3',
  y: '#f2c94c',
  r: '#e5484d',
  w: '#ffffff',
  b: '#4a90e2',
  L: '#a8d4ff',
  p: '#6b3fa0',
  f: '#f1c9a5',
  m: '#9aa3ad',
  c: '#3fd0e0',
  s: '#8d8d8d',
}

const ART: Record<string, string[]> = {
  dragon: [
    '................',
    '..k.........k...',
    '.kgk.......kgk..',
    '.kggk.kkk.kggk..',
    '..kggkgggkggk...',
    '...kgggggggk....',
    '..kggwkggwkggk..',
    '..kggrkggrkggk..',
    '..kgggggggggk...',
    '...kgyyyyygk....',
    '..kggyyyyyggk...',
    '.kgggyyyyygggk..',
    '.kggk.yyy.kggk..',
    '..kk.kgggk.kk...',
    '....kgk.kgk.....',
    '....kk...kk.....',
  ],
  slime: [
    '......y.y.y.....',
    '......yyyyy.....',
    '......yryry.....',
    '.....kkkkkkk....',
    '....kbbbbbbbk...',
    '...kbbLLbbbbbk..',
    '..kbbLLbbbbbbbk.',
    '..kbbwkbbbwkbbk.',
    '..kbbkkbbbkkbbk.',
    '..kbbbbbbbbbbbk.',
    '..kbbbbrrrbbbbk.',
    '.kbbbbbbbbbbbbbk',
    '.kbbbbbbbbbbbbbk',
    '..kkkkkkkkkkkkk.',
    '................',
    '................',
  ],
  ghost: [
    '................',
    '.....kkkkkk.....',
    '...kkwwwwwwkk...',
    '..kwwwwwwwwwwk..',
    '..kwwkkwwkkwwk..',
    '.kwwwkpwwkpwwwk.',
    '.kwwwkkwwkkwwwk.',
    '.kwwwwwwwwwwwwk.',
    '.kwwwwkkkkwwwwk.',
    '.kwwwwkrrkwwwwk.',
    '.kwwwwwkkwwwwwk.',
    '.kwwwwwwwwwwwwk.',
    '.kwwwwwwwwwwwwk.',
    '.kwwkwwwkwwwkwk.',
    '.kwk.kwk.kwk.kk.',
    '..k...k...k.....',
  ],
  robot: [
    '.......k........',
    '.......r........',
    '....kkkkkkkk....',
    '...kmmmmmmmmk...',
    '...kmckmmckmk...',
    '...kmmmmmmmmk...',
    '...kmkkkkkkmk...',
    '...kmmmmmmmmk...',
    '....kkkkkkkk....',
    '..kkmmmmmmmmkk..',
    '.kmkmmyyyymmkmk.',
    '.kmkmmyrrymmkmk.',
    '.kmkmmmmmmmmkmk.',
    '..kkmmmmmmmmkk..',
    '....kmk..kmk....',
    '....kkk..kkk....',
  ],
  maou: [
    '...k........k...',
    '..kpk......kpk..',
    '..kppkkkkkkppk..',
    '...kffffffffk...',
    '...kfkkffkkfk...',
    '...kfkwffkwfk...',
    '...kfkkffkkfk...',
    '...kffffffffk...',
    '....kffrrffk....',
    '..kkkkffffkkkk..',
    '.kppkkkkkkkkppk.',
    '.kpppppyypppppk.',
    'kppppppyyppppppk',
    'kppppppppppppppk',
    'kpppkpppppkppppk',
    '.kkk.kkkkkk.kkk.',
  ],
}

export const BOSS_NAME: Record<string, string> = {
  dragon: 'ドラゴン',
  slime: 'スライムキング',
  ghost: 'ゴースト',
  robot: 'メカボス',
  maou: 'まおう先生',
  ...Object.fromEntries(Object.entries(ART24).map(([k, v]) => [k, v.n])),
}
/** 教科ごとの CPU のボス（おまかせのときは、この中から） */
export const SUBJECT_BOSSES: Record<string, string[]> = {
  english: ['slime', 'c.basics.0', 'c.basics.1', 'c.py.0', 'c.py.1', 'c.analysis.1'],
  math: ['robot', 'c.join.1', 'c.func.0', 'c.sub.0', 'd.mech'],
  social: ['c.agg.1', 'c.agg.0', 'c.func.1', 'c.join.0', 'ghost'],
  science: ['c.change.0', 'c.analysis.0', 'c.sort.0', 'c.sub.1', 'd.ice'],
  japanese: ['c.filter.0', 'c.filter.1', 'c.sort.1', 'c.change.1', 'dragon'],
}
export const DRAGONS = ['dragon', 'd.fire', 'd.ice', 'd.dark', 'd.mech']
export const CPU_SKINS = ['dragon', 'slime', 'ghost', 'robot', ...Object.keys(ART24).filter((k) => !k.startsWith('t.'))]
export const TEACHER_SKINS = ['maou', ...Object.keys(ART24).filter((k) => k.startsWith('t.'))]

const hash = (s: string) => {
  let h = 0
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0
  return Math.abs(h)
}
/** バトルのボスの姿（先生が選んでいなければ、バトルの id から決める） */
export function bossSkin(b: { id: string; boss?: string; skin?: string | null; subject?: string }) {
  const pool = b.boss === 'teacher' ? TEACHER_SKINS : CPU_SKINS
  if (b.skin && pool.includes(b.skin)) return b.skin
  if (b.boss === 'teacher') return TEACHER_SKINS[hash(b.id + 't') % TEACHER_SKINS.length]
  const sub = SUBJECT_BOSSES[b.subject ?? ''] ?? DRAGONS
  return sub[hash(b.id) % sub.length]
}

/** おまかせ：作るときに決める（図鑑に残るように）。CPU は教科のボス、先生はいろいろな姿 */
export function autoSkin(boss: string, subject: string) {
  const pool = boss === 'teacher' ? TEACHER_SKINS : SUBJECT_BOSSES[subject] ?? DRAGONS
  return pool[Math.floor(Math.random() * pool.length)]
}

export function BossArt({ skin, size = 160, className = '' }: { skin: string; size?: number; className?: string }) {
  const a = ART24[skin]
  if (a) {
    const rects: ReactElement[] = []
    a.r.forEach((row, y) => {
      let x = 0
      while (x < 24) {
        const ch = row[x]
        let w = 1
        while (x + w < 24 && row[x + w] === ch) w++
        if (ch !== '.' && a.p[ch]) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={w + 0.02} height="1.02" fill={a.p[ch]} />)
        x += w
      }
    })
    return (
      <svg className={`boss-art ${className}`} viewBox="0 0 24 24" width={size} height={size} shapeRendering="crispEdges" role="img" aria-label={a.n}>
        {rects}
      </svg>
    )
  }
  const rows = ART[skin] ?? ART.dragon
  const rects: ReactElement[] = []
  rows.forEach((row, y) =>
    [...row.padEnd(16, '.').slice(0, 16)].forEach((ch, x) => {
      if (ch !== '.' && PAL[ch]) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={PAL[ch]} />)
    }),
  )
  return (
    <svg className={`boss-art ${className}`} viewBox="0 0 16 16" width={size} height={size} shapeRendering="crispEdges" role="img" aria-label={BOSS_NAME[skin] ?? 'ボス'}>
      {rects}
    </svg>
  )
}
