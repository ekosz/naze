import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { analyzeTurn } from '../src/ai/evaluate'
import { explainTurn, termsIn } from '../src/ai/explain'
import { scenario } from '../src/ai/scenario'
import { getTerm } from '../src/content'

/** Every {{id}} written in the source must be a glossary entry, or the link is dead. */
describe('glossary links', () => {
  it('every term named in the source exists', () => {
    const missing = new Set<string>()
    for (const dir of ['src/ai', 'src/ui']) {
      for (const file of readdirSync(dir)) {
        const text = readFileSync(join(dir, file), 'utf8')
        for (const m of text.matchAll(/\{\{([a-z0-9:-]+)(?:\|[^}]*)?\}\}/g)) {
          if (!getTerm(m[1])) missing.add(`${file}: ${m[1]}`)
        }
      }
    }
    expect([...missing]).toEqual([])
  })

  it('every term an explanation produces exists', () => {
    const specs = [
      { hand: '13m4578p23699s15z7m', indicators: '9m', turn: 3 },
      { hand: '23m45678p3399s66m5s', indicators: '9m', turn: 7 },
      { hand: '234m456p23478s55z9m', indicators: '9m', turn: 7 },
      { hand: '13m4578p23699s15z7m', indicators: '9m', turn: 8, discards: { 1: '1z9m9p2z1s8s3z5z*', 0: '9s' } },
      { hand: '234m456p23478s55z6m', indicators: '9m', turn: 9, discards: { 1: '1z9m9p2z1s8s3z2p*' } },
      { hand: '23m4578p23699s55z3p', indicators: '2p', turn: 5, seat: 1 },
    ]
    const missing = new Set<string>()
    for (const spec of specs) {
      const { obs, opts } = scenario(spec)
      const a = analyzeTurn(obs, opts)
      for (const c of a.candidates) for (const id of termsIn(explainTurn(a, c))) if (!getTerm(id)) missing.add(id)
    }
    expect([...missing]).toEqual([])
  })
})
