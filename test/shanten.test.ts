import { describe, expect, it } from 'vitest'
import { shanten, shantenStandard, waitsOf } from '../src/engine/shanten'
import { countsOfKinds, kindsStr, parseKinds } from '../src/engine/tiles'

const sh = (s: string, melds = 0) => shanten(countsOfKinds(parseKinds(s)), melds)

describe('shanten', () => {
  it('recognises complete hands', () => {
    expect(sh('123m456p789s11122z')).toBe(-1)
    expect(sh('11223344556677z')).toBe(-1)
    expect(sh('19m19p19s12345677z')).toBe(-1)
    expect(sh('11122233344455m')).toBe(-1)
  })
  it('counts tenpai and beyond', () => {
    expect(sh('123m456p789s1112z')).toBe(0)
    expect(sh('123m456p78s11122z')).toBe(0)
    expect(sh('123m456p79s1112z5s')).toBe(1)
    expect(sh('1358m1358p1358s12z')).toBe(5)
    expect(sh('147m258p369s12345z')).toBe(6) // standard 8; chiitoi and kokushi 6
    expect(sh('19m19p19s1234567z')).toBe(0) // 13-sided kokushi
    expect(sh('1122334455667z')).toBe(0)
    expect(sh('2245m2379p33568s')).toBe(3)
  })
  it('handles open hands', () => {
    expect(sh('123m456p7z', 2)).toBe(0)
    expect(sh('12m456p77z', 2)).toBe(0)
    expect(sh('1m', 4)).toBe(0)
    expect(sh('11m', 4)).toBe(-1)
    expect(shantenStandard(countsOfKinds(parseKinds('135m79p11z')), 2)).toBe(1)
  })
  it('finds waits', () => {
    const w = (s: string) => kindsStr(waitsOf(countsOfKinds(parseKinds(s))))
    expect(w('123m456p78s11122z')).toBe('69s')
    expect(w('2345678m111p222s')).toBe('258m')
    expect(w('1112345678999m')).toBe('123456789m')
    expect(w('1122334455667z')).toBe('7z')
  })
})
