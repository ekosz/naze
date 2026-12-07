/**
 * A 半荘 hanchan: East and South rounds, scores carried from hand to hand.
 *
 * The dealer keeps the seat (連荘 renchan) after winning or being tenpai at an
 * exhaustive draw, and a 本場 honba counter is added; otherwise the deal moves
 * on. The match ends after South 4, earlier if someone falls below zero, and
 * at once if the last dealer wins while already in first place (和了止め).
 */

import { type RoundOptions, type RoundResult, Round } from './game'
import { EAST, type Kind, SOUTH } from './tiles'

export interface MatchState {
  /** 0-7: East 1 ... South 4. */
  kyoku: number
  /** Seat that was dealer in East 1. */
  firstDealer: number
  honba: number
  kyoutaku: number
  scores: number[]
  finished: boolean
  /** Hands played so far. */
  hands: number
}

export function newMatch(firstDealer: number): MatchState {
  return { kyoku: 0, firstDealer, honba: 0, kyoutaku: 0, scores: [25000, 25000, 25000, 25000], finished: false, hands: 0 }
}

export const dealerOf = (m: MatchState): number => (m.firstDealer + m.kyoku) % 4
export const bakazeOf = (m: MatchState): Kind => (m.kyoku < 4 ? EAST : SOUTH)

/** Options for the next hand of the match. */
export function roundOptions(m: MatchState, seed: number): RoundOptions {
  return {
    seed,
    dealer: dealerOf(m),
    bakaze: bakazeOf(m),
    honba: m.honba,
    kyoutaku: m.kyoutaku,
    scores: [...m.scores],
    match: { kyoku: m.kyoku, firstDealer: m.firstDealer },
  }
}

/** Carry a finished hand into the match. */
export function applyRound(m: MatchState, round: Round): MatchState {
  const r: RoundResult = round.result!
  const dealer = dealerOf(m)
  const scores = round.players.map((p) => p.score)
  const dealerWon = r.wins.some((w) => w.seat === dealer)
  const renchan = dealerWon || (r.type === 'ryuukyoku' && r.tenpai[dealer])
  const next: MatchState = {
    ...m,
    scores,
    kyoutaku: round.kyoutaku,
    honba: renchan || r.type === 'ryuukyoku' ? m.honba + 1 : 0,
    kyoku: renchan ? m.kyoku : m.kyoku + 1,
    hands: m.hands + 1,
  }
  const bust = scores.some((s) => s < 0)
  const top = scores.every((s, seat) => seat === dealer || s < scores[dealer])
  const lastHand = m.kyoku === 7
  if (bust || next.kyoku > 7 || (lastHand && renchan && top)) next.finished = true
  return next
}

/** Placement of each seat, 1-4. Ties go to the seat nearer the first dealer. */
export function placements(m: MatchState): number[] {
  const order = [0, 1, 2, 3].sort((a, b) => m.scores[b] - m.scores[a] || ((a - m.firstDealer + 4) % 4) - ((b - m.firstDealer + 4) % 4))
  const place = [0, 0, 0, 0]
  order.forEach((seat, i) => {
    place[seat] = i + 1
  })
  return place
}
