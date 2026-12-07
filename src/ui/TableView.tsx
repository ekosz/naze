import type { ReactNode } from 'react'
import { relativeSeat } from '../ai/view'
import type { CallAction, DiscardEntry, PlayerState, Round } from '../engine/game'
import { type Kind, type TileId, WIND_KANJI, WIND_ROMAJI, doraOf, isAka, kindKanji, kindOf, kindRomaji } from '../engine/tiles'
import { placements } from '../engine/match'
import { type Meld, limitName } from '../engine/yaku'
import { useUi } from './context'
import { DRILL_LABEL, type DrillTheme, type Game } from './game'
import { explainDealIn } from '../ai/explain'
import { Markup, TermLink } from './Markup'
import { Tile } from './Tile'

const POSITION = ['bottom', 'right', 'top', 'left'] as const

function seatWind(round: Round, seat: number): number {
  return (seat - round.dealer + 4) % 4
}

function MeldView({ meld, small }: { meld: Meld; small?: boolean }): ReactNode {
  const { numbers } = useUi()
  if (meld.type === 'ankan') {
    return (
      <span className="meld">
        <Tile back small={small} />
        <Tile id={meld.tiles[1]} small={small} showNumber={numbers} />
        <Tile id={meld.tiles[2]} small={small} showNumber={numbers} />
        <Tile back small={small} />
      </span>
    )
  }
  return (
    <span className="meld">
      {meld.tiles.map((t) => (
        <Tile key={t} id={t} small={small} sideways={t === meld.called} showNumber={numbers} />
      ))}
    </span>
  )
}

function Pond({ discards, last }: { discards: DiscardEntry[]; last: TileId | null }): ReactNode {
  const { numbers } = useUi()
  const shown = discards.filter((d) => !d.called)
  return (
    <div className="pond">
      {shown.map((d) => (
        <Tile
          key={d.tile}
          id={d.tile}
          small
          sideways={d.riichi}
          dim={d.tsumogiri}
          selected={d.tile === last}
          showNumber={numbers}
          title={`${kindKanji(kindOf(d.tile))} ${kindRomaji(kindOf(d.tile))}${d.tsumogiri ? ' · ツモ切り tsumogiri' : ' · 手出し tedashi'}${d.riichi ? ' · 立直 riichi' : ''}`}
        />
      ))}
    </div>
  )
}

function Plate({ game, seat }: { game: Game; seat: number }): ReactNode {
  const round = game.round
  const p = round.players[seat]
  const rel = relativeSeat(game.human, seat)
  const wind = seatWind(round, seat)
  const active = round.phase === 'turn' && round.turn === seat
  const callout = game.callout && game.callout.seat === seat ? game.callout : null
  return (
    <div className={`plate${active ? ' plate-active' : ''}${p.riichi > 0 ? ' plate-riichi' : ''}`}>
      <span className={`wind${wind === 0 ? ' wind-oya' : ''}`} title={wind === 0 ? '親 oya (dealer)' : `${WIND_KANJI[wind]} ${WIND_ROMAJI[wind]}`}>
        {WIND_KANJI[wind]}
      </span>
      <span className="plate-name">
        {seat === game.human ? (
          'You'
        ) : (
          <>
            <span lang="ja">{rel.jp}</span> <i>{rel.romaji}</i>
          </>
        )}
      </span>
      <span className="plate-score">{p.score.toLocaleString('en-US')}</span>
      {p.riichi > 0 && (
        <span className="plate-riichi-tag" title="立直 riichi: this hand is tenpai and locked">
          <span className="stick" />
          <span lang="ja">立直</span>
        </span>
      )}
      {callout && (
        <span className="callout" key={callout.key}>
          <span lang="ja">{callout.jp}</span> <i>{callout.romaji}</i>
        </span>
      )}
    </div>
  )
}

function OpponentHand({ player, peek, reveal }: { player: PlayerState; peek: boolean; reveal: boolean }): ReactNode {
  const { numbers } = useUi()
  const show = peek || reveal
  return (
    <div className="opp-hand">
      <span className="opp-tiles">
        {player.hand.map((t, i) => (show ? <Tile key={t} id={t} small showNumber={numbers} /> : <Tile key={i} back small />))}
      </span>
      {player.melds.map((m, i) => (
        <MeldView key={i} meld={m} small />
      ))}
    </div>
  )
}

