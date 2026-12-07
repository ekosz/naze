/**
 * Turns the evaluator's numbers into reasons.
 *
 * An explanation is contrastive: "why A rather than B". It walks the parts the
 * expected value was built from (deal-in now, push or fold, speed, value,
 * riichi, what is left in hand) and keeps the ones where the two moves really
 * differ, biggest first, each tied to the concept a player would use to make
 * the same judgement at the table.
 *
 * Text uses two bits of markup the UI renders:
 *   [[123m]]        tiles
 *   {{genbutsu}}    a glossary term, shown as 現物 genbutsu and clickable
 */

import { type Kind, isHonor, kindStr, kindsStr } from '../engine/tiles'
import type { YakuId } from '../engine/yaku'
import { BLOCK_RANK, type Block, blockOf, countBlocks, describeBlock, parseBlocks } from './blocks'
import type { Threat } from './danger'
import type { CallAnalysis, CallChoice, Candidate, KanChoice, TurnAnalysis } from './evaluate'
import { type GradeId, threatSoon } from './params'
import { relativeSeat } from './view'

export interface Point {
  title: string
  text: string
  /** Rough share of the difference this reason accounts for, in points. */
  weight: number
}

export interface Explanation {
  grade: GradeId
  loss: number
  headline: string
  points: Point[]
}

const pct = (x: number): string => (x < 0.005 ? 'under 1%' : `${Math.round(x * 100)}%`)
const pts = (x: number): string => (Math.round(x / 10) * 10).toLocaleString('en-US')
const tile = (k: Kind, aka = false): string => `[[${aka ? `0${kindStr(k)[1]}` : kindStr(k)}]]`
const tiles = (ks: Kind[]): string => (ks.length ? `[[${kindsStr(ks)}]]` : 'nothing')
const label = (c: Candidate): string => `${tile(c.kind, c.aka)}${c.riichi ? ' with {{riichi}}' : ''}`

function shantenWord(s: number): string {
  if (s <= 0) return '{{tenpai}}'
  if (s === 1) return '{{iishanten}} (one tile from tenpai)'
  return `${s}-{{shanten}}`
}

function who(me: number, seat: number): string {
  const r = relativeSeat(me, seat)
  return `${r.jp} ${r.romaji} (${r.en})`
}

function threatWord(t: Threat): string {
  if (t.kind === 'riichi') return t.isDealer ? "'s {{oya}} {{riichi}}" : "'s {{riichi}}"
  if (t.kind === 'open') return `'s open hand (tenpai about ${pct(t.tenpai)} of the time)`
  return ` (silently tenpai about ${pct(t.tenpai)} of the time: {{dama}})`
}

const GRADE_WORD: Record<GradeId, string> = {
  best: 'Best',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
}

