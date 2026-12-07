/**
 * What points are worth, given the score situation.
 *
 * Early in a 半荘 hanchan a point is a point. Near the end only the final
 * order matters: 2,000 points that take you past the player ahead are worth
 * far more than 2,000 that leave the order as it was, and dealing in to the
 * player just behind you costs more than the same deal-in to the leader.
 *
 * Every amount the evaluator handles (a win, a deal-in to a particular seat,
 * an opponent's tsumo) is a transfer between the four scores. Its value is
 *
 *   U(scores after) - U(scores now),   U = (1 - w) x my score + w x 10,000 x places beaten
 *
 * where w grows from 0 in the East round to 1 in South 4, and "places beaten"
 * counts each opponent as a smooth chance of finishing ahead of them (a gap is
 * safer the larger it is and the fewer hands are left). When the transfer ends
 * the match the count is exact. With w = 0 the value is just the points, so
 * outside a hanchan, and in the East round, nothing changes.
 */

import type { Observation } from '../engine/game'
import type { Payment } from '../engine/yaku'
import { PLACEMENT_WEIGHT, PLACE_VALUE, TUNING } from './params'

export interface Stakes {
  /** Placement is being weighed. */
  active: boolean
  /** How much of the value is placement (0-1). */
  weight: number
  /** What one more point is worth to me right now (1 when placement is off). */
  scale: number
  /** My winning a hand that pays `pay`, plus `pot` in riichi sticks. Ron is averaged over who might deal in. */
  win(pay: Payment, tsumo: boolean, pot: number): number
  /** Cost to me (positive) of dealing `amount` in to `seat`. */
  lose(seat: number, amount: number): number
  /** Cost to me (positive) of `seat` winning `total` by tsumo, with `honba` counters. */
  tsumoBy(seat: number, total: number, honba: number): number
  /** My place now (1-4) and the gaps to the players directly above and below, for explanations. */
  place: number
  gapUp: number | null
  gapDown: number | null
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x))

const PLAIN: Omit<Stakes, 'place' | 'gapUp' | 'gapDown'> = {
  active: false,
  weight: 0,
  scale: 1,
  win: (pay, _tsumo, pot) => pay.total + pot,
  lose: (_seat, amount) => amount,
  tsumoBy: () => 0,
}

export function makeStakes(obs: Observation): Stakes {
  const me = obs.seat
  const S = obs.scores
  const dealer = obs.dealer
  const order = [0, 1, 2, 3].sort((a, b) => S[b] - S[a])
  const place = order.indexOf(me) + 1
  const gapUp = place > 1 ? S[order[place - 2]] - S[me] : null
  const gapDown = place < 4 ? S[me] - S[order[place]] : null
  // My share of an opponent's tsumo, in points.
  const tsumoShare = (seat: number, total: number, honba: number): number =>
    (seat === dealer ? total / 3 : me === dealer ? total / 2 : total / 4) + 100 * honba

  const match = obs.match
  const weight = match && match.kyoku >= TUNING.placementFrom ? Math.min(1, PLACEMENT_WEIGHT[Math.min(7, match.kyoku)] * TUNING.placement) : 0
  if (!match || weight <= 0) {
    return { ...PLAIN, tsumoBy: tsumoShare, place, gapUp, gapDown }
  }

  const last = match.kyoku >= 7
  const tau = last ? TUNING.placementLastTau : TUNING.placementTau * Math.sqrt(7 - match.kyoku)
  // Ties go to the seat nearer the first dealer.
  const prior = (seat: number): number => (seat - match.firstDealer + 4) % 4
  const beats = (a: number, b: number, sa: number, sb: number): boolean => sa > sb || (sa === sb && prior(a) < prior(b))
  const utility = (scores: number[], exact: boolean): number => {
    let places = 0
    for (let j = 0; j < 4; j++) {
      if (j === me) continue
      places += exact ? (beats(me, j, scores[me], scores[j]) ? 1 : 0) : sigmoid((scores[me] - scores[j]) / tau)
    }
    return (1 - weight) * scores[me] + weight * PLACE_VALUE * places
  }
  const now = utility(S, false)
  /** Does a win by `winner` end the match? South 4, and the dealer does not carry on. */
  const ends = (winner: number, after: number[]): boolean => {
    if (!last) return after.some((x) => x < 0)
    if (winner !== dealer) return true
    // 和了止め: a dealer who is top after winning stops.
    return [0, 1, 2, 3].every((j) => j === dealer || beats(dealer, j, after[dealer], after[j]))
  }
  const value = (delta: number[], winner: number): number => {
    const after = S.map((x, i) => x + delta[i])
    return utility(after, ends(winner, after)) - now
  }

  // What one more point is worth while the hand is still in play.
  const bump = (by: number): number => utility(S.map((x, i) => (i === me ? x + by : x)), false)
  const scale = Math.max(0.5, Math.min(3, (bump(1000) - bump(-1000)) / 2000))

  return {
    active: true,
    weight,
    scale,
    win(pay, tsumo, pot) {
      if (tsumo) {
        const delta = [0, 0, 0, 0]
        for (let j = 0; j < 4; j++) {
          if (j === me) continue
          const paid = me === dealer ? pay.tsumoOther : j === dealer ? pay.tsumoDealer : pay.tsumoOther
          delta[j] -= paid
          delta[me] += paid
        }
        delta[me] += pot
        return value(delta, me)
      }
      let sum = 0
      for (let j = 0; j < 4; j++) {
        if (j === me) continue
        const delta = [0, 0, 0, 0]
        delta[me] = pay.ron + pot
        delta[j] = -pay.ron
        sum += value(delta, me)
      }
      return sum / 3
    },
    lose(seat, amount) {
      const delta = [0, 0, 0, 0]
      delta[me] = -amount
      delta[seat] = amount
      return -value(delta, seat)
    },
    tsumoBy(seat, total, honba) {
      const delta = [0, 0, 0, 0]
      for (let j = 0; j < 4; j++) {
        if (j === seat) continue
        const paid = (seat === dealer ? total / 3 : j === dealer ? total / 2 : total / 4) + 100 * honba
        delta[j] -= paid
        delta[seat] += paid
      }
      return -value(delta, seat)
    },
    place,
    gapUp,
    gapDown,
  }
}
