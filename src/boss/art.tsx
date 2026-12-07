import type { ReactElement } from "react"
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
}
export const CPU_SKINS = ['dragon', 'slime', 'ghost', 'robot']

const hash = (s: string) => {
  let h = 0
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0
  return Math.abs(h)
}
/** バトルのボスの姿（先生が選んでいなければ、バトルの id から決める） */
export function bossSkin(b: { id: string; boss?: string; skin?: string | null }) {
  if (b.skin && ART[b.skin]) return b.skin
  if (b.boss === 'teacher') return 'maou'
  return CPU_SKINS[hash(b.id) % CPU_SKINS.length]
}

export function BossArt({ skin, size = 160, className = '' }: { skin: string; size?: number; className?: string }) {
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