function Center({ game }: { game: Game }): ReactNode {
  const round = game.round
  const { numbers } = useUi()
  const bakaze = round.bakaze - 27
  const m = game.matchBefore
  return (
    <div className="center">
      <div className="center-round">
        {m ? (
          <>
            <span lang="ja">
              {WIND_KANJI[bakaze]}
              {(m.kyoku % 4) + 1}局
            </span>{' '}
            <i>
              {WIND_ROMAJI[bakaze]} {(m.kyoku % 4) + 1}
            </i>
          </>
        ) : (
          <>
            <span lang="ja">{WIND_KANJI[bakaze]}場</span> <i>{WIND_ROMAJI[bakaze]}-ba</i>
          </>
        )}
      </div>
      <div className="center-dora">
        <TermLink id="dora" text="ドラ dora" />
        <span className="tile-row">
          {round.doraIndicators.map((t) => (
            <Tile key={t} id={t} small showNumber={numbers} title={`indicator ${kindKanji(kindOf(t))}: dora is ${kindKanji(doraOf(kindOf(t)))} ${kindRomaji(doraOf(kindOf(t)))}`} />
          ))}
        </span>
      </div>
      <div className="center-meta">
        <span title="Tiles left in the wall">
          <span lang="ja">山</span> {round.wall.length}
        </span>
        {round.kyoutaku > 0 && <span title="供託 kyoutaku: riichi sticks on the table">棒 {round.kyoutaku}</span>}
        {round.honba > 0 && <span title="本場 honba">{round.honba} 本場</span>}
      </div>
    </div>
  )
}

function Seat({ game, seat }: { game: Game; seat: number }): ReactNode {
  const round = game.round
  const pos = POSITION[(seat - game.human + 4) % 4]
  const p = round.players[seat]
  const lastShown = round.lastDiscard && round.lastDiscard.seat === seat ? round.lastDiscard.tile : null
  return (
    <div className={`seat seat-${pos}`}>
      <Plate game={game} seat={seat} />
      {seat !== game.human && <OpponentHand player={p} peek={game.settings.peek} reveal={round.phase === 'end'} />}
      <Pond discards={p.discards} last={lastShown} />
    </div>
  )
}

