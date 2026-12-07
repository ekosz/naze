import { afterEach, describe, expect, it, vi } from 'vitest'
import { Game } from '../src/ui/game'

/** Run the table until it needs me (with the analysis ready) or the hand is over. */
function settle(game: Game): void {
  for (let i = 0; i < 2000; i++) {
    if (game.round.phase === 'end' || game.pendingTurn?.analysis || game.pendingCall?.analysis) return
    vi.advanceTimersByTime(100)
  }
  throw new Error('the table never came back to me')
}

const over = (game: Game): boolean => game.round.phase === 'end'
const myHand = (game: Game): number[] => [...game.round.players[game.human].hand].sort((a, b) => a - b)

/** Answer with the evaluator's choice until `n` discards of mine have been graded. */
function playDiscards(game: Game, n: number): number[][] {
  const hands: number[][] = []
  while (hands.length < n) {
    settle(game)
    if (game.round.phase === 'end') throw new Error('the hand ended early: pick another seed')
    if (game.pendingCall) game.answerCall({ type: 'pass' })
    else if (game.pendingTurn!.opts.canTsumo) throw new Error('won too early: pick another seed')
    else {
      hands.push(myHand(game))
      game.discard(game.pendingTurn!.analysis!.best.tile)
    }
  }
  return hands
}

describe('the trainer', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('goes back to an earlier decision of the hand and plays on from there', () => {
    vi.useFakeTimers()
    const game = new Game()
    game.setSettings({ pauseOn: 'never', speed: 'fast' })
    game.start(4242)
    const hands = playDiscards(game, 4)
    const discards = game.decisions.filter((d) => d.kind === 'discard')
    expect(discards).toHaveLength(4)
    const target = discards[1]
    expect(game.canRewind(target)).toBe(true)

    game.rewindTo(target)
    settle(game)
    // The same tiles are in hand, and only what came before the decision is kept.
    expect(myHand(game)).toEqual(hands[1])
    expect(game.decisions.every((d) => d.at < target.at)).toBe(true)
    expect(game.log).toHaveLength(target.at)
    expect(game.practice).toBe(true)

    // Answering it the same way leads to the same next position: the other seats replay themselves.
    game.discard(game.pendingTurn!.analysis!.best.tile)
    playDiscards(game, 1)
    expect(game.decisions.filter((d) => d.kind === 'discard')).toHaveLength(3)
    game.rewindTo(game.decisions[game.decisions.length - 1])
    settle(game)
    expect(myHand(game)).toEqual(hands[2])
  }, 60000)

  it('goes back into an earlier hand of a hanchan, with the scores of that moment', () => {
    vi.useFakeTimers()
    // The deal and the first dealer are drawn at random: pin them.
    vi.spyOn(Math, 'random').mockReturnValue(0.37)
    const game = new Game()
    game.setSettings({ pauseOn: 'never', speed: 'fast' })
    game.startHanchan()
    const first = playDiscards(game, 2)
    const start = [...game.match!.scores]
    const target = game.decisions.filter((d) => d.kind === 'discard')[1]
    // Fold through the rest of the hand, then deal the next one.
    for (let i = 0; i < 400 && !over(game); i++) {
      settle(game)
      if (over(game)) break
      if (game.pendingCall) game.answerCall({ type: 'pass' })
      else if (game.pendingTurn!.opts.canTsumo) game.tsumo()
      else game.discard(game.pendingTurn!.opts.discards[game.pendingTurn!.opts.discards.length - 1])
    }
    expect(over(game)).toBe(true)
    game.continueHands()
    expect(game.past).toHaveLength(1)
    expect(game.match!.hands).toBe(1)

    game.rewindTo(target)
    settle(game)
    expect(game.past).toHaveLength(0)
    expect(game.match!.hands).toBe(0)
    expect(game.match!.scores).toEqual(start)
    expect(myHand(game)).toEqual(first[1])
  }, 120000)
})
