/** The glossary the UI reads: the written concepts plus an entry per yaku. */

import { YAKU, type YakuId } from '../engine/yaku'
import { TERMS } from './glossary'
import type { Term } from './types'

const yakuTerms: Term[] = (Object.keys(YAKU) as YakuId[]).map((id) => {
  const y = YAKU[id]
  const yakuman = y.han >= 13
  const value = yakuman
    ? `役満 yakuman${y.openHan ? '' : ', closed hands only'}`
    : `${y.han} han${y.openHan === 0 ? ', closed hands only' : y.openHan === y.han ? ', open or closed' : `, ${y.openHan} han if the hand is open`}`
  return {
    id: `yaku:${id}`,
    jp: y.jp,
    romaji: y.romaji,
    en: y.en,
    category: 'value',
    short: `${y.en[0].toUpperCase()}${y.en.slice(1)}. ${value[0].toUpperCase()}${value.slice(1)}.`,
    body: '',
    related: ['han', 'menzen', 'naki'],
  }
})

export const ALL_TERMS: Term[] = [...TERMS, ...yakuTerms]

const INDEX = new Map(ALL_TERMS.map((t) => [t.id, t]))

export function getTerm(id: string): Term | undefined {
  return INDEX.get(id)
}

export { CATEGORY_LABEL, type Category, type Term } from './types'
