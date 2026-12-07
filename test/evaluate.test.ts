import { describe, expect, it } from 'vitest'
import { analyzePosition } from '../src/api'
import type { ScenarioSpec } from '../src/ai/scenario'

/** Positions with an answer standard theory agrees on. The evaluator must not get these wrong. */
const best = (spec: ScenarioSpec): string => analyzePosition(spec).best
const grade = (spec: ScenarioSpec, pick: string): string => analyzePosition(spec, pick).explanation!.grade

describe('evaluator', () => {
  it('throws an isolated honor before breaking a block', () => {
    const spec = { hand: '13m4578p23699s15z7m', indicators: '9m', turn: 3 }
    expect(['1z', '5z']).toContain(best(spec))
    expect(['mistake', 'blunder']).toContain(grade(spec, '5p'))
  })

  it('declares riichi when first to a good-wait tenpai', () => {
    expect(best({ hand: '234m456p23478s55z9m', indicators: '9m', turn: 7 })).toBe('9m!')
  })

  it('declares riichi on a bad wait too when it is first and cheap to do', () => {
    expect(best({ hand: '234m456p24s67899s1z', indicators: '9m', turn: 8 })).toBe('1z!')
  })

  it('folds a far hand against a riichi with genbutsu', () => {
    const spec = { hand: '13m4578p23699s15z7m', indicators: '9m', turn: 8, discards: { 1: '1z9m9p2z1s8s3z5z*', 0: '9s' } }
    const r = analyzePosition(spec)
    expect(['1z', '5z']).toContain(r.best)
    expect(r.candidates[0].plan).toBe('fold')
    expect(r.candidates[0].dealIn).toBe(0)
    expect(['inaccuracy', 'mistake', 'blunder']).toContain(grade(spec, '8p'))
  })

  it('chases a riichi with a good-wait tenpai', () => {
    expect(best({ hand: '234m456p23478s55z6m', indicators: '9m', turn: 9, discards: { 1: '1z9m9p2z1s8s3z2p*' } })).toBe('6m!')
  })

  it('keeps the dora', () => {
    const spec = { hand: '23m4578p23699s55z3p', indicators: '2p', turn: 5, seat: 1 }
    expect(best(spec)).not.toBe('3p')
    expect(['mistake', 'blunder']).toContain(grade(spec, '3p'))
  })

  it('declares a concealed kan that costs the hand nothing', () => {
    // 東東東東 with a finished shape around it: the kan keeps tenpai and adds fu, a draw and a dora.
    const r = analyzePosition({ hand: '1111z234m567p2399s', indicators: '9m', turn: 6, seat: 1 })
    expect(r.best).toBe('kan:1z')
    expect(r.candidates[0].action).toBe('kan:1z')
  })

  it('does not kan a tile the hand needs in a run', () => {
    const r = analyzePosition({ hand: '3333m45m567p23s99s1z', indicators: '9p', turn: 6, seat: 1 })
    expect(r.best).toBe('1z!')
    const kan = r.candidates.find((c) => c.action === 'kan:3m')!
    expect(kan.shanten).toBe(1)
    expect(['mistake', 'blunder']).toContain(kan.grade)
  })

  it('does not kan into a riichi with a hand that is folding', () => {
    const r = analyzePosition({ hand: '1111z13m579p2468s6z', indicators: '9m', turn: 8, seat: 1, discards: { 2: '2z9m9p3z1s8s4z5z*' } })
    expect(r.best).not.toMatch(/^kan/)
  })

  it('does not add to a pon when the tile can be robbed by a riichi', () => {
    const r = analyzePosition({ hand: '234m567p2399s5m', melds: ['pon:555m'], indicators: '9m', turn: 9, seat: 1, discards: { 2: '2z9m9p3z1s8s4z5z*' } })
    expect(r.best).not.toMatch(/^kan/)
    expect(['mistake', 'blunder']).toContain(r.candidates.find((c) => c.action === 'kan:5m')!.grade)
  })

  it('never recommends a genbutsu-less push from two away', () => {
    const spec = { hand: '2468m1357p2468s1z5m', indicators: '9m', turn: 9, discards: { 2: '2z3z4z9m1s9p1z7z*', 0: '1z' } }
    const r = analyzePosition(spec)
    expect(r.candidates[0].plan).toBe('fold')
    expect(r.best).toBe('1z')
  })
})