/** Why `b` is better than `c` (b is the stronger move). */
function contrast(a: TurnAnalysis, b: Candidate, c: Candidate): Point[] {
  const out: Point[] = []
  const me = a.view.me
  const gap = Math.max(1, b.ev - c.ev)
  const blocks = parseBlocks(a.view.counts)
  const threatened = a.threats.some((t) => t.kind === 'riichi' || t.tenpai >= 0.4)

  // ---- same tile, riichi or not
  if (b.kind === c.kind && b.aka === c.aka && b.riichi !== c.riichi) {
    const r = b.riichi ? b : c
    const d = b.riichi ? c : b
    const damaRon = d.node.waits.some((w) => w.ron > 0)
    if (b.riichi) {
      let text = `With {{riichi}} the hand wins about ${pts(r.winPoints)} on average; silent ({{dama}}) it wins about ${pts(d.winPoints)}. Riichi adds a han and the chance of {{uradora}} and {{ippatsu}}.`
      if (!damaRon) text += ` Without riichi this hand has no yaku ({{yakunashi}}), so it could only win by {{tsumo}}.`
      else text += ` Riichi is won a little less often (${pct(r.winProb)} against ${pct(d.winProb)}) because the others fold, but the extra value more than pays for that.`
      if (!threatened) text += ` Nobody is attacking yet, so you are first ({{sente}}): the others have to fold or risk dealing in.`
      out.push({ title: 'Declare riichi', text, weight: gap })
    } else {
      let text = `Staying silent ({{dama}}) is better here. `
      if (d.winPoints >= 7000) text += `The hand is already worth about ${pts(d.winPoints)} without riichi, so the extra han adds little, while riichi lowers the win rate (${pct(r.winProb)} against ${pct(d.winProb)}) and stops you from folding.`
      else if (r.futureRisk > d.futureRisk + 150) text += `After riichi you must throw every tile you draw. Against the hands already attacking, that costs about ${pts(r.futureRisk)}, against about ${pts(d.futureRisk)} if you keep the right to fold.`
      else text += `Riichi wins ${pct(r.winProb)} for about ${pts(r.winPoints)}; dama wins ${pct(d.winProb)} for about ${pts(d.winPoints)}, keeps the 1,000-point stick, and lets you change the hand or fold.`
      out.push({ title: 'Stay dama', text, weight: gap })
    }
    return out
  }

  // ---- deal-in risk now
  const riskGap = c.dealInCost - b.dealInCost
  if (riskGap > Math.max(50, gap * 0.25) && c.risks.length) {
    const r = c.risks[0]
    const t = a.threats.find((x) => x.seat === r.seat)!
    const rb = b.risks.find((x) => x.seat === r.seat)
    let text = `${tile(c.kind, c.aka)} is ${r.safety.label} against ${who(me, r.seat)}${threatWord(t)}: ${r.safety.detail}. It deals in ({{houjuu}}) about ${pct(r.prob)} of the time, and that costs about ${pts(r.cost)}.`
    if (a.view.doraValue[c.kind] > 0 || c.aka) text += ` It is also {{dora}}, which makes their hand a han bigger if it is the winning tile.`
    if (rb) {
      text +=
        rb.safety.id === 'genbutsu'
          ? ` ${tile(b.kind, b.aka)} is {{genbutsu}}: ${rb.safety.detail}.`
          : ` ${tile(b.kind, b.aka)} is ${rb.safety.label}: about ${pct(rb.prob)}.`
    }
    out.push({ title: 'Dangerous tile', text, weight: riskGap })
  }

  // ---- push or fold
  if (b.plan === 'fold' && riskGap > 0) {
    const safest = [...a.candidates]
      .filter((x) => !x.riichi)
      .sort((x, y) => x.dealInCost - y.dealInCost)
      .slice(0, 3)
      .map((x) => x.kind)
    const text = `Your hand is ${shantenWord(c.shanten)} and wins only about ${pct(c.winProb)} of the time, for about ${pts(c.winPoints)}. That is roughly ${pts(c.attack)} of expected gain against about ${pts(c.dealInCost + c.futureRisk)} of expected deal-ins if you keep pushing. This is the {{oshihiki}} (push/fold) judgement, and here it says fold: {{betaori}}. Your safest tiles are ${tiles(safest)}.`
    out.push({ title: 'Fold this hand', text, weight: gap * 0.6 })
  } else if (b.plan === 'push' && c.plan === 'fold' && c.dealInCost <= b.dealInCost) {
    const rb = b.risks[0]
    let text = `You backed off, but this hand should push. After ${label(b)} it is ${shantenWord(b.shanten)}, winning about ${pct(b.winProb)} of the time for about ${pts(b.winPoints)}.`
    if (rb && rb.prob > 0.005) text += ` The tile it has to throw is ${rb.safety.label}: only about ${pct(rb.prob)} to deal in.`
    text += ` Pushing is worth about ${pts(b.pushValue)}; folding from here is worth about ${pts(c.foldValue)} ({{oshihiki}}).`
    out.push({ title: 'Push this hand', text, weight: gap * 0.8 })
  }

  // ---- speed
  const sameSide = b.plan === 'push'
  if (sameSide) {
    const bBlock = blockOf(blocks, b.kind)
    const cBlock = blockOf(blocks, c.kind)
    if (c.shanten > b.shanten) {
      let text = `${tile(c.kind, c.aka)} takes the hand from ${shantenWord(b.shanten)} back to ${shantenWord(c.shanten)}: {{shanten-modoshi}}.`
      if (cBlock && cBlock.type !== 'single') text += ` It breaks ${describeBlock(cBlock)}.`
      if (bBlock) text += ` ${tile(b.kind, b.aka)} comes from ${describeBlock(bBlock)}, which the hand does not need.`
      text += ` Win rate ${pct(b.winProb)} against ${pct(c.winProb)}.`
      out.push({ title: 'Goes backwards', text, weight: (b.winProb - c.winProb) * b.winPoints })
    } else if (b.shanten === 0 && c.shanten === 0) {
      const bw = b.node.waits.filter((w) => w.live > 0)
      const cw = c.node.waits.filter((w) => w.live > 0)
      if (b.ukeire !== c.ukeire || kindsStr(bw.map((w) => w.kind)) !== kindsStr(cw.map((w) => w.kind))) {
        let text = `{{machi}} (the wait): ${label(b)} waits on ${tiles(bw.map((w) => w.kind))} with ${b.ukeire} live tiles; ${label(c)} waits on ${tiles(cw.map((w) => w.kind))} with ${c.ukeire}.`
        if (c.node.furiten) text += ` Worse, you have already discarded one of those tiles, so that wait is {{furiten}}: it cannot win by ron.`
        if (b.ukeire >= 5 && c.ukeire <= 4) text += ` A wait of five or more live tiles is a good shape ({{ryoukei}}); four or fewer is a bad one ({{gukei}}).`
        out.push({ title: 'Better wait', text, weight: (b.winProb - c.winProb) * b.winPoints })
      }
    } else if (b.ukeire - c.ukeire >= 1 && b.winProb > c.winProb) {
      const lost = b.accept.filter((k) => !c.accept.includes(k))
      let text = `{{ukeire}} (tile acceptance): after ${tile(b.kind, b.aka)}, ${b.ukeire} live tiles improve the hand (${tiles(b.accept)}); after ${tile(c.kind, c.aka)}, only ${c.ukeire}.`
      if (lost.length) text += ` You give up ${tiles(lost)}.`
      if (bBlock && cBlock && bBlock !== cBlock) {
        const weaker = BLOCK_RANK.indexOf(bBlock.type) < BLOCK_RANK.indexOf(cBlock.type)
        if (weaker) text += ` The weakest part of the hand is ${describeBlock(bBlock)}; you cut into ${describeBlock(cBlock)} instead.`
        if (countBlocks(blocks) >= 6) text += ` The hand has six blocks and only needs five ({{five-block}}), so one has to go: make it the weakest.`
      }
      out.push({ title: 'Tile efficiency', text, weight: (b.winProb - c.winProb) * b.winPoints })
    } else if (b.winProb - c.winProb > 0.01) {
      const tenpaiNext = b.shanten === 1
      let text = `Both discards accept about the same number of tiles now (${b.ukeire} and ${c.ukeire}), but they lead to different hands. `
      if (tenpaiNext) {
        text += `After ${tile(b.kind, b.aka)} the tenpai you reach has ${b.node.nextUkeire.toFixed(1)} live winning tiles on average and a good wait ({{ryoukei}}) ${pct(b.node.goodShape)} of the time; after ${tile(c.kind, c.aka)}, ${c.node.nextUkeire.toFixed(1)} and ${pct(c.node.goodShape)}.`
      } else {
        text += `One step on, ${tile(b.kind, b.aka)} leaves ${b.node.nextUkeire.toFixed(0)} useful tiles on average; ${tile(c.kind, c.aka)} leaves ${c.node.nextUkeire.toFixed(0)}.`
      }
      if (b.flexTiles - c.flexTiles >= 6) text += ` It also keeps ${b.flexTiles} tiles that improve the shape without lowering shanten ({{tegawari}}), against ${c.flexTiles}.`
      if (bBlock && cBlock && bBlock !== cBlock && BLOCK_RANK.indexOf(bBlock.type) < BLOCK_RANK.indexOf(cBlock.type)) {
        text += ` In block terms: ${describeBlock(bBlock)} is worth less than ${describeBlock(cBlock)}.`
      }
      out.push({ title: 'Shape of the next step', text, weight: (b.winProb - c.winProb) * b.winPoints })
    }
  }

  // ---- value
  const valueGap = (b.winPoints - c.winPoints) * Math.min(b.winProb, c.winProb)
  if (sameSide && b.winPoints - c.winPoints > 300 && valueGap > gap * 0.2) {
    const reasons: string[] = []
    if (c.aka) reasons.push(`${tile(c.kind, true)} is an {{akadora}}, worth one han on its own`)
    else if (a.view.doraValue[c.kind] > 0) reasons.push(`${tile(c.kind)} is {{dora}}, worth one han each`)
    const gained: string[] = []
    for (const [id, share] of b.node.yaku) {
      const other = c.node.yaku.get(id) ?? 0
      if (share - other >= 0.2 && id !== 'riichi' && id !== 'menzen-tsumo' && id !== 'ippatsu') {
        gained.push(`{{yaku:${id}}} (in ${pct(share)} of wins against ${pct(other)})`)
      }
    }
    if (gained.length) reasons.push(`${tile(b.kind, b.aka)} keeps ${gained.join(' and ')}`)
    let text = `The hand is worth about ${pts(b.winPoints)} when it wins after ${tile(b.kind, b.aka)}, against about ${pts(c.winPoints)} after ${tile(c.kind, c.aka)}.`
    if (reasons.length) text += ` ${reasons.join('; ')}.`
    text += ` Each han roughly doubles a hand below {{mangan}}, so value is often worth a little speed.`
    out.push({ title: 'Hand value', text, weight: valueGap })
  }

  // ---- open plan
  if (b.wantsToCall && !c.wantsToCall && sameSide) {
    const yaku = topYaku(b)
    out.push({
      title: 'Plan to call',
      text: `After ${tile(b.kind, b.aka)} the hand is best finished open ({{naki}})${yaku ? `, with ${yaku} as its yaku` : ''}: calling makes it about ${pct(b.winProb)} to win. Keep the tiles you would call on.`,
      weight: gap * 0.3,
    })
  }

  // ---- what is left in the hand
  const reserveGap = c.reserve - b.reserve
  if (reserveGap > Math.max(20, gap * 0.2) && c.reserveTile !== null) {
    const soon = pct(threatSoon(a.view.turn))
    let text = `By turn ${a.view.turn} someone attacks within a few turns about ${soon} of the time. After ${tile(c.kind, c.aka)} the spare tile left in your hand is ${tile(c.reserveTile)}, which will be dangerous to throw then.`
    if (b.reserveTile !== null && b.reserveTile !== c.reserveTile) text += ` After ${tile(b.kind, b.aka)} the spare is ${tile(b.reserveTile)}, a safe tile to fall back on ({{anzenpai}}).`
    if (!isHonor(b.kind) && b.kind !== c.kind) text += ` Throwing the dangerous tile first, while nobody is tenpai, is {{sakigiri}}.`
    out.push({ title: 'Keep a safe tile', text, weight: reserveGap })
  }

  out.sort((x, y) => y.weight - x.weight)
  const st = a.view.stakes
  if (st.active && out.length > 0) {
    // Near the end of a hanchan the amounts above are not plain points.
    const kyoku = a.view.obs.match!.kyoku
    const where = `${kyoku < 4 ? '東' : '南'}${(kyoku % 4) + 1}局`
    const ord = ['1st', '2nd', '3rd', '4th'][st.place - 1]
    const up = st.gapUp === null ? '' : `, ${pts(st.gapUp)} behind the player above`
    const down = st.gapDown === null ? '' : `${st.gapUp === null ? ',' : ' and'} ${pts(st.gapDown)} ahead of the player below`
    out.splice(Math.min(2, out.length), 0, {
      title: 'The score',
      text: `${where}: you are ${ord}${up}${down}. This late the figures above weigh points by what they do to the final order${kyoku === 7 ? ' ({{oorasu}})' : ''}: an amount that changes your place counts for much more than one that does not, and a deal-in to the player just behind you costs more than the same deal-in to anyone else.`,
      weight: 0,
    })
  }
  if (out.length === 0) {
    out.push({
      title: 'Close call',
      text: `${label(b)}: wins ${pct(b.winProb)} for about ${pts(b.winPoints)}, deal-in risk ${pct(b.dealIn)}. ${label(c)}: wins ${pct(c.winProb)} for about ${pts(c.winPoints)}, deal-in risk ${pct(c.dealIn)}. The difference is about ${pts(gap)} points of expected value.`,
      weight: gap,
    })
  }
  return out.slice(0, 3)
}

