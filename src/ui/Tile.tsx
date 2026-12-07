import type { CSSProperties, ReactNode } from 'react'
import { type Kind, type TileId, isAka, kindKanji, kindOf, kindRomaji, numOf, suitOf } from '../engine/tiles'

/**
 * Tile faces from Wikimedia Commons (see src/assets/tiles/ATTRIBUTION.md).
 * Any face that is not in the folder is drawn by the code below instead.
 */
const IMAGES = import.meta.glob('../assets/tiles/*.svg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>
// 東 南 西 北 白 發 中. In the set's naming H is the blank 白, R the green 發, T the red 中.
const HONOR_FILE = ['E', 'S', 'W', 'N', 'H', 'R', 'T']

function fileOf(kind: Kind, aka: boolean): string {
  const suit = suitOf(kind)
  const name = suit === 3 ? HONOR_FILE[kind - 27] : `${aka ? 'r' : ''}${numOf(kind)}${'mps'[suit]}`
  return `../assets/tiles/${name}.svg`
}

/** A half-installed set would mix two styles on the table, so it is all or nothing. */
const COMPLETE =
  Array.from({ length: 34 }, (_, k) => fileOf(k, false)).every((f) => f in IMAGES) && [4, 13, 22].every((k) => fileOf(k, true) in IMAGES)

function imageOf(kind: Kind, aka: boolean): string | undefined {
  return COMPLETE ? IMAGES[fileOf(kind, aka)] : undefined
}

const INK = '#1d2433'
const RED = '#b8281f'
const GREEN = '#1c7a43'
const BLUE = '#1f4f9e'

const MAN = ['一', '二', '三', '四', '五', '六', '七', '八', '九']
const HONOR = ['東', '南', '西', '北', '', '發', '中']

type Dot = [x: number, y: number, r: number, color: string]

const PIN: Dot[][] = [
  [[30, 42, 17, RED]],
  [
    [30, 23, 10, BLUE],
    [30, 61, 10, GREEN],
  ],
  [
    [15, 19, 8.5, BLUE],
    [30, 42, 8.5, RED],
    [45, 65, 8.5, GREEN],
  ],
  [
    [18, 24, 9, BLUE],
    [42, 24, 9, GREEN],
    [18, 60, 9, GREEN],
    [42, 60, 9, BLUE],
  ],
  [
    [16, 20, 8, BLUE],
    [44, 20, 8, GREEN],
    [30, 42, 8, RED],
    [16, 64, 8, GREEN],
    [44, 64, 8, BLUE],
  ],
  [
    [18, 17, 8, GREEN],
    [42, 17, 8, GREEN],
    [18, 42, 8, RED],
    [42, 42, 8, RED],
    [18, 67, 8, RED],
    [42, 67, 8, RED],
  ],
  [
    [14, 13, 6.2, GREEN],
    [30, 21, 6.2, GREEN],
    [46, 29, 6.2, GREEN],
    [19, 50, 7, RED],
    [41, 50, 7, RED],
    [19, 69, 7, RED],
    [41, 69, 7, RED],
  ],
  [
    [19, 13, 6.8, BLUE],
    [41, 13, 6.8, BLUE],
    [19, 32, 6.8, BLUE],
    [41, 32, 6.8, BLUE],
    [19, 52, 6.8, BLUE],
    [41, 52, 6.8, BLUE],
    [19, 71, 6.8, BLUE],
    [41, 71, 6.8, BLUE],
  ],
  [
    [14, 17, 7, BLUE],
    [30, 17, 7, BLUE],
    [46, 17, 7, BLUE],
    [14, 42, 7, RED],
    [30, 42, 7, RED],
    [46, 42, 7, RED],
    [14, 67, 7, GREEN],
    [30, 67, 7, GREEN],
    [46, 67, 7, GREEN],
  ],
]

type Stick = [x: number, y: number, h: number, color: string]

const SOU: Stick[][] = [
  [],
  [
    [30, 23, 26, GREEN],
    [30, 61, 26, GREEN],
  ],
  [
    [30, 22, 26, GREEN],
    [17, 61, 26, GREEN],
    [43, 61, 26, GREEN],
  ],
  [
    [17, 23, 26, GREEN],
    [43, 23, 26, GREEN],
    [17, 61, 26, GREEN],
    [43, 61, 26, GREEN],
  ],
  [
    [15, 23, 26, GREEN],
    [45, 23, 26, GREEN],
    [30, 42, 26, RED],
    [15, 61, 26, GREEN],
    [45, 61, 26, GREEN],
  ],
  [
    [14, 23, 26, GREEN],
    [30, 23, 26, GREEN],
    [46, 23, 26, GREEN],
    [14, 61, 26, GREEN],
    [30, 61, 26, GREEN],
    [46, 61, 26, GREEN],
  ],
  [
    [30, 15, 20, RED],
    [14, 42, 20, GREEN],
    [30, 42, 20, GREEN],
    [46, 42, 20, GREEN],
    [14, 68, 20, GREEN],
    [30, 68, 20, GREEN],
    [46, 68, 20, GREEN],
  ],
  [
    [11, 23, 26, GREEN],
    [24, 23, 26, GREEN],
    [36, 23, 26, GREEN],
    [49, 23, 26, GREEN],
    [11, 61, 26, GREEN],
    [24, 61, 26, GREEN],
    [36, 61, 26, GREEN],
    [49, 61, 26, GREEN],
  ],
  [
    [14, 16, 20, GREEN],
    [30, 16, 20, RED],
    [46, 16, 20, GREEN],
    [14, 42, 20, GREEN],
    [30, 42, 20, RED],
    [46, 42, 20, GREEN],
    [14, 68, 20, GREEN],
    [30, 68, 20, RED],
    [46, 68, 20, GREEN],
  ],
]

function Face({ kind, aka }: { kind: Kind; aka: boolean }): ReactNode {
  const suit = suitOf(kind)
  const n = numOf(kind)
  if (suit === 0) {
    return (
      <>
        <text x="30" y="35" textAnchor="middle" fontSize="30" fontWeight="700" fill={aka ? RED : INK} className="tile-kanji">
          {MAN[n - 1]}
        </text>
        <text x="30" y="72" textAnchor="middle" fontSize="29" fontWeight="700" fill={RED} className="tile-kanji">
          萬
        </text>
      </>
    )
  }
  if (suit === 1) {
    return (
      <>
        {PIN[n - 1].map(([x, y, r, color], i) => {
          const c = aka ? RED : color
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={r} fill="none" stroke={c} strokeWidth={r > 12 ? 4 : 2.6} />
              <circle cx={x} cy={y} r={r * 0.42} fill={c} />
            </g>
          )
        })}
      </>
    )
  }
  if (suit === 2) {
    if (n === 1) {
      // A single thick stalk stands in for the traditional bird.
      return (
        <g>
          <rect x="23" y="12" width="14" height="60" rx="6" fill={GREEN} />
          <rect x="21" y="26" width="18" height="5" rx="2.5" fill={RED} />
          <rect x="21" y="39.5" width="18" height="5" rx="2.5" fill={RED} />
          <rect x="21" y="53" width="18" height="5" rx="2.5" fill={RED} />
        </g>
      )
    }
    return (
      <>
        {SOU[n - 1].map(([x, y, h, color], i) => {
          const c = aka ? RED : color
          return (
            <g key={i}>
              <rect x={x - 3.4} y={y - h / 2} width="6.8" height={h} rx="3.2" fill={c} />
              <rect x={x - 4.4} y={y - 1.6} width="8.8" height="3.2" rx="1.6" fill="#fbf8ee" opacity="0.9" />
            </g>
          )
        })}
      </>
    )
  }
  if (kind === 31) {
    return <rect x="12" y="15" width="36" height="54" rx="4" fill="none" stroke={BLUE} strokeWidth="3" />
  }
  const color = kind === 32 ? GREEN : kind === 33 ? RED : INK
  return (
    <text x="30" y="59" textAnchor="middle" fontSize="46" fontWeight="700" fill={color} className="tile-kanji">
      {HONOR[kind - 27]}
    </text>
  )
}

