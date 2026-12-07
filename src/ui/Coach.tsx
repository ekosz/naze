import { type ReactNode, useMemo } from 'react'
import { countBlocks, parseBlocks } from '../ai/blocks'
import { assessThreats } from '../ai/danger'
import type { CallAnalysis, TurnAnalysis } from '../ai/evaluate'
import { termsIn } from '../ai/explain'
import type { GradeId } from '../ai/params'
import { makeView, relativeSeat } from '../ai/view'
import { shanten } from '../engine/shanten'
import { WIND_KANJI, WIND_ROMAJI, countsOfTiles, kindStr } from '../engine/tiles'
import type { Decision, Game, HandRecord } from './game'
import { Markup, TermLink, TileRow } from './Markup'
import { Tile } from './Tile'
import { useUi } from './context'

export const GRADE_LABEL: Record<GradeId, string> = {
  best: 'Best',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
}

const SHANTEN_NAMES: [string, string][] = [
  ['聴牌', 'tenpai'],
  ['一向聴', 'iishanten'],
  ['二向聴', 'ryanshanten'],
  ['三向聴', 'sanshanten'],
  ['四向聴', 'suushanten'],
  ['五向聴', 'uushanten'],
  ['六向聴', 'roushanten'],
]

const pct = (x: number): string => `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`
const pts = (x: number): string => (Math.round(x / 10) * 10).toLocaleString('en-US')

