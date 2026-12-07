import type { ReactNode } from 'react'
import { getTerm } from '../content'
import { useUi } from './context'
import { Tile } from './Tile'

const SUITS = 'mpsz'

/** "123m0p" -> tiles, a 0 being a red five. */
export function TileRow({ notation, small = true }: { notation: string; small?: boolean }): ReactNode {
  const { numbers } = useUi()
  const out: ReactNode[] = []
  let pending: string[] = []
  let key = 0
  for (const ch of notation.replace(/\s+/g, ' ')) {
    if (ch >= '0' && ch <= '9') pending.push(ch)
    else if (SUITS.includes(ch)) {
      const suit = SUITS.indexOf(ch)
      for (const d of pending) {
        const n = d === '0' ? 5 : Number(d)
        out.push(<Tile key={key++} kind={suit * 9 + n - 1} aka={d === '0'} small={small} showNumber={numbers} />)
      }
      pending = []
    } else if (ch === ' ') {
      out.push(<span key={key++} className="tile-gap" />)
    }
  }
  return <span className="tile-row">{out}</span>
}

export function TermLink({ id, text }: { id: string; text?: string }): ReactNode {
  const { openTerm } = useUi()
  const term = getTerm(id)
  if (!term) return <span>{text ?? id}</span>
  return (
    <button type="button" className="term" onClick={() => openTerm(id)} title={term.en}>
      {text ?? (
        <>
          <span lang="ja">{term.jp}</span> <i>{term.romaji}</i>
        </>
      )}
    </button>
  )
}

/** Renders explanation markup: [[123m]] for tiles, {{genbutsu}} or {{genbutsu|shown text}} for a term. */
export function Markup({ text }: { text: string }): ReactNode {
  const parts = text.split(/(\[\[[^\]]+\]\]|\{\{[^}]+\}\})/g)
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('[[')) return <TileRow key={i} notation={part.slice(2, -2)} />
        if (part.startsWith('{{')) {
          const [id, shown] = part.slice(2, -2).split('|')
          return <TermLink key={i} id={id} text={shown} />
        }
        return <span key={i}>{part}</span>
      })}
    </>
  )
}

/** Markup split into paragraphs on blank lines. */
export function Prose({ text }: { text: string }): ReactNode {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .filter((p) => p.trim())
        .map((p, i) => (
          <p key={i}>
            <Markup text={p.trim()} />
          </p>
        ))}
    </>
  )
}
