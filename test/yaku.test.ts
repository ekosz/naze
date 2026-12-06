import { describe, expect, it } from 'vitest'
import { EAST, SOUTH, WEST, countsOfKinds, parseKinds, parseTiles } from '../src/engine/tiles'
import { type Meld, type WinInput, evaluateWin, payment } from '../src/engine/yaku'

function win(hand: string, winTile: string, extra: Partial<WinInput> = {}, melds: Meld[] = []) {
  return evaluateWin({
    hand: countsOfKinds(parseKinds(hand)),
    melds,
    winKind: parseKinds(winTile)[0],
    tsumo: false,
    bakaze: EAST,
    jikaze: SOUTH,
    ...extra,
  })
}
const ids = (r: ReturnType<typeof win>) => r!.yaku.map((y) => y.id).sort()
const pon = (s: string): Meld => ({ type: 'pon', tiles: parseTiles(s), called: null, from: 0 })
const chii = (s: string): Meld => ({ type: 'chii', tiles: parseTiles(s), called: null, from: 0 })

describe('yaku', () => {
  it('pinfu tanyao iipeikou', () => {
    const r = win('223344m456p678s55s', '4m')
    expect(ids(r)).toEqual(['iipeikou', 'pinfu', 'tanyao'])
    expect(r!.fu).toBe(30)
    expect(r!.han).toBe(3)
  })
  it('pinfu tsumo is 20 fu', () => {
    const r = win('123m456p678s23455s', '2s', { tsumo: true })
    expect(ids(r)).toEqual(['menzen-tsumo', 'pinfu'])
    expect(r!.fu).toBe(20)
    expect(payment(r!.base, false, true)).toMatchObject({ tsumoDealer: 700, tsumoOther: 400 })
  })
  it('no yaku means no win', () => {
    expect(win('123m456p678s99s', '9s', {}, [pon('444z')])).toBeNull()
    // closed ron without riichi; the 東 pair is the round wind, so no pinfu
    expect(win('123m456p789s123s11z', '1s')).toBeNull()
  })
  it('riichi makes any closed hand a win', () => {
    const r = win('123m456p789s123s44z', '2s', { riichi: 1 })
    expect(ids(r)).toEqual(['riichi'])
    expect(r!.fu).toBe(40) // 20 + 10 menzen ron + 2 kanchan = 32 -> 40
    expect(payment(r!.base, false, false).ron).toBe(1300)
  })
  it('yakuhai and fu from triplets', () => {
    const r = win('123m456p99s', '9s', {}, [pon('555z'), pon('111s')])
    expect(ids(r)).toEqual(['yakuhai-haku'])
    // 20 + open honor triplet 4 + open terminal triplet 4 + tanki 2 = 30
    expect(r!.fu).toBe(30)
    expect(payment(r!.base, false, false).ron).toBe(1000)
  })
  it('double wind', () => {
    const r = win('123m456p789p99s111z', '9p', { jikaze: EAST, tsumo: true })
    expect(ids(r)).toEqual(['menzen-tsumo', 'yakuhai-bakaze', 'yakuhai-jikaze'])
  })
  it('sanshoku and ittsuu lose a han when open', () => {
    expect(win('123m123p12399s111z', '1m', { jikaze: WEST })!.han).toBe(5) // sanshoku 2 + chanta 2 + bakaze 1
    const open = win('123p12399s', '1p', {}, [chii('123m'), pon('777z')])
    expect(ids(open)).toEqual(['chanta', 'sanshoku-doujun', 'yakuhai-chun'])
    expect(open!.han).toBe(3)
    expect(win('123456789m11p234s', '9m', { riichi: 1 })!.yaku.map((y) => y.id)).toContain('ittsuu')
  })
  it('chiitoitsu is 25 fu', () => {
    const r = win('1133m5577p2244s66z', '6z', { riichi: 1 })
    expect(ids(r)).toEqual(['chiitoitsu', 'riichi'])
    expect(r!.fu).toBe(25)
    expect(payment(r!.base, false, false).ron).toBe(3200)
  })
  it('ryanpeikou beats chiitoitsu', () => {
    const r = win('223344m556677p88s', '2m')
    expect(ids(r)).toEqual(['pinfu', 'ryanpeikou', 'tanyao'].sort())
  })
  it('toitoi sanankou', () => {
    const r = win('111m333p555s77z', '7z', { tsumo: true }, [pon('999s')])
    expect(ids(r)).toEqual(['sanankou', 'toitoi'])
    // ron on a shanpon makes that triplet open
    const ron = win('111m333p555s77z999s', '9s', { riichi: 1 })
    expect(ids(ron)).toEqual(['riichi', 'sanankou', 'toitoi'])
    const ron2 = win('111m333p555s777z99s', '5s', { riichi: 1 })
    expect(ids(ron2)).toEqual(['riichi', 'sanankou', 'toitoi', 'yakuhai-chun'])
  })
  it('honitsu chinitsu', () => {
    expect(ids(win('123456m77z', '7z', {}, [pon('999m'), pon('444z')]))).toEqual(['honitsu'])
    expect(win('11123456789m', '1m', {}, [chii('234m')])!.yaku).toContainEqual({ id: 'chinitsu', han: 5 })
  })
  it('yakuman', () => {
    expect(win('19m19p19s12345677z', '7z')!.yakuman).toBe(1)
    expect(win('111m333p555s777z99s', '9s', { tsumo: true })!.yaku[0].id).toBe('suuankou')
    expect(win('11122345678999m', '2m')!.yaku[0].id).toBe('chuuren')
    expect(ids(win('55566677z123m', '7z', {}, [pon('555z')]))).toBeDefined()
    expect(win('234m55p', '5p', {}, [pon('555z'), pon('666z'), pon('777z')])!.yaku[0].id).toBe('daisangen')
  })
  it('dora only counts with a yaku', () => {
    expect(win('123m456p678s99s', '9s', { dora: 3 }, [pon('444z')])).toBeNull()
    const r = win('234m456p678s22s', '2s', { dora: 2, aka: 1 }, [pon('333p')])
    expect(r!.han).toBe(4)
    expect(payment(r!.base, false, false).ron).toBe(7700)
  })
  it('limit hands', () => {
    const r = win('234m456p678s22s345m', '2s', { riichi: 1, dora: 3, tsumo: true })
    expect(r!.han).toBe(6) // riichi, tsumo, tanyao (tanki wait: no pinfu) + 3 dora
    expect(payment(r!.base, false, true).total).toBe(12000)
    expect(payment(8000, true, false).ron).toBe(48000)
  })
})
