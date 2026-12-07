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

import { shantenChiitoi, shantenKokushi, shantenStandard } from '../engine/shanten'
import { type Kind, isHonor, isYaochuu, kindStr, kindsStr } from '../engine/tiles'
import type { YakuId } from '../engine/yaku'
import { BLOCK_RANK, type Block, blockOf, countBlocks, describeBlock, parseBlocks } from './blocks'
import type { Threat } from './danger'
import type { CallAnalysis, CallChoice, Candidate, KanChoice, TurnAnalysis } from './evaluate'
import { GRADES, type GradeId, threatSoon } from './params'
import { relativeSeat } from './view'

export interface Point {
  title: string
  text: string
  /** Rough share of the difference this reason accounts for, in points. */
  weight: number
  /** Extra reading rather than the verdict: shown closed, opened on request. */
  fold?: boolean
}

export interface Explanation {
  grade: GradeId
  loss: number
  headline: string
  points: Point[]
}

const pct = (x: number): string => (x < 0.005 ? 'under 1%' : `${Math.round(x * 100)}%`)
/** One decimal, for two chances close enough to round to the same whole number. */
const pct1 = (x: number): string => `${(x * 100).toFixed(1)}%`
/** "about 12%", or "under 1%": never "about under 1%". */
const about = (x: number): string => (x < 0.005 ? 'under 1%' : `about ${pct(x)}`)
const pts = (x: number): string => (Math.round(x / 10) * 10).toLocaleString('en-US')
/** A list of tiles is only worth printing while it can be taken in at a glance. */
const FEW = 9
/** A hand this unlikely to win has no meaningful average value to quote. */
const hopeless = (c: { winProb: number; winPoints: number }): boolean => c.winProb < 0.005 || c.winPoints < 100
/** "wins about 12% of the time for about 3,900", or "almost never wins". */
const wins = (c: { winProb: number; winPoints: number }): string =>
  hopeless(c) ? 'almost never wins' : `wins ${about(c.winProb)} of the time for about ${pts(c.winPoints)}`
const tile = (k: Kind, aka = false): string => `[[${aka ? `0${kindStr(k)[1]}` : kindStr(k)}]]`
const tiles = (ks: Kind[]): string => (ks.length ? `[[${kindsStr(ks)}]]` : 'nothing')
const label = (c: Candidate): string => `${tile(c.kind, c.aka)}${c.riichi ? ' with {{riichi}}' : ''}`

/** "every win includes" / "about 40% of wins include" a yaku, and the short form for the other side. */
const winsInclude = (share: number): string => (share >= 0.995 ? 'every win includes' : share < 0.005 ? 'almost no win includes' : `about ${pct(share)} of wins include`)
const soMany = (share: number): string => (share >= 0.995 ? 'every one does' : share < 0.005 ? 'almost none do' : `about ${pct(share)} do`)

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
  if (t.kind === 'open') return `'s open hand (tenpai ${about(t.tenpai)} of the time)`
  return ` (silently tenpai ${about(t.tenpai)} of the time: {{dama}})`
}