export interface TileProps {
  /** A physical tile (knows whether it is a red five)... */
  id?: TileId
  /** ...or just a face. */
  kind?: Kind
  aka?: boolean
  back?: boolean
  /** Rotated a quarter turn: a riichi declaration, or the called tile of a meld. */
  sideways?: boolean
  dim?: boolean
  selected?: boolean
  marked?: 'best' | 'bad' | 'hint' | 'dora' | null
  small?: boolean
  onClick?: () => void
  disabled?: boolean
  title?: string
  style?: CSSProperties
  showNumber?: boolean
}

export function Tile(p: TileProps): ReactNode {
  const kind = p.id !== undefined ? kindOf(p.id) : (p.kind ?? 0)
  const aka = p.id !== undefined ? isAka(p.id) : !!p.aka
  const cls = ['tile']
  if (p.sideways) cls.push('tile-sideways')
  if (p.dim) cls.push('tile-dim')
  if (p.selected) cls.push('tile-selected')
  if (p.marked) cls.push(`tile-${p.marked}`)
  if (p.small) cls.push('tile-small')
  if (p.onClick && !p.disabled) cls.push('tile-click')
  if (p.back) cls.push('tile-back')
  const name = p.back ? 'hidden tile' : `${kindKanji(kind)} ${kindRomaji(kind)}${aka ? ' (red)' : ''}`
  const image = p.back ? undefined : imageOf(kind, aka)
  const svg = image ? (
    <>
      <img src={image} alt={name} draggable={false} />
      {p.showNumber && suitOf(kind) === 0 && <span className="tile-number">{numOf(kind)}</span>}
    </>
  ) : (
    <svg viewBox="0 0 60 84" role="img" aria-label={name}>
      {p.back ? (
        <>
          <rect x="1" y="1" width="58" height="82" rx="7" fill="#d9a441" stroke="#8a6420" strokeWidth="1.5" />
          <rect x="6" y="6" width="48" height="72" rx="5" fill="none" stroke="#f0cc7d" strokeWidth="1.5" opacity="0.7" />
        </>
      ) : (
        <>
          <rect x="1" y="1" width="58" height="82" rx="7" fill="#fbf8ee" stroke="#b9b29c" strokeWidth="1.5" />
          <Face kind={kind} aka={aka} />
          {p.showNumber && suitOf(kind) === 0 && (
            <text x="6" y="13" fontSize="11" fontWeight="700" fill="#5d6577">
              {numOf(kind)}
            </text>
          )}
          {aka && <circle cx="52" cy="9" r="3.5" fill={RED} />}
        </>
      )}
    </svg>
  )
  if (p.onClick) {
    return (
      <button type="button" className={cls.join(' ')} onClick={p.onClick} disabled={p.disabled} title={p.title ?? name} style={p.style}>
        {svg}
      </button>
    )
  }
  return (
    <span className={cls.join(' ')} title={p.title ?? name} style={p.style}>
      {svg}
    </span>
  )
}
