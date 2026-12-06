import { type ReactNode, useMemo, useState } from 'react'
import { ALL_TERMS, CATEGORY_LABEL, type Category, type Term, getTerm } from '../content'
import type { Game } from './game'
import { Markup, Prose, TermLink, TileRow } from './Markup'

/** One concept, in a panel that slides over the coach. */
export function TermPanel({ id, onBack, onClose, canGoBack }: { id: string; onBack: () => void; onClose: () => void; canGoBack: boolean }): ReactNode {
  const term = getTerm(id)
  if (!term) return null
  return (
    <div className="drawer" role="dialog" aria-label={`${term.jp} ${term.romaji}`}>
      <div className="drawer-bar">
        {canGoBack ? (
          <button type="button" className="btn btn-quiet" onClick={onBack}>
            ← Back
          </button>
        ) : (
          <span />
        )}
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          ×
        </button>
      </div>
      <div className="drawer-body">
        <p className="eyebrow">{CATEGORY_LABEL[term.category]}</p>
        <h2 className="term-title">
          <span lang="ja">{term.jp}</span> <i>{term.romaji}</i>
        </h2>
        <p className="term-en">{term.en}</p>
        <p className="term-short">
          <Markup text={term.short} />
        </p>
        {term.examples?.map((ex, i) => (
          <figure className="example" key={i}>
            <TileRow notation={ex.tiles} small={false} />
            <figcaption>
              <Markup text={ex.caption} />
            </figcaption>
          </figure>
        ))}
        {term.body && <Prose text={term.body} />}
        {term.when && (
          <div className="callbox">
            <h4>When it applies</h4>
            <p>
              <Markup text={term.when} />
            </p>
          </div>
        )}
        {term.mistake && (
          <div className="callbox callbox-warn">
            <h4>Common mistake</h4>
            <p>
              <Markup text={term.mistake} />
            </p>
          </div>
        )}
        {term.related.length > 0 && (
          <div className="concepts">
            <span className="concepts-label">Related</span>
            {term.related.map((r) => (
              <TermLink key={r} id={r} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

const ORDER: Category[] = ['shape', 'wait', 'value', 'riichi', 'call', 'defense', 'reading', 'judgement', 'score', 'table']

export function Learn({ game, openTerm }: { game: Game; openTerm: (id: string) => void }): ReactNode {
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()
  const groups = useMemo(() => {
    const match = (t: Term): boolean =>
      !q || t.romaji.toLowerCase().includes(q) || t.jp.includes(query.trim()) || t.en.toLowerCase().includes(q) || t.short.toLowerCase().includes(q)
    return ORDER.map((c) => ({ category: c, terms: ALL_TERMS.filter((t) => t.category === c && match(t)) })).filter((g) => g.terms.length > 0)
  }, [q, query])
  const leaks = Object.entries(game.stats.concepts)
    .filter(([id]) => getTerm(id) && !id.startsWith('yaku:'))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
  return (
    <div className="page">
      <div className="page-head">
        <h2>
          <span lang="ja">用語</span> <i>yougo</i> · Concepts
        </h2>
        <input className="search" type="search" placeholder="Search: suji, 現物, safe tile…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {!q && leaks.length > 0 && (
        <section className="group">
          <h3>Worth reviewing</h3>
          <p className="muted">The concepts behind the moves you have lost the most on so far.</p>
          <div className="term-grid">
            {leaks.map(([id, n]) => {
              const t = getTerm(id)!
              return (
                <button type="button" className="term-card term-card-leak" key={id} onClick={() => openTerm(id)}>
                  <span className="term-card-jp" lang="ja">
                    {t.jp}
                  </span>
                  <span className="term-card-romaji">{t.romaji}</span>
                  <span className="term-card-short">came up in {n} of your slips</span>
                </button>
              )
            })}
          </div>
        </section>
      )}
      {groups.map((g) => (
        <section className="group" key={g.category}>
          <h3>{CATEGORY_LABEL[g.category]}</h3>
          <div className="term-grid">
            {g.terms.map((t) => (
              <button type="button" className="term-card" key={t.id} onClick={() => openTerm(t.id)}>
                <span className="term-card-jp" lang="ja">
                  {t.jp}
                </span>
                <span className="term-card-romaji">{t.romaji}</span>
                <span className="term-card-short">{t.en}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {groups.length === 0 && <p className="muted">Nothing matches “{query}”.</p>}
    </div>
  )
}
