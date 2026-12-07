import { describe, expect, it } from 'vitest'
import { analyzePosition, playSession } from '../src/api'

describe('headless api', () => {
  it('replays a session deterministically from a seed and answers', () => {
    const first = playSession({ seed: 42 })
    expect(first.pending?.kind).toBe('turn')
    expect(first.analysis!.candidates[0].action).toBe(first.analysis!.best)
    const again = playSession({ seed: 42 })
    expect(again).toEqual(first)
    const next = playSession({ seed: 42, actions: ['best'] })
    expect(next.decisions).toHaveLength(1)
    expect(next.decisions[0].grade).toBe('best')
    expect(playSession({ seed: 42, actions: ['best'] })).toEqual(next)
  })

  it('plays a whole hand on the evaluator\'s choices', () => {
    let view = playSession({ seed: 5 })
    let steps = 0
    while (view.pending) {
      view = playSession({ seed: 5, actions: [...view.history, 'best'] })
      expect(view.decisions[view.decisions.length - 1].grade).toMatch(/best|ungraded/)
      expect(++steps).toBeLessThan(60)
    }
    expect(view.phase).toBe('end')
    expect(view.result).not.toBeNull()
    expect(view.history).toHaveLength(steps)
    // The resolved history replays to the same end without any analysis.
    expect(playSession({ seed: 5, actions: view.history }).result).toEqual(view.result)
  })

  it('rejects an illegal answer with the legal ones named', () => {
    const view = playSession({ seed: 42 })
    const absent = ['1m', '5z', '9s', '4p', '7z', '1p'].find((t) => !view.pending || (view.pending.kind === 'turn' && !view.pending.discards.includes(t)))!
    expect(() => playSession({ seed: 42, actions: [absent] })).toThrow(/legal/)
  })

  it('analyses a described position and explains a discard', () => {
    const r = analyzePosition({ hand: '234m456p23478s55z9m', indicators: '9m', turn: 7 }, '9m')
    expect(r.best).toBe('9m!')
    expect(r.explanation!.grade).not.toBe('best')
    expect(r.explanation!.headline).toContain('riichi')
  })
})