function TurnNumbers({ a, d }: { a: TurnAnalysis; d: Decision }): ReactNode {
  const rows = a.candidates.slice(0, 8)
  const chosen = d.chosenCandidate
  if (chosen && !rows.includes(chosen)) rows.push(chosen)
  return (
    <table className="numbers">
      <thead>
        <tr>
          <th>Discard</th>
          <th title="向聴 shanten after the discard">向聴</th>
          <th title="受け入れ ukeire: live tiles that improve the hand">受入</th>
          <th title="Chance the hand wins">Win</th>
          <th title="Average points when it wins">Value</th>
          <th title="Chance this tile deals in right now">Deal-in</th>
          <th title="Expected points given up against the best move">Lost</th>
        </tr>
      </thead>
      <tbody>
        {a.kans.map((k) => (
          <tr key={`kan${k.kind}`} className={k === d.chosenKan ? 'row-chosen' : a.kanBest && k === a.kans[0] ? 'row-best' : ''}>
            <td>
              <span className="tag">カン</span> <TileRow notation={kindStr(k.kind)} />
            </td>
            <td>{k.shantenAfter}</td>
            <td>{k.stay.ukeire}</td>
            <td>{pct(k.stay.winProb)}</td>
            <td>{pts(k.stay.winPoints)}</td>
            <td>—</td>
            <td>{k.loss < 1 ? '—' : pts(k.loss)}</td>
          </tr>
        ))}
        {rows.map((c) => (
          <tr key={`${c.tile}${c.riichi}`} className={c === chosen ? 'row-chosen' : c === a.best && !a.kanBest ? 'row-best' : ''}>
            <td>
              <TileRow notation={c.aka ? `0${kindStr(c.kind)[1]}` : kindStr(c.kind)} />
              {c.riichi && <span className="tag">立直</span>}
              {c.plan === 'fold' && <span className="tag tag-fold">fold</span>}
            </td>
            <td>{c.shanten}</td>
            <td>{c.ukeire}</td>
            <td>{pct(c.winProb)}</td>
            <td>{pts(c.winPoints)}</td>
            <td>{pct(c.dealIn)}</td>
            <td>{c.loss < 1 ? '—' : pts(c.loss)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function CallNumbers({ a, d }: { a: CallAnalysis; d: Decision }): ReactNode {
  return (
    <table className="numbers">
      <thead>
        <tr>
          <th>Answer</th>
          <th title="向聴 shanten afterwards">向聴</th>
          <th title="受け入れ ukeire">受入</th>
          <th>Win</th>
          <th>Value</th>
          <th>Lost</th>
        </tr>
      </thead>
      <tbody>
        {a.choices.map((c, i) => (
          <tr key={i} className={c === d.chosenChoice ? 'row-chosen' : c === a.best ? 'row-best' : ''}>
            <td>
              {c.action === 'pass' ? 'Pass' : c.action === 'ron' ? 'ロン ron' : c.action === 'pon' ? 'ポン pon' : c.action === 'chii' ? 'チー chii' : 'カン kan'}{' '}
              {c.tiles.length > 0 && <TileRow notation={c.tiles.map((t) => kindStr(t >> 2)).join('')} />}
              {c.follow && (
                <>
                  {' '}→ <TileRow notation={kindStr(c.follow.kind)} />
                </>
              )}
            </td>
            <td>{c.action === 'ron' ? '' : c.shanten}</td>
            <td>{c.action === 'ron' ? '' : c.ukeire}</td>
            <td>{c.action === 'ron' ? '' : pct(c.winProb)}</td>
            <td>{c.action === 'ron' ? '' : pts(c.winPoints)}</td>
            <td>{c.loss < 1 ? '—' : pts(c.loss)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The tiles a decision was made with, for one read after the table has moved on. */
function HandThen({ d }: { d: Decision }): ReactNode {
  const { numbers } = useUi()
  const rest = d.hand.filter((t) => t !== d.drawn).sort((a, b) => a - b)
  return (
    <div className="review-then">
      <span className="concepts-label">Your hand then</span>
      <span className="tile-row">
        {rest.map((t) => (
          <Tile key={t} id={t} small showNumber={numbers} />
        ))}
        {d.drawn !== null && (
          <>
            <span className="tile-gap" />
            <Tile id={d.drawn} small showNumber={numbers} />
          </>
        )}
      </span>
    </div>
  )
}

function ReviewCard({ game }: { game: Game }): ReactNode {
  const review = game.review
  if (!review) return null
  const d = review.decision
  const e = d.explanation
  const terms = termsIn(e).filter((id) => !id.startsWith('yaku:'))
  const canGoBack = !review.needsAnswer && game.canRewind(d) && game.isPast(d)
  return (
    <section className={`card review grade-${e.grade}`}>
      <div className="review-head">
        <span className={`badge badge-${e.grade}`}>{GRADE_LABEL[e.grade]}</span>
        <span className="review-played">
          You: <Markup text={d.chosen} />
          {e.grade !== 'best' && (
            <>
              {' '}
              · Best: <Markup text={d.best} />
            </>
          )}
        </span>
        {!review.needsAnswer && !game.drillAnswered && (
          <button type="button" className="icon-btn" onClick={() => game.dismissReview()} aria-label="Close">
            ×
          </button>
        )}
      </div>
      <p className="review-headline">
        <Markup text={e.headline} />
      </p>
      {!review.needsAnswer && game.isOld(d) && <HandThen d={d} />}
      {e.points.map((p, i) =>
        p.fold ? (
          <details className="point point-fold" key={`${d.id}.${i}`}>
            <summary>
              <Markup text={p.title} />
            </summary>
            <p>
              <Markup text={p.text} />
            </p>
          </details>
        ) : (
          <div className="point" key={i}>
            <h4>
              <Markup text={p.title} />
            </h4>
            <p>
              <Markup text={p.text} />
            </p>
          </div>
        ),
      )}
      {review.needsAnswer && (
        <div className="review-buttons">
          <button type="button" className="btn btn-primary" onClick={() => game.retry()}>
            Take it back
          </button>
          <button type="button" className="btn" onClick={() => game.playBest()}>
            Play the best move
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => game.keep()}>
            Play mine anyway
          </button>
        </div>
      )}
      {canGoBack && (
        <div className="review-buttons">
          <button type="button" className={e.grade === 'best' ? 'btn btn-quiet' : 'btn'} onClick={() => game.rewindTo(d)} title="Put the table back to this decision and choose again. What was played after it is dropped.">
            {e.grade === 'best' ? 'Replay from here' : 'Go back and choose again'}
          </button>
        </div>
      )}
      {terms.length > 0 && (
        <div className="concepts">
          <span className="concepts-label">Concepts</span>
          {terms.map((id) => (
            <TermLink key={id} id={id} />
          ))}
        </div>
      )}
      <details className="numbers-wrap">
        <summary>The numbers</summary>
        {d.turnAnalysis && <TurnNumbers a={d.turnAnalysis} d={d} />}
        {d.callAnalysis && <CallNumbers a={d.callAnalysis} d={d} />}
        <p className="fine">
          Win and value come from looking ahead through every tile that improves the hand; deal-in from counting the waits each opponent can still have. See “How it works”.
        </p>
      </details>
    </section>
  )
}

function hintText(game: Game): string | null {
  const p = game.pendingTurn
  const a = p?.analysis
  if (!p || !a) return null
  if (p.opts.canTsumo) return 'Look again at the tile you drew: your hand is complete.'
  const best = a.best
  const threatened = a.threats.some((t) => t.kind === 'riichi' || t.tenpai >= 0.4)
  if (best.plan === 'fold') return 'Someone is attacking and your hand is a long way from winning. Which of your tiles can they not win on? ({{genbutsu}}, {{suji}}, {{oshihiki}})'
  if (threatened) return 'Someone is attacking, but weigh that against how close and how valuable your own hand is ({{oshihiki}}).'
  if (best.riichi) return 'You can be {{tenpai}} this turn. Is there any reason not to declare {{riichi}}?'
  if (best.shanten === 0) return 'You can be {{tenpai}} this turn. Compare {{riichi}} with staying {{dama}}.'
  if (countBlocks(parseBlocks(a.view.counts)) >= 6) return 'Count your blocks: you have six and only need five ({{five-block}}). Which one is weakest?'
  return 'Which tile adds least to your {{ukeire}}? Look for a {{koritsuhai}} (isolated tile) or the weakest block, and check what it would cost in hand value.'
}

function Situation({ game }: { game: Game }): ReactNode {
  const round = game.round
  const version = game.version
  const info = useMemo(() => {
    const obs = round.observe(game.human)
    const view = makeView(obs)
    const threats = assessThreats(view)
    const hand = obs.hand
    let s: number
    if (hand.length % 3 === 2) {
      const counts = countsOfTiles(hand)
      s = 9
      for (const t of hand) {
        counts[t >> 2]--
        s = Math.min(s, shanten(counts, view.meldCount))
        counts[t >> 2]++
      }
    } else s = shanten(countsOfTiles(hand), view.meldCount)
    return { view, threats, s }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, version, game.human])
  const name = SHANTEN_NAMES[Math.max(0, Math.min(6, info.s))]
  const threats = info.threats.filter((t) => t.kind === 'riichi' || t.tenpai >= 0.2)
  const hint = hintText(game)
  const p = game.pendingTurn
  return (
    <section className="card">
      <h3 className="card-title">Your hand</h3>
      <p className="situation-line">
        <TermLink id={info.s <= 0 ? 'tenpai' : info.s === 1 ? 'iishanten' : 'shanten'} text={`${name[0]} ${name[1]}`} />
        <span className="muted">
          {' '}
          · <TermLink id="jun" text={`${info.view.turn} 巡目`} /> (turn {info.view.turn}) · {round.wall.length} tiles left
        </span>
      </p>
      {info.view.stakes.active && (
        <p className="muted">
          You are {['1st', '2nd', '3rd', '4th'][info.view.stakes.place - 1]}
          {info.view.stakes.gapUp !== null && <>, {pts(info.view.stakes.gapUp)} behind the player above</>}
          {info.view.stakes.gapDown !== null && <>, {pts(info.view.stakes.gapDown)} ahead of the player below</>}. Points are being weighed by placement.
        </p>
      )}
      {threats.length > 0 && (
        <ul className="threats">
          {threats.map((t) => {
            const rel = relativeSeat(game.human, t.seat)
            return (
              <li key={t.seat} className={t.kind === 'riichi' ? 'threat-riichi' : ''}>
                <b>
                  <span lang="ja">{rel.jp}</span> <i>{rel.romaji}</i>
                </b>{' '}
                {t.kind === 'riichi' ? (
                  <>
                    <TermLink id="riichi" />: a deal-in costs about {pts(t.value)}
                  </>
                ) : (
                  <>
                    tenpai about {pct(t.tenpai)}, worth about {pts(t.value)}
                  </>
                )}
                {t.notes.length > 0 && <span className="muted"> ({t.notes.join('; ')})</span>}
              </li>
            )
          })}
        </ul>
      )}
      {p && !game.review?.needsAnswer && (
        <div className="hint">
          {p.hint === 0 ? (
            <button type="button" className="btn btn-quiet" onClick={() => game.moreHint()}>
              Hint
            </button>
          ) : (
            <>
              <p>
                <Markup text={hint ?? 'Thinking…'} />
              </p>
              {p.hint === 1 ? (
                <button type="button" className="btn btn-quiet" onClick={() => game.moreHint()}>
                  Show me the tile
                </button>
              ) : (
                <p className="muted">The suggested tile is outlined in your hand.</p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}

function Chips({ game, decisions }: { game: Game; decisions: Decision[] }): ReactNode {
  return (
    <div className="decisions">
      {decisions.map((d) => (
        <button
          type="button"
          key={d.id}
          className={`decision badge-${d.grade}${game.review?.decision === d ? ' decision-open' : ''}`}
          onClick={() => game.showDecision(d)}
          title={`Turn ${d.turn}: ${GRADE_LABEL[d.grade]}`}
        >
          {d.turn}
        </button>
      ))}
    </div>
  )
}

/** "東1局 ton 1", with the 本場 honba count when there is one. */
function HandName({ h }: { h: HandRecord }): ReactNode {
  const m = h.matchBefore
  if (!m) return null
  const wind = m.kyoku < 4 ? 0 : 1
  return (
    <span className="past-name">
      <span lang="ja">
        {WIND_KANJI[wind]}
        {(m.kyoku % 4) + 1}局
      </span>{' '}
      <i>
        {WIND_ROMAJI[wind]} {(m.kyoku % 4) + 1}
      </i>
      {m.honba > 0 && <span className="muted"> · {m.honba} 本場</span>}
    </span>
  )
}

function DecisionList({ game }: { game: Game }): ReactNode {
  const past = game.past.filter((h) => h.decisions.length > 0)
  if (game.decisions.length === 0 && past.length === 0) return null
  const lost = game.decisions.reduce((s, d) => s + d.loss, 0)
  const canGoBack = game.mode === 'hand' && (game.replayable || past.length > 0)
  return (
    <section className="card">
      <h3 className="card-title">This hand</h3>
      <Chips game={game} decisions={game.decisions} />
      <p className="muted">
        {game.decisions.length} {game.decisions.length === 1 ? 'decision' : 'decisions'}, about {pts(lost)} points of expected value given up. Select one to read it again
        {canGoBack ? ', or to go back to it and choose differently.' : '.'}
      </p>
      {past.length > 0 && (
        <>
          <h3 className="card-title">Earlier hands</h3>
          <div className="past">
            {past.map((h, i) => (
              <div className="past-row" key={i}>
                <HandName h={h} />
                <Chips game={game} decisions={h.decisions} />
              </div>
            ))}
          </div>
          <p className="muted">Going back to an earlier hand replays the hanchan from that decision.</p>
        </>
      )}
    </section>
  )
}

export function Coach({ game }: { game: Game }): ReactNode {
  return (
    <aside className="coach">
      <ReviewCard game={game} />
      <Situation game={game} />
      <DecisionList game={game} />
    </aside>
  )
}
