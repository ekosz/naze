import { describe, expect, it } from 'vitest'
import { TERMS } from '../src/content/glossary'
import { CATEGORY_LABEL, type Category, type Term } from '../src/content/types'
import { parseKinds } from '../src/engine/tiles'

/** Ids the engine and UI link to, with the category each must be filed under. */
const REQUIRED: Record<Category, string[]> = {
  shape: [
    'shanten', 'tenpai', 'iishanten', 'ukeire', 'shanten-modoshi', 'mentsu', 'shuntsu', 'koutsu', 'toitsu',
    'jantou', 'taatsu', 'ryanmen', 'kanchan', 'penchan', 'koritsuhai', 'block', 'five-block', 'mentsu-over',
    'ryoukei', 'gukei', 'tegawari', 'kanzen-iishanten', 'kutsuki', 'ryankan', 'nakabukure', 'taatsu-otoshi',
    'toitsu-otoshi', 'chunchanpai', 'yaochuuhai',
  ],
  wait: ['machi', 'shanpon', 'tanki', 'nobetan', 'sanmenchan', 'furiten', 'suji-hikkake', 'karaten'],
  value: [
    'han', 'fu', 'mangan', 'dora', 'akadora', 'uradora', 'yakuhai', 'yakunashi', 'atozuke', 'kuitan', 'menzen',
    'honitsu-plan', 'bakaze', 'jikaze',
  ],
  riichi: ['riichi', 'dama', 'sente', 'oikake-riichi', 'ippatsu', 'tsumogiri-riichi'],
  call: ['naki', 'pon', 'chii', 'kan', 'daiminkan', 'ankan', 'kakan', 'kuikae', 'kuisagari', 'shibori'],
  defense: [
    'genbutsu', 'anzenpai', 'suji', 'nakasuji', 'katasuji', 'muji', 'kabe', 'one-chance', 'shonpai', 'betaori',
    'mawashi-uchi', 'sakigiri', 'houjuu', 'sashikomi',
  ],
  reading: [
    'tedashi', 'tsumogiri', 'matagi-suji', 'ura-suji', 'aida-yonken', 'sotogawa', 'tenpai-yomi', 'yama-yomi',
    'honitsu-yomi',
  ],
  judgement: ['oshihiki', 'zentsu', 'keiten'],
  score: ['oya', 'renchan', 'honba', 'kyoutaku', 'oorasu', 'rasu-kaihi', 'ryuukyoku', 'noten'],
  table: ['tsumo', 'ron', 'agari', 'jun', 'kyoku', 'kamicha', 'shimocha', 'toimen', 'yama', 'kawa'],
}

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/
const LINK = /\{\{([^{}]*)\}\}/g
const TILES = /\[\[([^[\]]*)\]\]/g

const byId = new Map(TERMS.map((t) => [t.id, t]))

/** Every field that may carry [[tiles]] or {{links}}, labelled for failure messages. */
function textFields(t: Term): [string, string][] {
  const fields: [string, string][] = [
    [`${t.id}.short`, t.short],
    [`${t.id}.body`, t.body],
  ]
  if (t.when !== undefined) fields.push([`${t.id}.when`, t.when])
  if (t.mistake !== undefined) fields.push([`${t.id}.mistake`, t.mistake])
  t.examples?.forEach((e, i) => fields.push([`${t.id}.examples[${i}].caption`, e.caption]))
  return fields
}

const allText = TERMS.flatMap(textFields)

describe('glossary', () => {
  it('has unique, lower-case, hyphenated ids', () => {
    for (const t of TERMS) expect(t.id, t.id).toMatch(ID)
    const seen = new Set<string>()
    const dupes = TERMS.map((t) => t.id).filter((id) => (seen.has(id) ? true : (seen.add(id), false)))
    expect(dupes).toEqual([])
  })

  it('contains every required id in its category', () => {
    for (const [category, ids] of Object.entries(REQUIRED)) {
      for (const id of ids) {
        expect(byId.has(id), `missing term: ${id}`).toBe(true)
        expect(byId.get(id)?.category, `category of ${id}`).toBe(category)
      }
    }
  })

  it('fills in every entry', () => {
    for (const t of TERMS) {
      expect(Object.keys(CATEGORY_LABEL), `category of ${t.id}`).toContain(t.category)
      for (const key of ['jp', 'romaji', 'en', 'short', 'body'] as const) {
        expect(t[key].trim(), `${t.id}.${key}`).not.toBe('')
      }
      expect(t.related.length, `${t.id}.related`).toBeGreaterThan(0)
    }
  })

  it('only lists existing terms as related', () => {
    for (const t of TERMS) {
      for (const id of t.related) {
        expect(byId.has(id), `${t.id}.related: ${id}`).toBe(true)
        expect(id, `${t.id} lists itself as related`).not.toBe(t.id)
      }
      expect(new Set(t.related).size, `${t.id}.related has duplicates`).toBe(t.related.length)
    }
  })

  it('only links existing terms (or yaku) in text', () => {
    for (const [where, text] of allText) {
      for (const [, id] of text.matchAll(LINK)) {
        if (id.startsWith('yaku:')) expect(id.slice(5), `${where}: {{${id}}}`).toMatch(ID)
        else expect(byId.has(id), `${where}: {{${id}}}`).toBe(true)
      }
    }
  })

  it('uses tile markup that parses', () => {
    for (const [where, text] of allText) {
      for (const [, tiles] of text.matchAll(TILES)) {
        const compact = tiles.replace(/\s+/g, '')
        expect(() => parseKinds(compact), `${where}: [[${tiles}]]`).not.toThrow()
        expect(parseKinds(compact).length, `${where}: [[${tiles}]]`).toBeGreaterThan(0)
      }
    }
  })

  it('leaves no malformed markup behind', () => {
    for (const [where, text] of allText) {
      const rest = text.replace(LINK, '').replace(TILES, '')
      expect(rest, where).not.toMatch(/\[\[|\]\]|\{\{|\}\}/)
    }
  })

  it('has example tiles that parse', () => {
    for (const t of TERMS) {
      for (const [i, e] of (t.examples ?? []).entries()) {
        const compact = e.tiles.replace(/\s+/g, '')
        expect(() => parseKinds(compact), `${t.id}.examples[${i}]: ${e.tiles}`).not.toThrow()
        expect(parseKinds(compact).length, `${t.id}.examples[${i}]: ${e.tiles}`).toBeGreaterThan(0)
        expect(e.caption.trim(), `${t.id}.examples[${i}].caption`).not.toBe('')
      }
    }
  })
})
