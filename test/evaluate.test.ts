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

  it('never recommends a genbutsu-less push from two away', () => {
    const spec = { hand: '2468m1357p2468s1z5m', indicators: '9m', turn: 9, discards: { 2: '2z3z4z9m1s9p1z7z*', 0: '1z' } }
    const r = analyzePosition(spec)
    expect(r.candidates[0].plan).toBe('fold')
    expect(r.best).toBe('1z')
  })
})