function topYaku(c: Candidate): string {
  const skip = new Set<YakuId>(['riichi', 'menzen-tsumo', 'ippatsu'])
  const best = [...c.node.yaku].filter(([id, s]) => !skip.has(id) && s >= 0.3).sort((x, y) => y[1] - x[1])
  return best
    .slice(0, 2)
    .map(([id]) => `{{yaku:${id}}}`)
    .join(' or ')
}

const KAN_WORD: Record<KanChoice['type'], string> = { ankan: '{{ankan}}', kakan: '{{kakan}}', minkan: '{{daiminkan}}' }

/** "暗槓 ankan of [[1111z]]". */
export function kanLabel(k: KanChoice): string {
  return `${KAN_WORD[k.type]} of ${tiles([k.kind, k.kind, k.kind, k.kind])}`
}

/**
 * What a kan does, as reasons. `forIt` puts what speaks for the kan first,
 * otherwise what speaks against it.
 */
function kanPoints(a: { view: TurnAnalysis['view']; threats: Threat[] }, k: KanChoice, forIt: boolean): Point[] {
  const out: Point[] = []
  const me = a.view.me
  if (k.shantenAfter > k.shantenBefore) {
    out.push({
      title: 'It breaks the hand',
      text: `A kan locks all four ${tile(k.kind)} into one set, and this hand was using one of them elsewhere: it goes from ${shantenWord(k.shantenBefore)} to ${shantenWord(k.shantenAfter)}.`,
      weight: -600,
    })
  } else {
    out.push({
      title: 'A free draw',
      text: `A kan takes a replacement tile from the dead wall straight away, one more draw than everyone else gets, and the hand stays ${shantenWord(k.shantenAfter)}. Win a hand on that tile and it is {{yaku:rinshan}}.`,
      weight: 150,
    })
  }
  if (k.doraGain > 20) {
    out.push({
      title: 'A new dora for you',
      text: `Every kan turns over another {{dora}} indicator${k.type === 'ankan' ? ', and a closed hand that goes on to {{riichi}} gets another {{uradora}} with it' : ''}. On average that adds about ${pts(k.doraGain)} to what this hand wins.${k.type === 'ankan' ? ' A concealed kan also adds 16 fu (32 for honors and terminals) and keeps the hand closed.' : ''}`,
      weight: k.doraGain,
    })
  }
  if (k.doraCost > 30) {
    const riichi = a.threats.filter((t) => t.kind === 'riichi')
    const whom = riichi.length ? `${riichi.map((t) => who(me, t.seat)).join(' and ')}, already in {{riichi}}, ${riichi.length > 1 ? 'get' : 'gets'} a new dora and a new {{uradora}} indicator` : 'the other three hands get it too'
    out.push({
      title: 'A new dora for them',
      text: `The indicator is turned over for the whole table: ${whom}. What you stand to pay, by dealing in or through their {{tsumo}}, goes up by about ${pts(k.doraCost)}.`,
      weight: -k.doraCost,
    })
  }
  if (k.chankan > 15) {
    out.push({
      title: 'It can be robbed',
      text: `A tile added to a {{pon}} can be taken for a win ({{yaku:chankan}}). Against the hands at this table that costs about ${pts(k.chankan)} in expectation.`,
      weight: -k.chankan,
    })
  }
  if (k.type === 'minkan') {
    out.push({
      title: 'It opens the hand',
      text: `Taking the fourth tile from a discard shows the set and ends any chance of {{riichi}}. After it the hand wins about ${pct(k.stay.winProb)} of the time for about ${pts(k.stay.winPoints)}.`,
      weight: -100,
    })
  }
  out.sort((x, y) => (forIt ? y.weight - x.weight : x.weight - y.weight))
  return out.slice(0, 3)
}