/** The margin inside which a move is graded "best". */
const GRADE_BEST = GRADES[0].max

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
    let text = `${tile(c.kind, c.aka)} is ${r.safety.label} against ${who(me, r.seat)}${threatWord(t)}: ${r.safety.detail}. It deals in ({{houjuu}}) ${about(r.prob)} of the time, and that costs about ${pts(r.cost)}.`
    if (a.view.doraValue[c.kind] > 0 || c.aka) text += ` It is also {{dora}}, which makes their hand a han bigger if it is the winning tile.`
    if (rb) {
      const them = relativeSeat(me, r.seat)
      text +=
        rb.safety.id === 'genbutsu'
          ? ` ${tile(b.kind, b.aka)} is {{genbutsu}} against ${them.jp} ${them.romaji}: ${rb.safety.detail}.`
          : ` ${tile(b.kind, b.aka)} is ${rb.safety.label}: ${about(rb.prob)}.`
    }
    // Safe from one player is not safe from the table: say what the better tile still risks.
    const other = b.risks.filter((x) => x.seat !== r.seat && x.prob >= 0.01).sort((x, y) => y.prob * y.cost - x.prob * x.cost)[0]
    const otherThreat = other && a.threats.find((x) => x.seat === other.seat)
    if (other && otherThreat) {
      text += ` That is safety from one player, not from the table: against ${who(me, other.seat)}${threatWord(otherThreat)} it is ${other.safety.label} and deals in ${about(other.prob)} of the time, for about ${pts(other.cost)}.`
      if (other.prob * other.cost < r.prob * r.cost) text += ` That is the smaller risk of the two.`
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
    // A hand the lookahead has given up on has no win to put a value on.
    const weigh = hopeless(c)
      ? `Your hand is ${shantenWord(c.shanten)}: too far away to win before this hand ends, so nothing stands against about ${pts(Math.max(c.dealInCost + c.futureRisk, riskGap))} of expected deal-ins if you keep pushing.`
      : `Your hand is ${shantenWord(c.shanten)} and wins only ${about(c.winProb)} of the time, for about ${pts(c.winPoints)}. That is roughly ${pts(c.attack)} of expected gain against about ${pts(c.dealInCost + c.futureRisk)} of expected deal-ins if you keep pushing.`
    const text = `${weigh} This is the {{oshihiki}} (push/fold) judgement, and here it says fold: {{betaori}}. Counting every opponent, the tiles that risk least are ${tiles(safest)}.`
    out.push({ title: 'Fold this hand', text, weight: gap * 0.6 })
  } else if (b.plan === 'push' && c.plan === 'fold' && c.dealInCost <= b.dealInCost) {
    const rb = b.risks[0]
    let text = `You backed off, but this hand should push. After ${label(b)} it is ${shantenWord(b.shanten)} and ${wins(b)}.`
    if (rb && rb.prob > 0.005) text += ` The tile it has to throw is ${rb.safety.label}: only ${about(rb.prob)} to deal in.`
    text += ` Pushing is worth about ${pts(b.pushValue)}; folding from here is worth about ${pts(c.foldValue)} ({{oshihiki}}).`
    out.push({ title: 'Push this hand', text, weight: gap * 0.8 })
  }

  // ---- two kinds of hand: 国士無双 kokushi or 七対子 chiitoitsu against an ordinary one
  const sameSide = b.plan === 'push'
  // The two discards play two different hands, and their shanten counts are
  // not steps of the same road: neither "goes back" on the other.
  type Form = 'kokushi' | 'chiitoitsu' | 'ordinary'
  const formOf = (x: Candidate): Form => ((x.node.yaku.get('kokushi') ?? 0) >= 0.5 ? 'kokushi' : (x.node.yaku.get('chiitoitsu') ?? 0) >= 0.5 ? 'chiitoitsu' : 'ordinary')
  const forms = sameSide && formOf(b) !== formOf(c)
  if (forms) {
    const played = (x: Candidate): string => {
      const kept = a.view.counts.slice()
      kept[x.kind]--
      const form = formOf(x)
      const t = tile(x.kind, x.aka)
      if (form === 'kokushi') {
        let kinds = 0
        let pair = false
        for (let k = 0; k < 34; k++) {
          if (!isYaochuu(k) || kept[k] === 0) continue
          kinds++
          if (kept[k] >= 2) pair = true
        }
        return `${t} goes for {{yaku:kokushi}}: with ${kinds} of the thirteen terminal and honor kinds${pair ? ' and a pair among them' : ''} it is ${shantenWord(shantenKokushi(kept))}, and it ${wins(x)}`
      }
      if (form === 'chiitoitsu') {
        const pairs = kept.filter((n) => n >= 2).length
        return `${t} keeps it for {{yaku:chiitoitsu}}: with ${pairs} pairs it is ${shantenWord(shantenChiitoi(kept))}, but only ${x.ukeire} live tiles bring it closer, and it ${wins(x)}`
      }
      return `${t} plays it as an ordinary hand of four sets and a pair: ${shantenWord(shantenStandard(kept, 0))}, with ${x.ukeire} live tiles that bring it closer, and it ${wins(x)}`
    }
    let text = `This hand can be counted two ways. ${played(b)}. ${played(c)}.`
    const special = formOf(b) === 'ordinary' ? formOf(c) : formOf(b)
    if (special === 'kokushi') {
      if (gap <= 110) text += ` The two are close: either is a reasonable way to play it.`
      else text += formOf(b) === 'kokushi' ? ` The 役満 yakuman is rare, but large enough to come out ahead here.` : ` A yakuman that rare does not pay for giving up the ordinary hand.`
    } else if (formOf(b) === 'ordinary') {
      text += ` Chiitoitsu is nearer by the count, but every step of it needs one of the three other copies of a single tile, and it always ends waiting on one ({{tanki}}). The ordinary hand is further off and wider at every step.`
    } else if (formOf(c) === 'ordinary') {
      text += ` The ordinary hand is too far behind for its width to make up the step.`
    }
    out.push({ title: `{{yaku:${special === 'ordinary' ? 'chiitoitsu' : special}}} or an ordinary hand`, text, weight: gap })
  }

  // ---- speed
  if (sameSide && !forms) {
    const bBlock = blockOf(blocks, b.kind)
    const cBlock = blockOf(blocks, c.kind)
    if (c.shanten > b.shanten && c.stepsBack > b.stepsBack) {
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
    } else if (b.shanten > c.shanten && b.stepsBack > c.stepsBack) {
      // The better move is the one that steps back.
      out.push({
        title: 'A step back that pays',
        text: `${tile(b.kind, b.aka)} takes the hand back to ${shantenWord(b.shanten)} on purpose. The hand it heads for ${wins(b)}; staying ${shantenWord(c.shanten)} with ${tile(c.kind, c.aka)}, it ${wins(c)}.`,
        weight: gap * 0.5,
      })
    } else if (b.shanten === c.shanten && b.ukeire - c.ukeire >= 1 && b.winProb > c.winProb) {
      const lost = b.accept.filter((k) => !c.accept.includes(k))
      const which = b.accept.length <= FEW ? ` (${tiles(b.accept)})` : ''
      let text = `{{ukeire}} (tile acceptance): after ${tile(b.kind, b.aka)}, ${b.ukeire} live tiles improve the hand${which}; after ${tile(c.kind, c.aka)}, only ${c.ukeire}.`
      if (lost.length && lost.length <= FEW) text += ` You give up ${tiles(lost)}.`
      if (bBlock && cBlock && bBlock !== cBlock) {
        const weaker = BLOCK_RANK.indexOf(bBlock.type) < BLOCK_RANK.indexOf(cBlock.type)
        if (weaker) text += ` The weakest part of the hand is ${describeBlock(bBlock)}; you cut into ${describeBlock(cBlock)} instead.`
        if (countBlocks(blocks) >= 6) text += ` The hand has six blocks and only needs five ({{five-block}}), so one has to go: make it the weakest.`
      }
      out.push({ title: 'Tile efficiency', text, weight: (b.winProb - c.winProb) * b.winPoints })
    } else if (b.shanten === c.shanten && b.winProb - c.winProb > 0.01) {
      // Say only what differs: two figures that print the same are not a reason.
      const tb = tile(b.kind, b.aka)
      const tc = tile(c.kind, c.aka)
      const near = Math.abs(b.ukeire - c.ukeire) <= 2
      const parts: string[] = []
      // Only figures that speak for the better move: one that points the other way explains nothing.
      const wider = b.node.nextUkeire > c.node.nextUkeire
      if (b.shanten === 1) {
        const nb = b.node.nextUkeire.toFixed(1)
        const nc = c.node.nextUkeire.toFixed(1)
        if ((wider && nb !== nc) || (b.node.goodShape > c.node.goodShape && pct(b.node.goodShape) !== pct(c.node.goodShape))) {
          parts.push(`After ${tb} the tenpai you reach has ${nb} live winning tiles on average and a good wait ({{ryoukei}}) ${pct(b.node.goodShape)} of the time; after ${tc}, ${nc} and ${pct(c.node.goodShape)}.`)
        }
      } else if (wider && b.node.nextUkeire.toFixed(0) !== c.node.nextUkeire.toFixed(0)) {
        parts.push(`One step on, ${tb} leaves ${b.node.nextUkeire.toFixed(0)} useful tiles on average; ${tc} leaves ${c.node.nextUkeire.toFixed(0)}.`)
      }
      if (b.refined && c.refined && b.flexTiles - c.flexTiles >= 6) {
        parts.push(`${tb} keeps ${b.flexTiles} live tiles that improve the shape without lowering shanten ({{tegawari}}); ${tc} keeps ${c.flexTiles}.`)
      }
      if (bBlock && cBlock && bBlock !== cBlock && BLOCK_RANK.indexOf(bBlock.type) < BLOCK_RANK.indexOf(cBlock.type)) {
        parts.push(`In block terms: ${describeBlock(bBlock)} is worth less than ${describeBlock(cBlock)}.`)
      }
      if (b.mode === 'open' && a.view.counts[c.kind] === 2 && a.view.counts[b.kind] !== 2) {
        parts.push(`${tc} breaks the ${tiles([c.kind, c.kind])} pair ({{toitsu}}). This hand is best finished by calling ({{naki}}), and then a pair is worth more than usual: it can be completed by {{pon}} from any player, where a run can only be called from the player on your left.`)
      }
      {
        // The worse discard gives up a second way to count the hand that the better one keeps.
        const keptB = a.view.counts.slice()
        keptB[b.kind]--
        const keptC = a.view.counts.slice()
        keptC[c.kind]--
        const pairsB = shantenChiitoi(keptB)
        if (b.mode !== 'open' && pairsB < shantenChiitoi(keptC) && pairsB <= b.shanten) {
          parts.push(`${tc} breaks a pair, and with it a second road the hand had: with ${keptB.filter((n) => n >= 2).length} pairs it is also ${shantenWord(pairsB)} as {{yaku:chiitoitsu}}, which ${tb} keeps alongside the ordinary hand.`)
        }
      }
      if (parts.length === 0) parts.push(`No single step shows it, but added up over the rest of the hand ${tb} wins ${about(b.winProb)} of the time and ${tc} ${about(c.winProb)}.`)
      const intro = near
        ? `Both discards accept about the same number of tiles now (${b.ukeire} and ${c.ukeire}), but they lead to different hands.`
        : `${tc} accepts more tiles now (${c.ukeire} against ${b.ukeire}), but ${tb} leads to better hands.`
      out.push({ title: 'Shape of the next step', text: `${intro} ${parts.join(' ')}`, weight: (b.winProb - c.winProb) * b.winPoints })
    }
  }

  // ---- value
  const valueGap = (b.winPoints - c.winPoints) * Math.min(b.winProb, c.winProb)
  if (sameSide && !forms && b.winPoints - c.winPoints > 300 && valueGap > gap * 0.2) {
    const tb = tile(b.kind, b.aka)
    const tc = tile(c.kind, c.aka)
    // Where the extra value comes from, most telling first.
    const reasons: string[] = []
    if (c.aka) reasons.push(`${tile(c.kind, true)} is an {{akadora}}, worth one han on its own.`)
    else if (a.view.doraValue[c.kind] > 0) reasons.push(`${tile(c.kind)} is {{dora}}, worth one han each.`)
    const gained = [...b.node.yaku]
      .map(([id, share]) => ({ id, share, other: c.node.yaku.get(id) ?? 0 }))
      .filter((y) => y.share - y.other >= 0.1 && y.id !== 'riichi' && y.id !== 'menzen-tsumo' && y.id !== 'ippatsu')
      .sort((x, y) => y.share - y.other - (x.share - x.other))
      .slice(0, 2)
    for (const y of gained) reasons.push(`After ${tb}, ${winsInclude(y.share)} {{yaku:${y.id}}}; after ${tc}, ${soMany(y.other)}.`)
    if (reasons.length === 0 || b.node.dora - c.node.dora >= 0.25) {
      const held: Kind[] = []
      for (let k = 0; k < 34; k++) if (a.view.counts[k] > 0 && a.view.doraValue[k] > 0 && k !== c.kind) held.push(k)
      if (b.node.dora - c.node.dora >= 0.1) {
        const whose = held.length ? `The {{dora}} in your hand (${tiles(held)})` : `{{dora}}`
        reasons.push(`${whose} stays in more of the hands that win after ${tb}: ${b.node.dora.toFixed(1)} a win on average, against ${c.node.dora.toFixed(1)} after ${tc}.`)
      }
    }
    if (b.mode !== 'open' && c.mode === 'open') reasons.push(`After ${tc} the hand is best finished by calling ({{naki}}), and an open hand has no {{riichi}}, no {{uradora}}, and a han less from most yaku.`)
    if (reasons.length === 0 && b.node.han - c.node.han >= 0.1) reasons.push(`A win after ${tb} averages ${b.node.han.toFixed(1)} han; after ${tc}, ${c.node.han.toFixed(1)}.`)
    if (reasons.length === 0) reasons.push(`No one yaku or dora accounts for it: the hands ${tb} leads to are a little bigger across the board (fu, and small chances at several yaku).`)
    let text = `The hand is worth about ${pts(b.winPoints)} when it wins after ${tb}, against about ${pts(c.winPoints)} after ${tc}. ${reasons.join(' ')}`
    // The trade the player made, if there was one: say that it was seen and why it loses.
    if (c.winProb > b.winProb + 0.002) text += ` ${tc} does win a little more often (${pct1(c.winProb)} against ${pct1(b.winProb)}), but each han roughly doubles a hand below {{mangan}}, so here the value is worth more than the speed.`
    else text += ` Each han roughly doubles a hand below {{mangan}}.`
    out.push({ title: 'Hand value', text, weight: valueGap })
  }

  // ---- open plan
  if (b.wantsToCall && !c.wantsToCall && sameSide) {
    const yaku = topYaku(b)
    out.push({
      title: 'Plan to call',
      text: `After ${tile(b.kind, b.aka)} the hand is best finished open ({{naki}})${yaku ? `, with ${yaku} as its yaku` : ''}: calling makes it ${about(b.winProb)} to win. Keep the tiles you would call on.`,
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
      text: `${label(b)} ${wins(b)}, with a deal-in risk of ${pct(b.dealIn)}. ${label(c)} ${wins(c)}, with a deal-in risk of ${pct(c.dealIn)}. The difference is about ${pts(gap)} points of expected value.`,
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

const series = (items: string[], last: string): string => (items.length > 1 ? `${items.slice(0, -1).join(', ')} ${last} ${items[items.length - 1]}` : (items[0] ?? ''))

/**
 * What a hand has for a yaku once it is open, in sentences.
 *
 * At tenpai this is read off the waits one by one, because an open hand can
 * have a yaku on one winning tile and none on another, or only when the tile
 * is drawn: a ron on a 双碰 shanpon makes that triplet an open one, so
 * 三暗刻 sanankou is there by tsumo alone. `partial` says some winning tile
 * cannot be taken by ron.
 */
function yakuAfterCall(c: Candidate): { text: string; partial: boolean } {
  const skip = new Set<YakuId>(['riichi', 'menzen-tsumo', 'ippatsu'])
  const waits = c.node.waits.filter((w) => w.live > 0)
  if (c.shanten !== 0 || waits.length === 0) {
    const yaku = topYaku(c)
    return { text: yaku ? `The hand keeps a yaku after the call: ${yaku}.` : '', partial: false }
  }
  const ids = (w: (typeof waits)[number]): YakuId[] => (w.result?.yaku ?? []).map((y) => y.id).filter((id) => !skip.has(id))
  const names = (w: (typeof waits)[number]): string => series(ids(w).map((id) => `{{yaku:${id}}}`), 'and') || 'a yaku'
  const tiles = (ws: typeof waits): string => series(ws.map((w) => tile(w.kind)), 'or')
  // Winning tiles that give the same yaku are named together.
  const grouped = (ws: typeof waits): [string, typeof waits][] => {
    const m = new Map<string, typeof waits>()
    for (const w of ws) m.set(names(w), [...(m.get(names(w)) ?? []), w])
    return [...m]
  }
  const won = waits.filter((w) => w.tsumo > 0)
  const dead = waits.filter((w) => w.tsumo <= 0)
  const sanankou = won.some((w) => ids(w).includes('sanankou'))
    ? ` {{yaku:sanankou}} is allowed in an open hand: it asks for three triplets you drew yourself, and the called set is not one of them.`
    : ''
  if (c.node.furiten) {
    const text = `After the call the hand is {{furiten}}, because one of its winning tiles is in your own discards. It can only win by {{tsumo}}, with ${series(grouped(won).map(([n]) => n), 'or')}.`
    return { text: text + sanankou, partial: true }
  }
  const either = won.filter((w) => w.ron > 0)
  const drawn = won.filter((w) => w.ron <= 0)
  if (drawn.length === 0 && dead.length === 0) {
    const groups = grouped(either)
    const text = groups.length === 1 ? `The hand keeps a yaku after the call: ${groups[0][0]}.` : `The hand keeps a yaku after the call: ${series(groups.map(([n, ws]) => `${n} on ${tiles(ws)}`), 'and')}.`
    return { text: text + sanankou, partial: false }
  }
  const parts: string[] = []
  for (const [n, ws] of grouped(either)) parts.push(`${tiles(ws)} wins with ${n}, by {{ron}} or {{tsumo}}`)
  for (const [n, ws] of grouped(drawn)) {
    const why = n.includes('sanankou') ? `: taken by {{ron}}, that triplet counts as an open one and the hand is left with no yaku` : ''
    parts.push(`${tiles(ws)} wins with ${n} only if you draw it yourself${why}`)
  }
  if (dead.length) parts.push(`${tiles(dead)} completes the shape but gives no yaku at all`)
  const text = `After the call the yaku depends on the winning tile ({{atozuke}}). ${parts.map((p) => p[0].toUpperCase() + p.slice(1)).join('. ')}. If someone discards a tile you cannot take, you are {{furiten}} until your next draw.`
  return { text: text + sanankou, partial: true }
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
      text: `Taking the fourth tile from a discard shows the set and ends any chance of {{riichi}}. After it the hand ${wins(k.stay)}.`,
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

/**
 * After a discard of mine was won on: what its chances were against the
 * winner, and whom it was and was not safe from. A tile is 現物 genbutsu
 * against one player; that says nothing about the other two.
 */
export function explainDealIn(a: TurnAnalysis, c: Candidate, winner: number): string {
  const me = a.view.me
  const line = c.risks.find((r) => r.seat === winner)
  const t = a.threats.find((x) => x.seat === winner)
  if (!line || !t) return ''
  const thrown = tile(c.kind, c.aka)
  let text = `Against ${who(me, winner)}${threatWord(t)}, ${thrown} was ${line.safety.label}: ${line.safety.detail}. It was ${about(line.prob)} to deal in.`
  const safeFrom = c.risks.filter((r) => r.seat !== winner && r.safety.id === 'genbutsu' && a.threats.some((x) => x.seat === r.seat && (x.kind === 'riichi' || x.tenpai >= 0.2)))
  if (safeFrom.length) {
    const names = safeFrom.map((r) => relativeSeat(me, r.seat)).map((r) => `${r.jp} ${r.romaji}`)
    text += ` It was {{genbutsu}} against ${names.join(' and ')}, and only against them: {{furiten}} stops a player winning on a tile from their own discards, and says nothing about anyone else's hand.`
  }
  if (c.grade === 'best') {
    text += ` It was still the right tile to throw: counting every opponent, no other discard was clearly better.`
    if (line.prob >= 0.01 && line.prob < 0.34) text += ` A chance this size comes up about one time in ${Math.round(1 / line.prob)}.`
  } else {
    text += ` The better discard was ${label(a.best)}, by about ${pts(c.loss)} points.`
  }
  return text
}

/** Han a set of this honor is worth to me: none for a guest wind, one for a dragon or a wind of mine, two for 連風牌. */
function setHan(a: TurnAnalysis, k: Kind): number {
  if (!isHonor(k)) return 0
  return (k >= 31 ? 1 : 0) + (k === a.view.bakaze ? 1 : 0) + (k === a.view.jikaze ? 1 : 0)
}

/**
 * Loose honors that the figures cannot tell apart, put in the order they are
 * usually thrown. The lookahead gives a loose 役牌 yakuhai only the few points
 * its next draw or two are worth, well inside the margin for "as good", so
 * here the convention says more than the number does, and says why.
 */
function honorOrder(a: TurnAnalysis, chosen: Candidate): { point: Point; first: Kind[]; later: Kind[] } | null {
  const loose = (c: Candidate): boolean => isHonor(c.kind) && a.view.counts[c.kind] === 1 && !c.riichi
  if (!loose(chosen)) return null
  const kinds = [...new Set(a.candidates.filter((c) => loose(c) && (c === chosen || c.grade === 'best')).map((c) => c.kind))]
  const groups = [0, 1, 2].map((han) => kinds.filter((k) => setHan(a, k) === han).sort((x, y) => x - y)).filter((g) => g.length)
  if (groups.length < 2) return null
  const worth = ['nothing ({{otakaze}})', 'one han', 'two han (it is both {{bakaze}} and {{jikaze}})']
  const sets = [...groups].reverse().map((g, i) => {
    const names = series(g.map((k) => tile(k)), 'or')
    return i === 0 ? `To you a set of ${names} would be worth ${worth[setHan(a, g[0])]}` : `${names} ${worth[setHan(a, g[0])]}`
  })
  const order = groups.map((g) => series(g.map((k) => tile(k)), 'and')).join(', then ')
  const mine = setHan(a, chosen.kind)
  const first = groups[0]
  let text = `The figures put these loose honors within about ${GRADE_BEST} points of each other, too close for them to call. The usual order does: ${order}. ${sets.join(', ')}. A {{yakuhai}} pair can also be called from anyone, which a loose one may become.`
  if (setHan(a, first[0]) < mine) text += ` So ${series(first.map((k) => tile(k)), 'or')} would normally go before ${tile(chosen.kind)}.`
  return {
    point: { title: 'Which honor goes first', text, weight: 0 },
    first: setHan(a, first[0]) < mine ? first : [],
    later: kinds.filter((k) => setHan(a, k) > mine),
  }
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
    // Right move. What makes it right is shown against the best move that is
    // really worse (one within the "best" margin has nothing to contrast), and
    // kept folded: the verdict is the answer, the comparison is further reading.
    const rival = a.candidates.find((c) => c !== chosen && c.grade !== 'best') ?? a.candidates.find((c) => c !== chosen)
    const points = rival ? contrast(a, chosen, rival) : []
    if (rival) for (const p of points) p.text = p.text.replace(/\bYou backed off\b/, 'Backing off would be a mistake').replace(/\bYou give up\b/, 'That gives up')
    // Other discards that come out the same, so the player is not left
    // wondering whether theirs was the only right answer.
    const honors = honorOrder(a, chosen)
    // An honor that is usually kept longer is not offered as "just as good", whatever the figures say.
    const equals = a.candidates
      .filter((c) => c !== chosen && c !== best && c.grade === 'best' && c.kind !== chosen.kind && !honors?.later.includes(c.kind))
      .slice(0, 3)
    const names = equals.map(label)
    const also = names.length ? ` ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are` : `${names[0]} is`} just as good.` : ''
    let why = ''
    if (rival) {
      const behind = rival.loss - chosen.loss
      const margin = behind < 10 ? 'about the same' : `about ${pts(behind)} points behind`
      why =
        rival.kind === chosen.kind && rival.aka === chosen.aka
          ? rival.riichi
            ? `Why not declare {{riichi}}? (${margin})`
            : `Why not stay {{dama}}? (${margin})`
          : `Why not ${label(rival)}? The next best, ${margin}`
    }
    return {
      grade: 'best',
      loss: chosen.loss,
      headline:
        (honors?.first.length
          ? `${label(chosen)} comes out as well as any discard here.`
          : chosen === best || honors?.later.includes(best.kind)
            ? `Best move: ${label(chosen)}.`
            : `${label(chosen)} is as good as ${label(best)}.`) + also,
      points: [...(honors ? [honors.point] : []), ...(rival ? [{ title: why, text: points.map((p) => p.text).join(' '), weight: 0, fold: true }] : [])],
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
        text: `${callLabel(other)} leaves a hand that ${wins(other)}.`,
        weight: 0,
      })
      return
    }
    const bCalls = b.action !== 'pass'
    const cCalls = c.action !== 'pass'
    if (bCalls && !cCalls) {
      const yaku = topYaku(bc)
      const after = yakuAfterCall(bc)
      const odds = `it wins ${about(b.winProb)} of the time instead of ${pct(c.winProb)}`
      let text: string
      if (b.shanten < c.shanten) {
        text = `Calling ${called} takes the hand from ${shantenWord(c.shanten)} to ${shantenWord(b.shanten)}: ${odds}.`
        if (after.text) text += ` ${after.text}`
      } else {
        // The count does not move (a hand counted towards 七対子 chiitoitsu, or
        // a set that was already complete in the count), but the hand does.
        text = `Calling ${called} does not bring the hand a step closer to tenpai: it is ${shantenWord(b.shanten)} either way. What changes is how it can be finished: ${yaku ? `${yaku} is now its yaku, and ` : ''}once it is open every other set can be taken from a discard as well as drawn. So ${odds}.`
        if (after.partial) text += ` ${after.text}`
      }
      if (hopeless(c)) text += ` Open, it is worth about ${pts(b.winPoints)}.`
      else if (b.winPoints < c.winPoints) text += ` Open, it is worth about ${pts(b.winPoints)} against about ${pts(c.winPoints)} closed, so you trade value for speed and come out ahead.`
      else text += ` It is worth no less for it: about ${pts(b.winPoints)} open against about ${pts(c.winPoints)} closed.`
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
        let text = `Closed, this hand ${wins(bc)}. After the call it ${hopeless(cc) ? 'almost never wins' : `wins ${pct(cc.winProb)} but only for about ${pts(cc.winPoints)}`}: {{riichi}}, {{uradora}} and the other closed-hand han are gone.`
        if (cc.shanten >= bc.shanten) text += ` The call does not even bring the hand closer to tenpai.`
        else if (bc.shanten <= 1 && bc.ukeire >= 14) text += ` The hand was already close with a wide shape, so staying {{menzen}} costs little speed.`
        // A tenpai that cannot take every one of its tiles by ron is part of why the call is worth less.
        const after = yakuAfterCall(cc)
        if (after.partial) text += ` ${after.text}`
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
        text: `${callLabel(b)} leaves a hand that ${wins(b)}; ${callLabel(c)} leaves one that ${wins(c)}.`,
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