function Hand({ game }: { game: Game }): ReactNode {
  const { numbers } = useUi()
  const round = game.round
  const me = round.players[game.human]
  const pending = game.pendingTurn
  const review = game.review
  const drawn = round.phase === 'turn' && round.turn === game.human ? round.drawn : null
  const tiles = [...me.hand].filter((t) => t !== drawn).sort((a, b) => a - b)
  if (drawn !== null) tiles.push(drawn)
  // After a warning, or once a drill is answered, the hand shows the two tiles and takes no input.
  const asking = !!review?.needsAnswer || game.drillAnswered
  const best = pending?.analysis?.best
  const marks = new Map<TileId, 'best' | 'bad' | 'hint'>()
  if (asking && review && review.decision.kind === 'discard' && review.decision.chosenCandidate) {
    const c = review.decision.chosenCandidate
    const chosen = tiles.find((t) => kindOf(t) === c.kind && isAka(t) === c.aka)
    if (chosen !== undefined && review.decision.grade !== 'best') marks.set(chosen, 'bad')
    if (best && !pending?.opts.canTsumo) {
      const b = tiles.find((t) => kindOf(t) === best.kind && isAka(t) === best.aka)
      if (b !== undefined) marks.set(b, 'best')
    }
  } else if (pending && pending.hint >= 2 && best) {
    const b = tiles.find((t) => kindOf(t) === best.kind && isAka(t) === best.aka)
    if (b !== undefined) marks.set(b, 'hint')
  }
  return (
    <div className="hand">
      <div className="hand-tiles">
        {tiles.map((t) => {
          const legal = !!pending && !asking && pending.opts.discards.includes(t) && (!pending.riichiMode || pending.opts.riichiDiscards.includes(t))
          return (
            <Tile
              key={t}
              id={t}
              showNumber={numbers}
              marked={marks.get(t) ?? null}
              dim={!!pending && !asking && !legal}
              onClick={pending ? () => game.discard(t) : undefined}
              disabled={!legal}
              style={t === drawn ? { marginLeft: 'calc(var(--tile) * 0.35)' } : undefined}
            />
          )
        })}
      </div>
      {me.melds.length > 0 && (
        <div className="hand-melds">
          {me.melds.map((m, i) => (
            <MeldView key={i} meld={m} />
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Someone is in 立直 riichi. Loudest when it has just been declared and my
 * next discard is the first one against it: that is the discard that deals
 * into 一発 ippatsu, and the moment the hand has to be reconsidered.
 */
function RiichiAlert({ game }: { game: Game }): ReactNode {
  const round = game.round
  if (round.phase === 'end' || game.searching) return null
  const seats = game.riichiSeats()
  if (seats.length === 0) return null
  const name = (seat: number): ReactNode => {
    const rel = relativeSeat(game.human, seat)
    return (
      <b key={seat} title={rel.en}>
        <span lang="ja">{rel.jp}</span> <i>{rel.romaji}</i>
      </b>
    )
  }
  const list = (xs: number[]): ReactNode => xs.map((seat, i) => [i > 0 ? (i === xs.length - 1 ? ' and ' : ', ') : '', name(seat)])
  const fresh = seats.filter((x) => x.fresh).map((x) => x.seat)
  const old = seats.filter((x) => !x.fresh).map((x) => x.seat)
  const mine = !!game.pendingTurn && !round.players[game.human].riichi
  return (
    <div className={`riichi-alert${fresh.length ? ' riichi-alert-new' : ''}`} role="status" key={fresh.join()}>
      <span className="riichi-alert-mark" lang="ja">
        立直
      </span>
      <span>
        {fresh.length > 0 ? (
          <>
            {list(fresh)} just declared <TermLink id="riichi" />.{' '}
            {mine ? (
              <>
                This is your first discard since: a deal-in now also pays <TermLink id="ippatsu" />.
              </>
            ) : (
              'Your next discard is the first one against it.'
            )}
            {old.length > 0 && (
              <>
                {' '}
                {list(old)} {old.length > 1 ? 'are' : 'is'} in riichi too.
              </>
            )}
          </>
        ) : (
          <>
            {list(old)} {old.length > 1 ? 'are' : 'is'} in <TermLink id="riichi" />.
          </>
        )}
      </span>
    </div>
  )
}

function Actions({ game }: { game: Game }): ReactNode {
  const { numbers } = useUi()
  const round = game.round
  const turn = game.pendingTurn
  const call = game.pendingCall
  const asking = !!game.review?.needsAnswer || game.drillAnswered
  if (game.searching) {
    return (
      <div className="actions">
        <span className="actions-note">Finding a position…</span>
      </div>
    )
  }
  if (game.drillAnswered) {
    return (
      <div className="actions">
        <button type="button" className="btn btn-primary" onClick={() => game.startDrill()}>
          Next position
        </button>
        <button type="button" className="btn" onClick={() => game.playOut()}>
          Play this hand out
        </button>
        <span className="actions-note">Read the explanation, then take another.</span>
      </div>
    )
  }
  if (round.phase === 'end') return <div className="actions" />
  if (turn) {
    const o = turn.opts
    const kans: Kind[] = [...o.ankan, ...o.kakan.map(kindOf)]
    return (
      <div className="actions">
        {o.canTsumo && (
          <button type="button" className="act act-win" onClick={() => game.tsumo()} disabled={asking}>
            <span lang="ja">ツモ</span> <i>tsumo</i>
          </button>
        )}
        {o.riichiDiscards.length > 0 && (
          <button
            type="button"
            className={`act act-riichi${turn.riichiMode ? ' act-on' : ''}`}
            onClick={() => game.toggleRiichiMode()}
            disabled={asking}
            aria-pressed={turn.riichiMode}
            title="Declare riichi: press, then choose the tile to discard with it"
          >
            <span className="stick" />
            <span lang="ja">立直</span> <i>riichi</i>
            {turn.riichiMode && <span className="act-cancel">cancel</span>}
          </button>
        )}
        {kans.map((k) => (
          <button type="button" key={k} className="act" onClick={() => game.kan(k)} disabled={asking}>
            <span lang="ja">カン</span> <i>kan</i> <Tile kind={k} small showNumber={numbers} />
          </button>
        ))}
        <span className="actions-note">
          {turn.riichiMode
            ? 'Now choose the tile to declare riichi with.'
            : game.round.players[game.human].riichi
              ? 'You are in riichi.'
              : o.riichiDiscards.length > 0
                ? 'You can be tenpai: declare riichi with the button, or just choose a discard.'
                : 'Your turn: choose a discard.'}
        </span>
      </div>
    )
  }
  if (call) {
    const c = call.call
    const answer = (a: CallAction) => () => game.answerCall(a)
    return (
      <div className="actions">
        <span className="actions-note">
          <Tile id={c.tile} small showNumber={numbers} /> from {relativeSeat(game.human, c.from).jp} {relativeSeat(game.human, c.from).romaji}:
        </span>
        {c.ron && (
          <button type="button" className="act act-win" onClick={answer({ type: 'ron' })} disabled={asking}>
            <span lang="ja">ロン</span> <i>ron</i>
          </button>
        )}
        {c.pon.map((pair) => (
          <button type="button" key={`p${pair.join()}`} className="act" onClick={answer({ type: 'pon', tiles: pair })} disabled={asking}>
            <span lang="ja">ポン</span> <i>pon</i>
            <span className="tile-row">
              {pair.map((t) => (
                <Tile key={t} id={t} small showNumber={numbers} />
              ))}
            </span>
          </button>
        ))}
        {c.chii.map((pair) => (
          <button type="button" key={`c${pair.join()}`} className="act" onClick={answer({ type: 'chii', tiles: pair })} disabled={asking}>
            <span lang="ja">チー</span> <i>chii</i>
            <span className="tile-row">
              {pair.map((t) => (
                <Tile key={t} id={t} small showNumber={numbers} />
              ))}
            </span>
          </button>
        ))}
        {c.minkan && (
          <button type="button" className="act" onClick={answer({ type: 'minkan' })} disabled={asking}>
            <span lang="ja">カン</span> <i>kan</i>
          </button>
        )}
        <button type="button" className="act act-pass" onClick={answer({ type: 'pass' })} disabled={asking}>
          Pass
        </button>
      </div>
    )
  }
  const rel = relativeSeat(game.human, round.turn)
  return (
    <div className="actions">
      <span className="actions-note">
        {round.turn === game.human ? 'You are in riichi.' : (
          <>
            <span lang="ja">{rel.jp}</span> <i>{rel.romaji}</i> to play…
          </>
        )}
      </span>
    </div>
  )
}

function Result({ game }: { game: Game }): ReactNode {
  const { numbers } = useUi()
  const round = game.round
  const r = round.result
  if (!r) return null
  const name = (seat: number): ReactNode =>
    seat === game.human ? (
      'You'
    ) : (
      <>
        <span lang="ja">{relativeSeat(game.human, seat).jp}</span> <i>{relativeSeat(game.human, seat).romaji}</i>
      </>
    )
  return (
    <div className="result">
      {r.type === 'ryuukyoku' ? (
        <div className="result-block">
          <h3>
            <TermLink id="ryuukyoku" /> — exhaustive draw
          </h3>
          <p>
            <TermLink id="tenpai" />:{' '}
            {r.tenpai.some(Boolean)
              ? r.tenpai.map((t, s) => (t ? <span key={s} className="chip">{name(s)}</span> : null))
              : 'nobody'}
          </p>
        </div>
      ) : (
        r.wins.map((w) => {
          const limit = limitName(w.result.base)
          const concealed = w.hand.filter((t) => t !== w.winTile).sort((a, b) => a - b)
          return (
            <div className="result-block" key={w.seat}>
              <h3>
                {name(w.seat)} — {r.type === 'tsumo' ? <TermLink id="tsumo" /> : <TermLink id="ron" />}
                {w.from !== null && <> from {name(w.from)}</>}
              </h3>
              <div className="result-hand">
                <span className="tile-row">
                  {concealed.map((t) => (
                    <Tile key={t} id={t} small showNumber={numbers} />
                  ))}
                  <span className="tile-gap" />
                  <Tile id={w.winTile} small marked="best" showNumber={numbers} />
                </span>
                {w.melds.map((m, i) => (
                  <MeldView key={i} meld={m} small />
                ))}
              </div>
              <ul className="yaku-list">
                {w.result.yaku.map((y) => (
                  <li key={y.id}>
                    <TermLink id={`yaku:${y.id}`} />
                    <span className="han">{w.result.yakuman ? '役満' : `${y.han} 翻`}</span>
                  </li>
                ))}
                {w.result.dora > 0 && (
                  <li>
                    <TermLink id="dora" />
                    <span className="han">{w.result.dora} 翻</span>
                  </li>
                )}
                {w.result.aka > 0 && (
                  <li>
                    <TermLink id="akadora" />
                    <span className="han">{w.result.aka} 翻</span>
                  </li>
                )}
                {w.result.ura > 0 && (
                  <li>
                    <TermLink id="uradora" />
                    <span className="han">{w.result.ura} 翻</span>
                  </li>
                )}
              </ul>
              <p className="result-total">
                {w.result.yakuman ? (
                  <b>役満 yakuman</b>
                ) : (
                  <>
                    <b>
                      {w.result.han} 翻 {w.result.fu} 符
                    </b>{' '}
                    ({w.result.han} han {w.result.fu} fu)
                    {limit && (
                      <>
                        {' '}
                        · <span lang="ja">{limit.jp}</span> <i>{limit.romaji}</i>
                      </>
                    )}
                  </>
                )}{' '}
                · <b>{w.payment.total.toLocaleString('en-US')}</b> points
              </p>
            </div>
          )
        })
      )}
      {r.wins
        .filter((w) => w.from === game.human && game.lastThrow)
        .map((w) => {
          const text = explainDealIn(game.lastThrow!.analysis, game.lastThrow!.candidate, w.seat)
          return text ? (
            <p className="result-note" key={w.seat}>
              <b>Why that dealt in.</b> <Markup text={text} />
            </p>
          ) : null
        })}
      {r.uraIndicators.length > 0 && (
        <p className="result-ura">
          <TermLink id="uradora" /> indicators:{' '}
          <span className="tile-row">
            {r.uraIndicators.map((t) => (
              <Tile key={t} id={t} small showNumber={numbers} />
            ))}
          </span>
        </p>
      )}
      <div className="result-deltas">
        {r.deltas.map((d, s) => (
          <span key={s} className={`delta${d > 0 ? ' delta-up' : d < 0 ? ' delta-down' : ''}`}>
            {name(s)} {d > 0 ? '+' : ''}
            {d.toLocaleString('en-US')}
          </span>
        ))}
      </div>
      {game.match && (
        <div className="standings">
          <h3>
            {game.match.finished ? (
              <>
                <span lang="ja">半荘</span> <i>hanchan</i> over
              </>
            ) : (
              'Standings'
            )}
          </h3>
          <ol>
            {placements(game.match)
              .map((place, seat) => ({ place, seat }))
              .sort((a, b) => a.place - b.place)
              .map(({ place, seat }) => (
                <li key={seat} className={seat === game.human ? 'standing-me' : ''}>
                  <span className="standing-place">{place}</span>
                  <span>{name(seat)}</span>
                  <span className="standing-score">{game.match!.scores[seat].toLocaleString('en-US')}</span>
                </li>
              ))}
          </ol>
        </div>
      )}
      <div className="result-buttons">
        <button type="button" className="btn btn-primary" onClick={() => game.continueHands()}>
          {game.match ? (game.match.finished ? 'New hanchan' : 'Next hand') : 'Next hand'}
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => game.replayHand()}
          title={game.match ? 'Take this result back, deal the same tiles again and try other choices' : 'Deal the same tiles again and try other choices'}
        >
          Replay this hand
        </button>
      </div>
    </div>
  )
}

function ModeBar({ game }: { game: Game }): ReactNode {
  return (
    <div className="modebar">
      <button type="button" className={game.mode === 'hand' && !game.match ? 'mode mode-on' : 'mode'} onClick={() => game.nextHand()}>
        Single hands
      </button>
      <button type="button" className={game.mode === 'hand' && game.match ? 'mode mode-on' : 'mode'} onClick={() => game.startHanchan()}>
        <span lang="ja">半荘</span> <i>hanchan</i>
      </button>
      <span className="modebar-label">
        <span lang="ja">何切る</span> <i>nani kiru</i> drills:
      </span>
      {(Object.keys(DRILL_LABEL) as DrillTheme[]).map((theme) => (
        <button
          type="button"
          key={theme}
          className={game.mode === 'drill' && game.drillTheme === theme ? 'mode mode-on' : 'mode'}
          onClick={() => game.startDrill(theme)}
        >
          {DRILL_LABEL[theme]}
        </button>
      ))}
    </div>
  )
}

export function TableView({ game }: { game: Game }): ReactNode {
  const round = game.round
  return (
    <div className="table-wrap">
      <ModeBar game={game} />
      <div className="table">
        <Seat game={game} seat={(game.human + 2) % 4} />
        <Seat game={game} seat={(game.human + 3) % 4} />
        <Center game={game} />
        <Seat game={game} seat={(game.human + 1) % 4} />
        <Seat game={game} seat={game.human} />
        {round.phase === 'end' && <Result game={game} />}
      </div>
      <RiichiAlert game={game} />
      <Actions game={game} />
      <Hand game={game} />
    </div>
  )
}