/** Explain declaring a kan on my turn. */
export function explainKan(a: TurnAnalysis, k: KanChoice): Explanation {
  if (k.grade === 'best') {
    return { grade: 'best', loss: k.loss, headline: `Right: ${kanLabel(k)}.`, points: kanPoints(a, k, true) }
  }
  const better = a.kanBest && a.kans[0] !== k ? kanLabel(a.kans[0]) : `discarding ${label(a.best)} without the kan`
  const word = GRADE_WORD[k.grade]
  const headline = k.grade === 'good' ? `Good. ${better} is slightly better (about ${pts(k.loss)} points).` : `${word}: ${better} is better by about ${pts(k.loss)} points.`
  return { grade: k.grade, loss: k.loss, headline, points: kanPoints(a, k, false) }
}

/** Explain the player's discard against the evaluator's choice. */
export function explainTurn(a: TurnAnalysis, chosen: Candidate): Explanation {
  const best = a.best
  if (a.kanBest && chosen.grade !== 'best') {
    // The move that was missed is a kan, not another discard.
    const k = a.kans[0]
    const word = GRADE_WORD[chosen.grade]
    const headline =
      chosen.grade === 'good'
        ? `Good. ${kanLabel(k)} is slightly better (about ${pts(chosen.loss)} points).`
        : `${word}: ${kanLabel(k)} is better by about ${pts(chosen.loss)} points.`
    const points = kanPoints(a, k, true)
    if (chosen !== best) points.push(...contrast(a, best, chosen).slice(0, 1))
    return { grade: chosen.grade, loss: chosen.loss, headline, points }
  }
  if (chosen === best || chosen.grade === 'best') {
    // Right move: say what makes it right, against the most natural alternative.
    const rival = a.candidates.find((c) => c !== chosen && c.grade !== 'best') ?? a.candidates.find((c) => c !== chosen)
    const points = rival ? contrast(a, chosen, rival) : []
    if (rival) for (const p of points) p.text = p.text.replace(/\bYou backed off\b/, 'Backing off would be a mistake').replace(/\bYou give up\b/, 'That gives up')
    return {
      grade: 'best',
      loss: chosen.loss,
      headline: chosen === best ? `Best move: ${label(chosen)}.` : `${label(chosen)} is as good as ${label(best)}.`,
      points: rival ? [{ title: `Why not ${label(rival).replace(' with {{riichi}}', '')}?`, text: points.map((p) => p.text).join(' '), weight: 0 }] : [],
    }
  }
  const points = contrast(a, best, chosen)
  const word = GRADE_WORD[chosen.grade]
  const headline =
    chosen.grade === 'good'
      ? `Good. ${label(best)} is slightly better (about ${pts(chosen.loss)} points).`
      : `${word}: ${label(best)} is better by about ${pts(chosen.loss)} points.`
  return { grade: chosen.grade, loss: chosen.loss, headline, points }
}

const ACTION_WORD: Record<CallChoice['action'], string> = {
  pass: 'pass',
  pon: '{{pon}}',
  chii: '{{chii}}',
  minkan: '{{daiminkan}}',
  ron: '{{ron}}',
}

function callLabel(c: CallChoice): string {
  if (c.action === 'pass' || c.action === 'ron' || c.action === 'minkan') return ACTION_WORD[c.action]
  return `${ACTION_WORD[c.action]} with ${`[[${kindsStr(c.tiles.map((t) => t >> 2))}]]`}`
}

/** Explain a call decision (pon / chii / pass). */
export function explainCall(a: CallAnalysis, chosen: CallChoice): Explanation {
  const best = a.best
  const called = tile(a.tile >> 2)
  const points: Point[] = []
  const gap = Math.max(1, best.ev - chosen.ev)
  const threatened = a.threats.some((t) => t.kind === 'riichi')

  const describe = (b: CallChoice, c: CallChoice): void => {
    // b is better than c
    const bc = (b.follow ?? b.stay)!
    const cc = (c.follow ?? c.stay)!
    if (b.action === 'ron') {
      points.push({ title: 'Take the win', text: `${called} completes your hand. In this trainer a win is always taken.`, weight: gap })
      return
    }
    if (b.kan || c.kan) {
      // 大明槓 daiminkan on one side of the comparison.
      const k = (b.kan ?? c.kan)!
      points.push(...kanPoints(a, k, !!b.kan))
      const other = b.kan ? c : b
      points.push({
        title: b.kan ? 'Against the alternative' : 'Instead',
        text: `${callLabel(other)} leaves a hand that wins ${pct(other.winProb)} of the time for about ${pts(other.winPoints)}.`,
        weight: 0,
      })
      return
    }
    const bCalls = b.action !== 'pass'
    const cCalls = c.action !== 'pass'
    if (bCalls && !cCalls) {
      let text = `Calling ${called} takes the hand from ${shantenWord(c.shanten)} to ${shantenWord(b.shanten)}: it wins about ${pct(b.winProb)} of the time instead of ${pct(c.winProb)}.`
      text += ` Open, it is worth about ${pts(b.winPoints)} against about ${pts(c.winPoints)} closed, so you trade value for speed and come out ahead.`
      const yaku = topYaku(bc)
      if (yaku) text += ` The hand keeps a yaku after the call: ${yaku}.`
      if (b.follow) text += ` After calling, discard ${tile(b.follow.kind, b.follow.aka)}.`
      points.push({ title: 'Speed is worth more here', text, weight: gap })
    } else if (!bCalls && cCalls) {
      const noYaku = cc.winProb < 0.03 && cc.shanten <= 2 && bc.winProb > 0.05
      if (noYaku) {
        points.push({
          title: 'No yaku after the call',
          text: `After this call the hand has no reliable yaku ({{yakunashi}}): closed-hand yaku such as {{riichi}}, {{yaku:pinfu}} and {{yaku:menzen-tsumo}} are gone, and nothing replaces them. An open hand needs something like {{yaku:tanyao}}, {{yakuhai}} or {{yaku:honitsu}}.`,
          weight: gap,
        })
      } else {
        let text = `Closed, this hand wins about ${pct(bc.winProb)} of the time for about ${pts(bc.winPoints)}. After the call it wins ${pct(cc.winProb)} but only for about ${pts(cc.winPoints)}: {{riichi}}, {{uradora}} and the other closed-hand han are gone.`
        if (cc.shanten >= bc.shanten) text += ` The call does not even bring the hand closer to tenpai.`
        else if (bc.shanten <= 1 && bc.ukeire >= 14) text += ` The hand was already close with a wide shape, so staying {{menzen}} costs little speed.`
        points.push({ title: 'Value is worth more here', text, weight: gap })
      }
      if (threatened) {
        points.push({
          title: 'Fewer tiles to fold with',
          text: `Someone has declared {{riichi}}. Every call leaves you three fewer tiles to choose a safe discard from ({{anzenpai}}).`,
          weight: gap * 0.3,
        })
      }
    } else {
      points.push({
        title: 'Which call',
        text: `${callLabel(b)} leaves a hand that wins ${pct(b.winProb)} for about ${pts(b.winPoints)}; ${callLabel(c)} leaves one that wins ${pct(c.winProb)} for about ${pts(c.winPoints)}.`,
        weight: gap,
      })
    }
  }

  if (chosen === best || chosen.grade === 'best') {
    const rival = a.choices.find((c) => c !== chosen)
    if (rival) describe(chosen, rival)
    return { grade: 'best', loss: chosen.loss, headline: `Right: ${callLabel(chosen)}.`, points }
  }
  describe(best, chosen)
  const word = GRADE_WORD[chosen.grade]
  const headline =
    chosen.grade === 'good'
      ? `Good. ${callLabel(best)} is slightly better (about ${pts(chosen.loss)} points).`
      : `${word}: ${callLabel(best)} is better by about ${pts(chosen.loss)} points.`
  return { grade: chosen.grade, loss: chosen.loss, headline, points }
}

/** Every glossary id an explanation mentions. */
export function termsIn(e: Explanation): string[] {
  const ids = new Set<string>()
  const scan = (s: string): void => {
    for (const m of s.matchAll(/\{\{([^}|]+)(?:\|[^}]*)?\}\}/g)) ids.add(m[1])
  }
  scan(e.headline)
  for (const p of e.points) {
    scan(p.title)
    scan(p.text)
  }
  return [...ids]
}

export type { Block }
