import type { Term } from './types'

/**
 * The glossary: every term an explanation can name. Japanese is primary (jp,
 * romaji); `en` is only a gloss. Text fields may use [[123m]] for tiles and
 * {{id}} to link another term ({{yaku:<id>}} for a yaku).
 *
 * Statistics come from analyses of Tenhou game logs (鳳凰卓 where available) and
 * from the published simulations built on them.
 */
export const TERMS: Term[] = [
  // shape: tile efficiency and hand shape
  {
    id: 'shanten',
    jp: '向聴',
    romaji: 'shanten',
    en: 'steps away from tenpai',
    category: 'shape',
    short: `How many useful tiles your hand still has to take in before it is {{tenpai}}.`,
    body: `{{tenpai}} is 0-shanten, {{iishanten}} is 1-shanten, and each step up means one more useful tile is needed. [[123m45678p2246s1z]] is 1-shanten: it needs one of [[369p]] and the [[5s]], and whichever comes first makes it tenpai.

The ordinary four-groups-and-a-pair hand, {{yaku:chiitoitsu}} and {{yaku:kokushi}} are counted separately and the real number is the lowest of the three. At the deal the average hand is 3.6-shanten; 3- and 4-shanten starts make up three quarters of all hands.

The number alone does not rank discards. Two discards can leave the same shanten and very different {{ukeire}}, and a 1-shanten hand that accepts 2 tiles is slower than a 2-shanten hand that accepts 20.`,
    when: `Every turn. Count the complete {{mentsu}}, then the {{taatsu}} and pairs that can still become one, up to five {{block}} in all.`,
    mistake: `Counting a sixth block as progress. Only four groups and a pair fit in a hand, so adding [[12m]] to five existing blocks lowers nothing.`,
    related: ['tenpai', 'iishanten', 'ukeire', 'block', 'shanten-modoshi'],
  },
  {
    id: 'tenpai',
    jp: '聴牌',
    romaji: 'tenpai',
    en: 'one tile from winning',
    category: 'shape',
    short: `A hand that needs exactly one more tile to be complete.`,
    body: `[[234m567m34p678s99s]] is tenpai on [[2p]] and [[5p]]. Tenpai is the only state from which you can win on somebody else's discard, so the step into it is worth more than any earlier step: four players' tiles now work for you instead of one draw a turn.

Tenpai does not need a yaku, but winning does. A {{yakunashi}} tenpai collects the {{noten}} payment at {{ryuukyoku}} and nothing else, unless {{riichi}} or a lucky last-tile yaku rescues it.

For scale: by turn 8 about 18% of all hands still in play are tenpai and another 41% are {{iishanten}}; by turn 12 it is 36% tenpai.`,
    examples: [{ tiles: '234m 567m 34p 678s 99s', caption: `Tenpai on [[2p]] and [[5p]].` }],
    when: `{{shanten}} is 0 and at least one copy of a winning tile is somewhere other than your own hand.`,
    mistake: `Treating tenpai as the goal. The goal is the win: a dead or yakuless tenpai one turn sooner is worth less than a live {{ryanmen}} one turn later.`,
    related: ['shanten', 'iishanten', 'machi', 'noten', 'keiten', 'karaten'],
  },
  {
    id: 'iishanten',
    jp: '一向聴',
    romaji: 'iishanten',
    en: 'one step from tenpai',
    category: 'shape',
    short: `One tile from {{tenpai}}: the slowest step of a hand, and the one where shape matters most.`,
    body: `Getting from iishanten to tenpai takes longer than any other step, because {{ukeire}} shrinks as {{shanten}} falls and you still cannot win on a discard. Build the hand to arrive at a wide iishanten, not a wide 2-shanten.

[[234m2378s22567p1z]] waits for [[1469s]], 16 tiles. Swap the [[1z]] for a second [[2s]] and it becomes a {{kanzen-iishanten}} that accepts 20.

The types, as tiles accepted / tiles that leave a {{ryanmen}} wait: {{kutsuki}} about 40 / 16, {{atamanashi}} 28 / 12 (28 / 28 with a closed triplet), kanzen iishanten 20 / 20, two ryanmen plus a {{yojouhai}} 16 / 16, {{yaku:chiitoitsu}} 9 / 0.

Against a riichi this is the judgement zone: tenpai usually pushes, 2-shanten folds, and iishanten depends on shape, value and turn ({{oshihiki}}).`,
    examples: [
      { tiles: '234m 2378s 22567p 1z', caption: `Two ryanmen and a spare tile: [[1469s]], 16 tiles.` },
      { tiles: '234m 22378s 22567p', caption: `{{kanzen-iishanten}}: the same plus [[2s]] and [[2p]], 20 tiles.` },
    ],
    when: `{{shanten}} is 1.`,
    mistake: `Maximising acceptance at 2-shanten and arriving at a narrow iishanten; in an open hand, relying on {{atamanashi}} or {{kutsuki}} shapes, where no call can make the pair.`,
    related: ['shanten', 'tenpai', 'kanzen-iishanten', 'kutsuki', 'atamanashi', 'yojouhai', 'ukeire'],
  },
  {
    id: 'ukeire',
    jp: '受け入れ',
    romaji: 'ukeire',
    en: 'tiles that advance the hand',
    category: 'shape',
    short: `The tiles that bring your hand one step closer, counted as copies still unseen.`,
    body: `[[123456m2378p99s1z]] accepts [[1469p]]: four kinds, 16 tiles. If two [[1p]] are already on the table it is 14. Count what is left, not what the shape could take in theory: discards, melds, the dora indicator and your own hand all use up copies.

Wider is not automatically better. Prefer the discard that leaves the better {{iishanten}}, a {{ryoukei}} final wait, a yaku, or tiles you can call, even at four tiles fewer right now. The standard case is {{five-block}}: 24 tiles against 28 at 2-shanten, but 20 against 16 at iishanten, which is the step that takes longest.

Reading the {{yama}} sharpens the count ({{yama-yomi}}): a tile nobody seems to be holding is worth more than one that is probably sitting in three hands.`,
    examples: [{ tiles: '123456m 2378p 99s 1z', caption: `Accepts [[1469p]], 16 tiles when none are visible.` }],
    when: `For each candidate discard, add up 4 minus the visible copies of every tile kind that lowers {{shanten}}.`,
    mistake: `Taking four extra tiles now for a worse iishanten, a {{gukei}} wait or a {{yakunashi}} tenpai; counting copies that are already in the {{kawa}}.`,
    related: ['shanten', 'iishanten', 'nidouke', 'five-block', 'yama-yomi'],
  },
  {
    id: 'shanten-modoshi',
    jp: '向聴戻し',
    romaji: 'shanten modoshi',
    en: 'stepping back a shanten',
    category: 'shape',
    short: `Deliberately going back one step, usually from {{tenpai}} to {{iishanten}}, to rebuild the hand into something worth more.`,
    body: `As a rule you never go backwards, because one step of {{shanten}} costs several turns. The exceptions are about what the tenpai is worth.

The usual case is a tenpai you do not want to {{riichi}}: no yaku, no dora, a {{gukei}} wait. Such a hand in {{dama}} cannot win by ron at all, and an iishanten keeps more {{tegawari}} than a tenpai does. [[12m456m345p678s99s]] is tenpai on [[3m]] only; drawing [[6p]] and cutting [[1m]] gives it up for an iishanten built on [[3456p]] that accepts 48 tiles, 20 of which leave a ryanmen or better. The working rule: riichi a yakuless hand when you make it tenpai, and if you will not riichi it, do not sit in tenpai.

The other case is {{oorasu}}: a tenpai that does not change your placement even when it wins is broken up to build the hand that does ({{gyakuten}}).`,
    examples: [{ tiles: '2m 456m 3456p 678s 99s', caption: `After stepping back: a {{yonrenkei}} and a floating [[2m]] instead of a [[12m]] {{penchan}} wait.` }],
    when: `You are tenpai on a hand you would not riichi (yakuless, bad wait, still before about turn 8) and stepping back leaves a wide iishanten; or the win as it stands changes nothing in oorasu.`,
    mistake: `Stepping back from a tenpai that should simply have been a riichi, or the reverse: holding a {{yakunashi}} dama for turns while hoping for an upgrade.`,
    related: ['tegawari', 'yakunashi', 'dama', 'riichi', 'gukei', 'gyakuten'],
  },
  {
    id: 'mentsu',
    jp: '面子',
    romaji: 'mentsu',
    en: 'complete group of three',
    category: 'shape',
    short: `A finished group: a {{shuntsu}} (sequence) or a {{koutsu}} (triplet); a {{kan}} also counts as one.`,
    body: `A standard hand is four mentsu and a {{jantou}}. [[123p]] and [[777z]] are both mentsu. Each one you complete takes two off your {{shanten}}, which makes it the strongest {{block}} there is.

Breaking one is rarely right. The real exceptions are folding ({{betaori}} breaks anything) and a change of plan with the value to justify it, such as a {{honitsu-plan}} that is clearly worth more than the hand you hold.

Watch for a tile doing two jobs. In [[555567m]] the fourth [[5m]] is not spare: it belongs to [[567m]], and declaring a kan there throws a group away.`,
    when: `Three consecutive tiles of one suit, or three identical tiles.`,
    mistake: `Breaking a finished group to chase {{yaku:tanyao}} or a {{honitsu-plan}} that the hand's value does not justify; a kan that uses a tile a sequence needed.`,
    related: ['shuntsu', 'koutsu', 'taatsu', 'jantou', 'block'],
  },
  {
    id: 'shuntsu',
    jp: '順子',
    romaji: 'shuntsu',
    en: 'sequence of three',
    category: 'shape',
    short: `Three consecutive tiles of one suit, such as [[345s]].`,
    body: `Sequences are far easier to finish in a closed hand than triplets: a {{ryanmen}} takes 8 tiles, a pair becomes a {{koutsu}} with only 2. That is why hands shaped for {{yaku:pinfu}} are the default and triplet hands are the exception.

Middle sequences form more easily than edge ones. [[345s]] can grow from [[34s]], [[35s]] or [[45s]]; [[123s]] only from [[12s]] or [[23s]]. Honors cannot make one at all.

An open sequence can only be called from {{kamicha}} ({{chii}}), so calling speeds up a sequence much less than {{pon}} speeds up a triplet.`,
    when: `Three consecutive numbers in the same suit.`,
    mistake: `Seeing [[4567p]] as a sequence plus a useless tile instead of a strong four-tile shape ({{yonrenkei}}).`,
    related: ['mentsu', 'koutsu', 'taatsu', 'ryanmen', 'chii'],
  },
  {
    id: 'koutsu',
    jp: '刻子',
    romaji: 'koutsu',
    en: 'three identical tiles',
    category: 'shape',
    short: `Three identical tiles; 暗刻 ankou when concealed, 明刻 minkou when made by {{pon}}.`,
    body: `[[777z]] is a koutsu. Only two tiles in the whole set turn a pair into one, but pon can take them from any of three players, which is why pairs are the fuel of open hands.

A concealed koutsu gives {{fu}} (4 for 2-8, 8 for terminals and honors, half that when open) and flexibility: next to another tile it can act as pair-plus-one. [[2223m]] waits on [[14m]] as [[22m]] + [[23m]] and on [[3m]] as [[222m]] + [[3m]].

In a pairless {{iishanten}} a closed koutsu is insurance, since it can turn into the {{jantou}} and leave a {{ryanmen}} wait ({{atamanashi}}).`,
    when: `Three identical tiles in hand or melded.`,
    mistake: `Declaring {{kan}} on a triplet that was doing two jobs; over-rating {{yaku:toitoi}} built on pairs of 3-7, which nobody discards.`,
    related: ['toitsu', 'pon', 'kan', 'shanpon', 'mentsu'],
  },
  {
    id: 'toitsu',
    jp: '対子',
    romaji: 'toitsu',
    en: 'two identical tiles',
    category: 'shape',
    short: `Two identical tiles: the future {{jantou}}, or a {{koutsu}} waiting for its third.`,
    body: `A hand needs one pair, and a second one is useful. With [[23m22p778s]] around two finished groups, the hand accepts 20 tiles; with only one pair it would accept 16. A third pair adds just 2 more.

So for a closed hand two pairs is the ideal count. With three, thin the pair that sits in the strongest {{block}} ([[445p]] becomes [[45p]]) rather than cutting from a weak one. If you plan to open the hand, keep all three: every pair is a live {{pon}}.

Four pairs: keep {{yaku:chiitoitsu}} and the ordinary hand both alive unless the ordinary hand is strong. Five pairs: chiitoitsu is one away and usually the main line. Terminal and {{otakaze}} pairs are the easiest to pon; pairs of 3-7 are the hardest, but they grow into a {{ryanmen}} from either side.`,
    when: `Count the pairs in the hand: 0, 1, 2, 3, or 4 and more each call for a different plan.`,
    mistake: `With three pairs, cutting from the weak block instead of thinning the strong one; holding three middle pairs for {{yaku:toitoi}}.`,
    related: ['jantou', 'koutsu', 'shanpon', 'toitsu-otoshi', 'pon'],
  },
  {
    id: 'jantou',
    jp: '雀頭',
    romaji: 'jantou',
    en: 'the pair of a hand',
    category: 'shape',
    short: `The pair in a finished hand, also called 頭 atama (head).`,
    body: `Every standard hand needs exactly one, and no call can make it: the pair comes from a draw, or from the winning tile on a {{tanki}} or {{shanpon}} wait. That is why an open hand must know where its pair is before it starts calling.

[[123m2378s456789p]] has three groups and no pair at all ({{atamanashi}}). When you choose which {{block}} to drop, keep the one most likely to become the pair.

The head also decides yaku: a pair of {{yakuhai}} costs {{yaku:pinfu}} and adds 2 {{fu}}; a pair of terminals or honors costs {{yaku:tanyao}}.`,
    when: `Check each candidate discard: does the hand still have a pair, or a block that can become one?`,
    mistake: `Discarding the tile that leaves no pair candidate; calling into a hand with no pair and ending on a bare {{tanki}}.`,
    related: ['toitsu', 'atamanashi', 'tanki', 'mentsu'],
  },
  {
    id: 'taatsu',
    jp: '塔子',
    romaji: 'taatsu',
    en: 'two tiles toward a sequence',
    category: 'shape',
    short: `Two tiles that one more tile turns into a {{shuntsu}}: a {{ryanmen}}, {{kanchan}} or {{penchan}}.`,
    body: `[[34p]] takes 8 tiles, [[24p]] and [[12p]] take 4 each. A kanchan still beats a penchan, because one draw upgrades it ([[24p]] plus [[5p]] becomes [[45p]]) while [[12p]] needs two.

Three-tile versions such as [[344p]], [[244p]] and [[246p]] finish like a taatsu and leave something over: a pair, or a second chance.

When a {{block}} has to go, this is the order to keep them, best first: ryanmen with a pair ([[445p]]), ryanmen, kanchan or penchan with a pair ([[112p]], [[577p]]), {{ryankan}} ([[468p]]), {{yakuhai}} pair, pair of 3-7, bare kanchan, penchan, terminal or {{otakaze}} pair.`,
    when: `Two tiles of one suit one or two numbers apart.`,
    mistake: `Treating all taatsu as equal; cutting a kanchan to keep a penchan.`,
    related: ['ryanmen', 'kanchan', 'penchan', 'ryankan', 'block', 'taatsu-otoshi'],
  },
  {
    id: 'ryanmen',
    jp: '両面',
    romaji: 'ryanmen',
    en: 'two-sided shape or wait',
    category: 'shape',
    short: `Two consecutive tiles open at both ends, such as [[34m]] waiting on [[2m]] and [[5m]].`,
    body: `Up to 8 tiles, twice any other two-tile shape. More than half of all riichi (54-59%) wait on a ryanmen or wider, and {{yaku:pinfu}} requires one.

They are not all equal, because outside tiles get discarded more. Riichi win rates: 57.1% for a 1-4 or 6-9 wait, 52.7% for 2-5 or 5-8, 50.3% for 3-6 or 4-7. A [[23m]] with two of its tiles gone wins about as often as a [[45m]] with all eight live.

Its weakness is that every defensive tool is aimed at it. {{suji}} and {{kabe}} work precisely because this is the wait people expect.`,
    examples: [{ tiles: '34m', caption: `Waits on [[2m]] and [[5m]].` }],
    when: `A {{taatsu}} from [[23m]] to [[78m]]; [[12m]] and [[89m]] are {{penchan}}.`,
    mistake: `Calling a ryanmen good when only two or three of its tiles are left; count live tiles, not the shape ({{ryoukei}}).`,
    related: ['taatsu', 'ryoukei', 'suji', 'sanmenchan', 'kanchan'],
  },
  {
    id: 'kanchan',
    jp: '嵌張',
    romaji: 'kanchan',
    en: 'middle-gap shape or wait',
    category: 'shape',
    short: `Two tiles with a gap between them, such as [[46m]] waiting on [[5m]].`,
    body: `Four tiles, and 2 {{fu}} when you win on it. What makes a kanchan good depends on whether you are still building or already waiting.

While building, inner is better: [[46m]], [[35m]] and [[57m]] become a {{ryanmen}} on two different draws, [[24m]] and [[13m]] on one. At {{tenpai}} it reverses, because outside tiles are discarded more. Riichi win rates for a single-tile wait: on a 2 or 8 43.6%, on a 3 or 7 40.0%, on a 4 or 6 34.9%, on a 5 32.2%. So a bad wait wins 60-80% as often as a ryanmen, not half as often.

Do not hold back a riichi to upgrade a lone kanchan. The tiles that turn [[46m]] into a ryanmen arrive about 6% of the time per draw, and the gain is one extra kind of tile.`,
    examples: [{ tiles: '46m', caption: `Waits on [[5m]] only.` }],
    when: `Two tiles of one suit exactly two apart.`,
    mistake: `Delaying riichi for a {{tegawari}} that rarely comes; keeping [[46m]] as the final wait when a [[13m]] wait on the outside tile was available.`,
    related: ['taatsu', 'ryankan', 'penchan', 'gukei', 'suji-hikkake'],
  },
  {
    id: 'penchan',
    jp: '辺張',
    romaji: 'penchan',
    en: 'edge shape or wait',
    category: 'shape',
    short: `[[12m]] waiting on [[3m]], or [[89m]] waiting on [[7m]].`,
    body: `Four tiles, and the weakest {{taatsu}} to build with: it needs two draws to become a {{ryanmen}} ([[12m]] plus [[4m]] is still only [[24m]]) and can never be part of a {{ryankan}}. While the hand is still loose, a penchan is worth about as much as a lone middle tile.

The decision depends on value. A cheap hand cuts the penchan and builds a better shape from a 3-7 tile. A hand with two or more dora keeps it, because any tenpai is then worth a {{riichi}}.

As a final wait it equals a {{kanchan}} on a 3 or 7, about a 40% riichi win rate. Penchan are also why {{suji}} 3 and 7 are less safe than suji 2 and 8 (4.5% against 3.0%).`,
    examples: [{ tiles: '12m', caption: `Waits on [[3m]] only.` }],
    when: `The taatsu is [[12m]] or [[89m]] in any suit.`,
    mistake: `Keeping a penchan over a 3-7 {{koritsuhai}} in a cheap, slow hand; cutting it from a hand whose value justifies any tenpai.`,
    related: ['taatsu', 'kanchan', 'gukei', 'koritsuhai'],
  },
  {
    id: 'koritsuhai',
    jp: '孤立牌',
    romaji: 'koritsuhai',
    en: 'isolated tile',
    category: 'shape',
    short: `A tile with nothing within two of it in its suit, or a single honor; also called 浮き牌 ukihai (floating tile).`,
    body: `Its worth is the number of tiles that turn it into a pair or a {{taatsu}}: 3 for an {{otakaze}}, 11 for a 1 or 9, 15 for a 2 or 8, 19 for a 3-7.

That gives the default order for discarding lone tiles, first out first: otakaze, 1 and 9, {{yakuhai}} ({{bakaze}} before dragons before your own {{jikaze}}, and a copy already discarded before a live one), 2 and 8, then 5, 3 and 7, 4 and 6, and last the {{akadora}}. With akadora in play 4 and 6 outrank 3 and 7 because they take the akadora into a {{ryanmen}}.

Neighbours change the value. In [[14m]] the [[1m]] adds almost nothing, because everything it could connect with, the [[4m]] connects with too. A lone {{dora}} outranks a lone middle tile while the hand is below {{mangan}}.`,
    when: `No tile of the same suit within two numbers. It matters most when the hand has four {{block}} or fewer and needs a new one.`,
    mistake: `Keeping [[1m]] next to [[4m]]; cutting a 3-7 koritsuhai to keep a terminal in a {{kutsuki}} hand; cutting a lone dora on turn 1 from a hand that needs it to be worth playing.`,
    related: ['block', 'kutsuki', 'otakaze', 'yakuhai', 'chunchanpai', 'yaochuuhai'],
  },
  {
    id: 'block',
    jp: 'ブロック',
    romaji: 'block',
    en: 'a group or group-to-be',
    category: 'shape',
    short: `The unit of hand-building: a {{mentsu}}, a {{taatsu}}, a pair, or a small cluster that will yield one group.`,
    body: `A hand needs five: four groups and the {{jantou}}. [[123m67m23p334s33z4z]] reads as five blocks ([[123m]], [[67m]], [[23p]], [[334s]], [[33z]]) and one loose [[4z]].

Reading in blocks answers the discard question directly. With five blocks, the tile outside them goes. With six, the weakest block goes ({{mentsu-over}}). With four, the best {{koritsuhai}} is the seed of the fifth.

Keep a block to three tiles unless the fourth earns its place, as it does in a {{yonrenkei}} or {{nakabukure}}.`,
    examples: [{ tiles: '123m 67m 23p 334s 33z 4z', caption: `Five blocks and a loose [[4z]].` }],
    when: `From about 3-shanten down, split the hand into blocks before choosing a discard.`,
    mistake: `Counting two shapes that want the same tile as two full blocks ({{nidouke}}); letting a block swell to four tiles with no reason.`,
    related: ['five-block', 'mentsu-over', 'taatsu', 'mentsu', 'nidouke'],
  },
  {
    id: 'five-block',
    jp: '5ブロック理論',
    romaji: 'go block riron',
    en: 'the five-block method',
    category: 'shape',
    short: `Build the hand around exactly five {{block}} and discard what lies outside them.`,
    body: `Compared with keeping a sixth block, the five-block hand accepts fewer tiles at 2-shanten (24 against 28) but more at {{iishanten}} (20 against 16). Iishanten is the slow step, so the trade is worth it.

Once the five are fixed, cut the loose tiles, starting with the ones attached to your strongest block: with [[445p]] and a pair elsewhere, the extra [[4p]] goes before any weak block is touched.

It is not dogma. Six blocks still beat five blocks plus two useless tiles, and only a {{ryanmen}} is really settled. When some of your five are {{kanchan}} or {{penchan}}, keep a strong {{koritsuhai}} or a sixth candidate until iishanten so a weak block can be replaced.`,
    examples: [{ tiles: '123m 67m 23p 334s 33z 4z', caption: `Five blocks are set; [[4z]] goes.` }],
    when: `The hand shows five clear blocks, or six and a choice to make.`,
    mistake: `Cutting by raw {{ukeire}} every turn and arriving at iishanten with bad shapes and nothing to replace them; locking in five blocks when two of them are penchan.`,
    related: ['block', 'mentsu-over', 'ukeire', 'iishanten', 'nidouke'],
  },
  {
    id: 'mentsu-over',
    jp: 'メンツオーバー',
    romaji: 'mentsu over',
    en: 'one block too many',
    category: 'shape',
    short: `Six or more {{block}} in a hand that can only use five, so one has to go.`,
    body: `[[23m67m3379p45789s]] holds six: [[23m]], [[67m]], [[33p]], [[79p]], [[45s]], [[789s]]. The weakest, [[79p]], is the one to drop ({{taatsu-otoshi}}).

Choose by block strength, then discount overlap. With [[23m]] and [[56m]] both wanting [[4m]], dropping either costs only 4 tiles ({{nidouke}}). Keep the block most likely to become the {{jantou}}.

Delay the choice only for a reason: a block that carries the hand's yaku ({{yaku:sanshoku-doujun}}, {{yaku:ittsuu}}), a block holding {{dora}}, a key tile that has gone dead, a hand that must stay {{yaku:pinfu}}, or a suit too dangerous to discard right now. Otherwise decide before {{iishanten}}.`,
    examples: [{ tiles: '23m 67m 3379p 45789s', caption: `Six blocks; [[79p]] is the weakest.` }],
    when: `The hand splits into six blocks.`,
    mistake: `Carrying six blocks into iishanten out of indecision; dropping the pair candidate, or the block that held the only yaku.`,
    related: ['five-block', 'block', 'taatsu-otoshi', 'nidouke'],
  },
  {
    id: 'ryoukei',
    jp: '良形',
    romaji: 'ryoukei',
    en: 'good shape, good wait',
    category: 'shape',
    short: `A {{ryanmen}} or wider with its tiles still live; the opposite of {{gukei}}.`,
    body: `The working definition: at least two kinds of tile and about six live copies, as in [[34m]] or the {{nobetan}} [[3456m]]. A {{shanpon}} that includes an honor pair with three or more copies live counts too, because honors get discarded.

The gap is large. A first riichi on a ryanmen at turn 8 wins about 57% of the time; on a bad shape about 43%. One-on-one against another riichi, two ryanmen split the wins evenly, while a one-sided wait wins about a third, so it takes more than two extra {{han}} for the bad wait to be the better bet.

The distinction runs through every decision: riichi or {{dama}}, {{oshihiki}}, and which tiles to call (call the bad shapes; the good ones fill themselves).`,
    when: `At tenpai: two or more kinds and about six live tiles, or an honor shanpon with three live. Before tenpai: judge by the worst wait the hand can end up with.`,
    mistake: `Calling a ryanmen ryoukei by its shape when half its tiles are in the {{kawa}}.`,
    related: ['gukei', 'ryanmen', 'machi', 'riichi', 'oshihiki'],
  },
  {
    id: 'gukei',
    jp: '愚形',
    romaji: 'gukei',
    en: 'bad shape, bad wait',
    category: 'shape',
    short: `A {{kanchan}}, {{penchan}}, number-tile {{shanpon}} or {{tanki}}: four tiles or fewer.`,
    body: `A gukei wait wins 60-80% as often as a {{ryanmen}}, not half as often, and it matters a great deal which tile it waits on. A riichi on [[13m]] waiting for [[2m]] wins about 44%; on [[46m]] waiting for [[5m]] about 32%.

Whether the tile looks safe matters even more. Per turn, a non-tenpai opponent feeds a kanchan on a 2 or 8 about 1% of the time, and about 3% when it is a {{suji-hikkake}}. A kanchan on a {{muji}} middle tile is fed under 0.5% of the time.

Value decides the rest. A gukei riichi with a dora or a yaku is fine: a 2,600-point gukei riichi at turn 8 is worth about +800 points on average. A gukei riichi with nothing else is marginal, about +500 at turn 5 and slightly negative from turn 8. Against someone else's riichi, a gukei tenpai needs real value to push.`,
    when: `The final wait is one kind of tile, or two kinds with four copies or fewer.`,
    mistake: `Refusing every gukei riichi regardless of value; treating a wait on a 5 and a wait on a discarded-around 2 as the same thing.`,
    related: ['ryoukei', 'kanchan', 'penchan', 'suji-hikkake', 'tegawari'],
  },
  {
    id: 'tegawari',
    jp: '手変わり',
    romaji: 'tegawari',
    en: 'a later improvement of the hand',
    category: 'shape',
    short: `A draw that improves a hand which is already {{tenpai}}: a better wait or more {{han}}.`,
    body: `Waiting for one has a price. Every turn in {{dama}} gives up the {{riichi}} han, {{ippatsu}}, {{uradora}} and the pressure on the table.

So it has to be likely. A lone [[46m]] becomes a {{ryanmen}} about 6% of the time per draw and gains one kind of tile: riichi now. [[23457p]] waiting on [[6p]] improves on [[1348p]], four kinds against a four-tile wait, and can afford a few early turns. Rules of thumb: wait only early (by turn 7 or 8) and only with several times as many improving tiles as winning tiles, or about six improving kinds; from turn 9, riichi.

A {{tanki}} is the natural exception, since any draw can become a better wait. Stay in dama while you look for an honor or a suji tile, but take any ron you are offered.`,
    when: `You are tenpai, the wait or value is poor, and it is still early. Count the tiles that improve the hand against the tiles that win it.`,
    mistake: `Staying dama for one or two kinds of improvement; letting a winning tile pass while fishing for a better one.`,
    related: ['dama', 'riichi', 'shanten-modoshi', 'tanki', 'kanchan'],
  },
  {
    id: 'kanzen-iishanten',
    jp: '完全一向聴',
    romaji: 'kanzen iishanten',
    en: 'perfect one-away shape',
    category: 'shape',
    short: `An {{iishanten}} of two {{ryanmen}} and two pairs with no wasted tile.`,
    body: `[[234m22378s22567p]] accepts [[1469s]], [[2s]] and [[2p]]: 20 tiles, and every one of them leaves a ryanmen wait. That is exactly 4 tiles more than the same hand with a {{yojouhai}} in place of the second pair.

It is the standard target for a closed hand and also the best open shape, since every accepted tile can be called.

The price is that there is no slot for an {{anzenpai}}. In an even position around turn 8 the 4 tiles are worth more than an anzenpai; with a cheap hand late, or a lead to protect, taking the anzenpai is reasonable ({{sakigiri}}). And it is still not tenpai: against a riichi even this shape folds more readily than a {{gukei}} tenpai, and in the middle game it needs at least 3 han before pushing a {{muji}} tile is even close.`,
    examples: [{ tiles: '234m 22378s 22567p', caption: `Accepts [[1469s]] [[2s]] [[2p]]: 20 tiles, all leaving a ryanmen.` }],
    when: `{{shanten}} is 1, every tile belongs to a block, and the blocks are two groups, two ryanmen and two pairs (one pair sharing a ryanmen, like [[223s]]).`,
    mistake: `Breaking the [[223s]] joint early for an {{anzenpai}} in a hand worth winning; assuming it always beats a shape that keeps a yaku.`,
    related: ['iishanten', 'yojouhai', 'toitsu', 'sakigiri', 'atamanashi'],
  },
  {
    id: 'kutsuki',
    jp: 'くっつき一向聴',
    romaji: 'kuttsuki iishanten',
    en: 'floating-tile one-away',
    category: 'shape',
    short: `An {{iishanten}} of three groups, a pair and two floating tiles, where anything that sticks to a {{koritsuhai}} makes {{tenpai}}.`,
    body: `[[234678m37s22567p]] accepts every souzu tile and [[2p]]: 36 tiles. But only [[2468s]], 16 tiles, leave a {{ryanmen}}; the rest end on a {{kanchan}}, {{shanpon}} or {{tanki}}. With {{koritsuhai}} in two different suits the count reaches about 40. It is the widest iishanten and the least certain about its final wait.

Its quality is the quality of the koritsuhai. Tiles from 3 to 7 are best. A koritsuhai that is really a four-tile shape, a {{yonrenkei}} like [[3456p]] or a {{nakabukure}} like [[4556p]], is better still and nearly always ends on a ryanmen.

It is weak in an open hand: you cannot call a tile to pair up with a single koritsuhai.`,
    examples: [{ tiles: '234678m 37s 22567p', caption: `Any souzu or [[2p]] makes tenpai; only [[2468s]] give a ryanmen.` }],
    when: `{{shanten}} is 1 with three complete groups, one pair and two unconnected tiles.`,
    mistake: `Cutting a 3-7 {{koritsuhai}} to keep a 2 or a terminal; drifting into {{furiten}} because the acceptance is so wide; choosing this shape when it kills the hand's only yaku.`,
    related: ['iishanten', 'koritsuhai', 'yonrenkei', 'nakabukure', 'atamanashi'],
  },
  {
    id: 'ryankan',
    jp: '両嵌',
    romaji: 'ryankan',
    en: 'double-gap shape',
    category: 'shape',
    short: `Three tiles forming two overlapping {{kanchan}}, such as [[246p]].`,
    body: `[[246p]] accepts [[3p]] and [[5p]], 8 tiles, as many as a {{ryanmen}}. As a block it is not a bad shape; do not break one unless a ryanmen replaces it.

Its catch is the ending. At tenpai you must discard one end and wait on a kanchan. The good news is that the wait is then {{suji}} of your own discard: from [[135p]], cut [[5p]] and wait on [[2p]] ({{suji-hikkake}}). When you can choose, keep the kanchan that waits on the outside tile.

This shape is the main reason suji of the riichi tile cannot be trusted on defence: it deals in 5.3% for a 2 or 8 and 7.7% for a 3 or 7, against 3.0% and 4.5% for ordinary suji.`,
    examples: [{ tiles: '135p', caption: `Cut [[5p]] at tenpai and the wait is [[2p]], suji of your own discard.` }],
    when: `Three tiles of one suit spaced two apart: [[135p]] through [[579p]].`,
    mistake: `Counting it as a weak block; at tenpai keeping the wait on the middle tile; on defence, trusting suji of the riichi tile.`,
    related: ['kanchan', 'suji-hikkake', 'taatsu', 'gukei'],
  },
  {
    id: 'nakabukure',
    jp: '中膨れ',
    romaji: 'nakabukure',
    en: 'run with a doubled middle',
    category: 'shape',
    short: `A sequence with its middle tile doubled, such as [[4556p]].`,
    body: `[[4556p]] is a finished [[456p]] plus a [[5p]] that touches both [[45p]] and [[56p]]. Drawing [[3p]], [[4p]], [[6p]] or [[7p]] gives a sequence and a {{ryanmen}}; drawing [[5p]] gives a sequence and a pair. It almost guarantees a good shape when it grows, and [[445566p]] is {{yaku:iipeikou}}.

Use it as the source of a missing fifth {{block}}, or as the {{koritsuhai}} in a {{kutsuki}} hand.

If every other block is already a ryanmen the extra tile has no job; cut the middle tile, not an outer one. The shape loses most of its value at the edge ([[1223p]]).`,
    examples: [{ tiles: '4556p', caption: `[[3467p]] make a sequence plus a ryanmen; [[5p]] makes a sequence plus a pair.` }],
    when: `Tiles n, n+1, n+1, n+2 in one suit.`,
    mistake: `Thinning it by cutting the outer tile; holding it for iipeikou at the cost of {{ukeire}}.`,
    related: ['yonrenkei', 'kutsuki', 'block', 'koritsuhai'],
  },
  {
    id: 'taatsu-otoshi',
    jp: '塔子落とし',
    romaji: 'taatsu otoshi',
    en: 'dropping a two-tile shape',
    category: 'shape',
    short: `Discarding both tiles of a {{taatsu}} over two turns.`,
    body: `In your own hand it is how a surplus {{block}} leaves ({{mentsu-over}}) or how the hand changes direction. Discard the more dangerous tile first unless the other has no use at all: from a dead [[24m]], the [[4m]] goes before the [[2m]].

As a read it says the player has five better blocks. A dropped {{ryanmen}} means a strong hand close to tenpai (or {{yaku:toitoi}} if the hand is open); a dropped {{kanchan}} was probably replaced by something better.

Keep the read modest. Right after a taatsu drop an open hand is tenpai at most about half the time, and in quiet games the measured effect on tenpai rates is small. Treat it as a hint about shape, not as an alarm.`,
    when: `Your hand: six blocks. An opponent: two {{tedashi}} in a row from the same suit, one or two numbers apart.`,
    mistake: `Dropping the safer tile first and carrying the dangerous one into the middle game; reading every pair of neighbouring discards as a ryanmen drop.`,
    related: ['mentsu-over', 'toitsu-otoshi', 'tedashi', 'tenpai-yomi'],
  },
  {
    id: 'toitsu-otoshi',
    jp: '対子落とし',
    romaji: 'toitsu otoshi',
    en: 'dropping a pair',
    category: 'shape',
    short: `Discarding both tiles of a pair.`,
    body: `In your own hand: there are too many pairs, the hand is turning toward {{yaku:pinfu}} or {{yaku:tanyao}}, or you are folding and one decision buys two safe discards.

As a read on a riichi: when the last two tiles of a suit in the {{kawa}} are a pair, say [[4m]] then [[4m]], the {{ryanmen}} that would have kept it ([[34m]], [[45m]]) are unlikely, so [[2m]] and [[5m]], [[3m]] and [[6m]] are less dangerous than usual.

Against an open hand, a pair dropped back-to-back usually means not tenpai yet, and the next {{tedashi}} is the one to watch. A pair drop is not a fold signal on its own.`,
    when: `The same tile appears twice in one player's discards; note whether the two were consecutive and whether both came from the hand.`,
    mistake: `Assuming a pair drop always means the player has given up.`,
    related: ['taatsu-otoshi', 'toitsu', 'tedashi', 'betaori'],
  },
  {
    id: 'chunchanpai',
    jp: '中張牌',
    romaji: 'chunchanpai',
    en: 'number tiles 2 to 8',
    category: 'shape',
    short: `The simples: every number tile from 2 to 8, such as [[2345678m]].`,
    body: `These are the tiles that build. A lone [[5m]] becomes a pair or {{taatsu}} with 19 tiles and a lone [[2m]] with 15, against 11 for a [[1m]]. {{yaku:tanyao}} is a hand made only of them.

They are also the tiles that deal in. Against a riichi a {{muji}} 4, 5 or 6 is hit 14.4% of the time and a musuji 1 or 9 6.6%.

So they are efficient to keep and expensive to discard late. That tension is what {{sakigiri}} and the choice of a {{yojouhai}} are about. Within the group, 2 and 8 are clearly weaker builders than 3-7, and 4 and 6 gain from the {{akadora}}.`,
    when: `Any number tile that is not a 1 or 9.`,
    mistake: `Holding a useless middle tile into the middle game because it might connect; valuing a 2 or 8 like a 5.`,
    related: ['yaochuuhai', 'koritsuhai', 'kuitan', 'muji'],
  },
  {
    id: 'yaochuuhai',
    jp: '幺九牌',
    romaji: 'yaochuuhai',
    en: 'terminals and honors',
    category: 'shape',
    short: `The 1s, 9s, winds and dragons: [[19m19p19s1234567z]], thirteen kinds.`,
    body: `They are poor builders. A 1 fits only [[123m]], and an honor needs its own pair. That is why they leave an ordinary hand first ({{koritsuhai}}).

They have three uses. They are the safer discards: a {{muji}} 1 or 9 deals into a riichi 6.6% of the time against 14.4% for a 4-6, and honors are lower still while copies are visible. They are the easiest tiles to {{pon}}. And a concealed triplet of them is worth 8 {{fu}}.

Their yaku are {{yakuhai}}, {{yaku:chanta}}, {{yaku:junchan}}, {{yaku:honroutou}} and {{yaku:kokushi}}; {{yaku:tanyao}} forbids them.`,
    when: `The tile is a 1, a 9 or an honor.`,
    mistake: `Throwing them all away on autopilot from a hand too slow to win, when they were your {{anzenpai}}; keeping a lone 1 or 9 over a middle {{koritsuhai}} in a hand that can win.`,
    related: ['chunchanpai', 'yakuhai', 'otakaze', 'anzenpai', 'koritsuhai'],
  },
  {
    id: 'yojouhai',
    jp: '余剰牌',
    romaji: 'yojouhai',
    en: 'the spare tile',
    category: 'shape',
    short: `The one tile in an {{iishanten}} hand that belongs to no {{block}}.`,
    body: `In [[234m2378s22567p1z]] the hand waits on [[1469s]] and the [[1z]] does nothing. That slot is a choice, and it is one of the most frequent decisions in the game.

The candidates: an {{anzenpai}} for defence; the tile that completes a {{kanzen-iishanten}} (4 more tiles); a tile next to the {{dora}}; a {{koritsuhai}} that could improve a shape.

In an even position around turn 8 the 4 tiles are worth more than the anzenpai. With a cheap hand, a lead, or a threatening table, take the anzenpai. Whatever you keep, check that it does its job: a live dragon you would not dare discard into a fight is not an anzenpai.`,
    examples: [{ tiles: '234m 2378s 22567p 1z', caption: `[[1z]] is the spare tile; what you hold there is up to you.` }],
    when: `{{shanten}} is 1 and exactly one tile adds no acceptance.`,
    mistake: `Keeping a dangerous, useless middle tile in the spare slot into the middle game.`,
    related: ['iishanten', 'kanzen-iishanten', 'anzenpai', 'sakigiri'],
  },
  {
    id: 'atamanashi',
    jp: '頭なし一向聴',
    romaji: 'atama nashi iishanten',
    en: 'pairless one-away',
    category: 'shape',
    short: `An {{iishanten}} with three groups, two {{taatsu}} and no pair.`,
    body: `[[123m2378s456789p]] accepts 28 tiles. [[1469s]] finish a sequence and leave a {{tanki}}; pairing any of [[2378s]] makes the {{jantou}} and leaves a {{ryanmen}}. So it is wide, but only 12 of the 28 give a good wait.

A concealed triplet changes that. In [[123m2378s222789p]] the [[222p]] can become the pair, so all 28 tiles lead to a ryanmen. That version is stronger than a {{kanzen-iishanten}}.

It is weak when open. Only the 16 sequence tiles can be called, and calling one leaves a bare tanki.`,
    examples: [
      { tiles: '123m 2378s 456789p', caption: `28 tiles, 12 of them leaving a ryanmen.` },
      { tiles: '123m 2378s 222789p', caption: `With a closed triplet all 28 leave a ryanmen.` },
    ],
    when: `{{shanten}} is 1 with three groups and no pair.`,
    mistake: `Calling into a bare tanki; breaking a finished group to fix the pair when a closed triplet already covers it.`,
    related: ['iishanten', 'jantou', 'tanki', 'nobetan', 'kanzen-iishanten'],
  },
  {
    id: 'nidouke',
    jp: '二度受け',
    romaji: 'nidouke',
    en: 'two blocks, same tile',
    category: 'shape',
    short: `Two {{block}} that need the same tile, so together they accept less than they appear to.`,
    body: `[[45s]] and [[78s]] both want [[6s]]: together they accept [[369s]], 12 tiles, not 16. [[2233m]] is two {{ryanmen}} that both need [[14m]].

This matters most when a sixth block has to go ({{mentsu-over}}). The overlapped block is the cheapest to release: with [[23m]] and [[56m]], dropping either one loses only 4 tiles.

The exception is yaku. If the overlapped block is the hand's only route to a yaku, such as the [[67s]] of a 678 {{yaku:sanshoku-doujun}}, keep it and release the more efficient block instead.`,
    examples: [{ tiles: '45s 78s', caption: `Both need [[6s]]: 12 tiles in total, not 16.` }],
    when: `Two blocks share a tile kind they are waiting for.`,
    mistake: `Counting 16 tiles for [[4578s]]; removing the overlap at the cost of a {{yakunashi}} tenpai.`,
    related: ['ukeire', 'mentsu-over', 'block', 'five-block'],
  },
  {
    id: 'yonrenkei',
    jp: '四連形',
    romaji: 'yonrenkei',
    en: 'four tiles in a row',
    category: 'shape',
    short: `Four consecutive tiles such as [[4567p]]: a sequence plus a tile that connects in every direction.`,
    body: `[[4567p]] turns into a sequence and a {{ryanmen}} or better on [[3p]], [[5p]], [[6p]] or [[8p]], into a sequence and a pair on [[4p]] or [[7p]], and into a sequence and a {{kanchan}} on [[2p]] or [[9p]]. Drawing [[3p]] or [[8p]] makes the five-tile shape behind a {{sanmenchan}}.

Do not cut an end tile as redundant. Treat the shape as a block and a half and cut the weakest other {{block}} instead; it is especially worth keeping when another block is bad.

If it is still four in a row at tenpai with no other pair, it is a {{nobetan}}. Next to the edge it loses most of its value: [[1234p]] is barely better than a lone tile.`,
    examples: [{ tiles: '4567p', caption: `Eight different pinzu tiles improve it.` }],
    when: `Four consecutive tiles of one suit that the hand does not need as two separate blocks.`,
    mistake: `Discarding an end tile as spare; over-valuing [[1234p]] or [[6789p]].`,
    related: ['nobetan', 'nakabukure', 'sanmenchan', 'kutsuki'],
  },

  // wait: waits
  {
    id: 'machi',
    jp: '待ち',
    romaji: 'machi',
    en: 'the wait',
    category: 'wait',
    short: `The set of tiles that complete a {{tenpai}} hand.`,
    body: `Five basic waits: {{ryanmen}} (two kinds, 8 tiles), {{kanchan}} and {{penchan}} (one kind, 4), {{shanpon}} (two kinds, 4) and {{tanki}} (one kind, 3). Longer shapes combine them, as in a {{nobetan}} or {{sanmenchan}}. [[2223m456p789s555z]] waits on [[14m]] and on [[3m]] at once.

A wait is as good as its live tiles and the willingness of others to discard them. Count the copies not yet visible, then ask who would throw them: outside tiles, honors and tiles that look safe by {{suji}} come out; a live middle tile does not.

Among first riichi in the middle of a hand, 59% are ryanmen or wider, 28% wait on a single kind of tile, 4% are a shanpon with an honor, and 9% are something else.`,
    examples: [{ tiles: '2223m 456p 789s 555z', caption: `[[14m]] as [[22m]] + [[23m]], and [[3m]] as [[222m]] + [[3m]].` }],
    when: `{{shanten}} is 0: list every tile that completes the hand and how many copies of each are still unseen.`,
    mistake: `Counting kinds instead of live tiles; missing one tile of a combined wait and ending up {{furiten}}.`,
    related: ['ryanmen', 'kanchan', 'penchan', 'shanpon', 'tanki', 'ryoukei', 'karaten'],
  },
  {
    id: 'shanpon',
    jp: '双碰',
    romaji: 'shanpon',
    en: 'wait on two pairs',
    category: 'wait',
    short: `A wait on either of two pairs to become a triplet, such as [[22m77p]].`,
    body: `[[22m77p]] waits on [[2m]] and [[7p]]: two kinds, four tiles. Because it is not a sequence wait, {{suji}} and {{kabe}} give no protection against it.

What it is made of decides its quality. With an honor pair it is a {{ryoukei}}: riichi on an honor shanpon wins 52-59% of the time, as often as a {{ryanmen}}, mostly by ron, because honors look safe and get discarded. A shanpon of two middle pairs is a {{gukei}}.

When a hand can choose between this and a ryanmen, take the shanpon if one pair is {{yakuhai}} and the hand needs the yaku; take the ryanmen if the pair is an {{otakaze}} and {{yaku:pinfu}} is available.`,
    examples: [{ tiles: '123m 456p 22m 77p 678s', caption: `Waits on [[2m]] and [[7p]], four tiles.` }],
    when: `Tenpai with three groups and two pairs.`,
    mistake: `Calling a number-tile shanpon a decent wait; forgetting that a ron on it makes that triplet an open one for {{yaku:sanankou}}.`,
    related: ['toitsu', 'tanki', 'machi', 'gukei', 'ryoukei'],
  },
  {
    id: 'tanki',
    jp: '単騎',
    romaji: 'tanki',
    en: 'single-tile pair wait',
    category: 'wait',
    short: `A wait on one tile to complete the {{jantou}}.`,
    body: `Three tiles at most, and 2 {{fu}}. Its strength is choice: any tile can be the wait, so pick one that people throw. In [[123m456p789s222z4z]] the wait is [[4z]]; a riichi on an honor tanki wins about 52% of the time, and an {{otakaze}} that has been discarded once is a very good wait. A live middle tile is the worst choice.

A closed tanki changes easily, so staying in {{dama}} while you look for a better tile is reasonable, as long as you take any ron you are offered.

Four calls and one tile in hand is 裸単騎 hadaka tanki: everyone knows it is a pair wait, and only tiles with all four copies visible are safe against it. {{yaku:chiitoitsu}} always ends on a tanki.`,
    examples: [{ tiles: '123m 456p 789s 222z 4z', caption: `Tanki on [[4z]].` }],
    when: `Tenpai with four groups and one loose tile.`,
    mistake: `Riichi on a live middle-tile tanki; passing a ron while fishing for a better tile; going {{furiten}} by returning to a tile you discarded earlier.`,
    related: ['nobetan', 'jigoku-machi', 'jantou', 'tegawari', 'shanpon'],
  },
  {
    id: 'nobetan',
    jp: '延べ単',
    romaji: 'nobetan',
    en: 'stretched pair wait',
    category: 'wait',
    short: `Four consecutive tiles waiting at both ends for the pair: [[3456m]] waits on [[3m]] and [[6m]].`,
    body: `Two kinds, six tiles, so about as wide as a {{ryanmen}}. It is the natural ending of a pairless hand built on a {{yonrenkei}}: [[678m345p5678s111z]] waits on [[5s]] and [[8s]].

It is not a ryanmen in two ways: it is a pair wait, so it gives no {{yaku:pinfu}}, and each end has three copies rather than four. Like a ryanmen it sits on one {{suji}} line, so suji protects the defenders against it just as well.

Seven in a row is the three-sided version: [[2345678m]] waits on [[258m]].`,
    examples: [{ tiles: '678m 345p 5678s 111z', caption: `Waits on [[5s]] and [[8s]].` }],
    when: `Tenpai with a four-tile run and no other pair.`,
    mistake: `Breaking a yonrenkei at {{iishanten}} and ending on a plain {{tanki}} instead.`,
    related: ['yonrenkei', 'tanki', 'atamanashi', 'machi'],
  },
  {
    id: 'sanmenchan',
    jp: '三面張',
    romaji: 'sanmenchan',
    en: 'three-sided wait',
    category: 'wait',
    short: `Five consecutive tiles waiting on three: [[23456m]] waits on [[147m]].`,
    body: `Up to 11 tiles, always a full {{suji}} line (1-4-7, 2-5-8 or 3-6-9). A riichi on it wins 63-65% of the time.

It is strong enough to survive {{furiten}}: a furiten sanmenchan does about as well as an ordinary {{ryanmen}} with the same number of live tiles, so riichi on it is acceptable even though only tsumo can win.

Other shapes give three-sided waits too. A concealed triplet beside a neighbour, [[3334m]], waits on [[25m]] and [[4m]].`,
    examples: [
      { tiles: '23456m 456p 678s 99s', caption: `Waits on [[147m]].` },
      { tiles: '3334m 456p 678s 123s', caption: `Waits on [[25m]] and [[4m]].` },
    ],
    when: `Five consecutive tiles in a tenpai hand whose other tiles are complete.`,
    mistake: `Missing the third tile and passing a win, which is also furiten; refusing a furiten three-sided riichi outright.`,
    related: ['ryanmen', 'yonrenkei', 'furiten', 'machi'],
  },
  {
    id: 'furiten',
    jp: '振聴',
    romaji: 'furiten',
    en: 'cannot win by ron',
    category: 'wait',
    short: `The state of being unable to {{ron}} because a tile of your own wait is in your discards, or because you let one go by.`,
    body: `Three kinds. Discard furiten: any tile of your wait is in your own {{kawa}}, and it lasts until the wait changes. Temporary furiten: you passed a winning tile without riichi, and it lasts until your next discard. Riichi furiten: you passed one after {{riichi}}, and it is permanent.

It covers the whole wait, not just the tile involved. With [[23456m]] waiting on [[147m]] and a [[7m]] in your own discards, you cannot ron [[1m]] or [[4m]] either. It applies even when the tile you passed would have given no yaku. {{tsumo}} always remains.

This one rule is what defence is built on: it makes {{genbutsu}} completely safe and gives {{suji}} its meaning. For value, a furiten {{ryanmen}} riichi is worth about what an ordinary single-tile wait is; a furiten {{sanmenchan}} about what an ordinary ryanmen is.`,
    when: `You are tenpai and a tile of your wait is among your discards, or one was discarded this turn (or since your riichi) and you did not win.`,
    mistake: `Forgetting an early discard after the wait changes; avoiding every shape that could be furiten later even when the shape will probably be finished before tenpai.`,
    related: ['genbutsu', 'suji', 'ron', 'atozuke', 'takame-yasume'],
  },
  {
    id: 'suji-hikkake',
    jp: '筋引っ掛け',
    romaji: 'suji hikkake',
    en: 'suji trap',
    category: 'wait',
    short: `A wait on a tile that looks safe by {{suji}} because the waiting player discarded its partner.`,
    body: `The classic source is the {{ryankan}}: from [[135p]] discard [[5p]] and wait on [[2p]]; from [[468p]] discard [[4p]] and wait on [[7p]]. Any {{kanchan}}, {{penchan}}, {{shanpon}} or {{tanki}} can be one. About 8% of riichi hands contain a trap, and when the trap tile is suji of the riichi discard itself it is called モロ引っ掛け moro hikkake.

For the attacker it is worth a lot. Per turn, a non-tenpai opponent feeds a kanchan on a 2 or 8 about 1% of the time normally and about 3% when it is a trap. So when a ryankan gives you the choice at tenpai, take the trap side, even though everyone knows the trick.

For the defender it is the reason suji of the riichi tile is discounted: 5.3% for a 2 or 8 and 7.7% for a 3 or 7, against 3.0% and 4.5% for ordinary suji. Suji 1 and 9 stay at 1.5%, since no kanchan or penchan waits on them.`,
    examples: [{ tiles: '135p', caption: `Riichi discarding [[5p]]: the wait is [[2p]].` }],
    when: `Attacking: the partner of your waiting tile is in your own discards. Defending: your tile is suji only through the riichi declaration tile.`,
    mistake: `Attacking: skipping the trap wait. Defending: treating suji of the riichi tile on a 2, 3, 7 or 8 as ordinary suji.`,
    related: ['suji', 'ryankan', 'kanchan', 'nakasuji', 'gukei'],
  },
  {
    id: 'karaten',
    jp: '空聴',
    romaji: 'karaten',
    en: 'tenpai on dead tiles',
    category: 'wait',
    short: `A {{tenpai}} whose winning tiles are all already visible.`,
    body: `[[12m]] waiting on [[3m]] when all four [[3m]] are in discards and melds: the shape is tenpai and the hand cannot win. Under most rules it still counts as tenpai at {{ryuukyoku}}.

The lesson is general. Waits are counted in live tiles, not in kinds, and a wait with one tile left is nearly the same problem. With the tiles gone the wait is dead; what remains is to change it, or to hold it only for the {{noten}} payment.`,
    when: `You are tenpai and the number of unseen winning tiles is zero.`,
    mistake: `Riichi into a dead wait; keeping [[12m]] after the fourth [[3m]] has appeared.`,
    related: ['tenpai', 'machi', 'kabe', 'keiten'],
  },
  {
    id: 'takame-yasume',
    jp: '高目・安目',
    romaji: 'takame / yasume',
    en: 'the dear and cheap winning tile',
    category: 'wait',
    short: `The more valuable and the less valuable tile of the same wait.`,
    body: `[[56m456p456s222z33z]] waits on [[4m]] and [[7m]]. The [[4m]] completes {{yaku:sanshoku-doujun}} (takame); the [[7m]] does not (yasume).

{{riichi}} means taking whichever comes first, since passing a winning tile after riichi is permanent {{furiten}}. {{dama}} lets you pass the yasume at the cost of temporary furiten.

Riichi is worth about a han and a half on its own, so holding out for the takame is right only when the gap is three han or more, or in {{oorasu}} when only the takame changes your placement. With a one- or two-han gap, riichi and accept either.`,
    examples: [{ tiles: '56m 456p 456s 222z 33z', caption: `[[4m]] makes 456 in three suits; [[7m]] is the cheap side.` }],
    when: `Tenpai where the winning tiles give different {{han}}.`,
    mistake: `Staying dama to wait for the takame over a one- or two-han gap; refusing a yasume that still wins the hand.`,
    related: ['atozuke', 'dama', 'furiten', 'riichi'],
  },
  {
    id: 'jigoku-machi',
    jp: '地獄待ち',
    romaji: 'jigoku machi',
    en: 'wait on the last copy',
    category: 'wait',
    short: `A {{tanki}} on a tile with two copies already visible, so that one remains.`,
    body: `Usually an honor: you hold one [[4z]], two are in the {{kawa}}, and you wait on the last. It is terrible for tsumo and decent for ron, because the third copy of an honor looks safe. That tile deals in only 0.1-0.3% of the time, and when it does it is nearly always into this.

It is an emergency wait, for when winning at all is what counts (last place in {{oorasu}}, for example), not a way to add value.`,
    when: `Tanki wait and two copies of the tile are visible.`,
    mistake: `Believing it wins often because "anyone who draws it will throw it": first somebody has to draw the one tile left.`,
    related: ['tanki', 'anzenpai', 'shonpai'],
  },

  // value: yaku planning and hand value
  {
    id: 'yaku',
    jp: '役',
    romaji: 'yaku',
    en: 'a scoring pattern',
    category: 'value',
    short: `A pattern that gives {{han}}; a hand needs at least one to win.`,
    body: `A closed hand always has {{riichi}} available. An open hand must bring its own, and in practice that means two: over 90% of open wins contain {{yaku:tanyao}} or {{yakuhai}}. After them come {{yaku:honitsu}}, {{yaku:toitoi}}, {{yaku:sanshoku-doujun}}, {{yaku:chanta}} and {{yaku:ittsuu}}.

Among all wins, riichi appears in 41.5%, yakuhai in about 39%, {{yaku:menzen-tsumo}} in 25%, tanyao in 22% and {{yaku:pinfu}} in 20%. {{ippatsu}} is in 8%, and no other yaku reaches 5%.

The planning question is the same before every call and at every {{iishanten}} choice: does each tenpai I can reach from here have a yaku? [[45m678p99s]] with [[123s]] and [[222m]] called is tenpai and cannot win. If the hand has one route to a yaku, protect it; if it has several, take the easiest.`,
    when: `Before every call, and whenever two discards lead to different tenpai.`,
    mistake: `Opening the hand with no yaku plan; taking a little extra {{ukeire}} into a {{yakunashi}} tenpai.`,
    related: ['han', 'yakunashi', 'atozuke', 'yakuhai', 'riichi', 'kuitan'],
  },
  {
    id: 'han',
    jp: '飜',
    romaji: 'han',
    en: 'doubling unit of score',
    category: 'value',
    short: `The unit of value given by {{yaku}} and {{dora}}; each one roughly doubles the score up to {{mangan}}.`,
    body: `For a {{ko}} ron at 30 {{fu}}: 1 han is 1,000 points, 2 han 2,000, 3 han 3,900, 4 han 7,700. A hand like [[234m567m34p22s678s]] with riichi, {{yaku:tanyao}} and {{yaku:pinfu}} is 3 han; one dora makes it 7,700.

Past mangan a han buys much less: 6 han and 7 han pay the same. That is why dora and {{riichi}} matter so much in cheap hands and why the extra han stops mattering in big ones.

Two consequences. Do not trade speed for a sixth or seventh han. And once a hand has four han secured even after opening, call for speed.`,
    when: `Add the han of every yaku and every dora in the hand.`,
    mistake: `Giving up speed for han that no longer change the score; under-rating the steps from 2 to 3 and from 3 to 4 han.`,
    related: ['fu', 'mangan', 'dora', 'yaku', 'kuisagari'],
  },
  {
    id: 'fu',
    jp: '符',
    romaji: 'fu',
    en: 'minipoints of a hand',
    category: 'value',
    short: `Minipoints from the hand's groups, wait and way of winning, rounded up to the next ten.`,
    body: `The common totals: {{yaku:pinfu}} tsumo 20, pinfu ron 30, {{yaku:chiitoitsu}} always 25, an ordinary hand 30, and 40 for a closed ron with a concealed triplet or two.

The big items are concealed triplets and kan of {{yaochuuhai}}: a concealed [[111z]] is 8 fu, a concealed kan of it 32. A 3 han 40 fu ron is 5,200; with a concealed honor kan the same hand reaches 70 fu and is a {{mangan}}.

Fu only matter below 5 {{han}}. The number to remember is that 4 han 30 fu is 7,700, not 8,000.`,
    when: `The hand is worth 4 han or less, and especially when a gap in {{oorasu}} is a few hundred points.`,
    mistake: `Assuming 4 han is always mangan; ignoring fu when counting exactly what an overtake needs.`,
    related: ['han', 'mangan', 'kan', 'koutsu', 'gyakuten'],
  },
  {
    id: 'mangan',
    jp: '満貫',
    romaji: 'mangan',
    en: 'the 8,000-point limit',
    category: 'value',
    short: `The first limit hand: 8,000 points for a {{ko}}, 12,000 for the {{oya}}.`,
    body: `A hand is mangan at 5 {{han}}, at 4 han with 40 {{fu}} or more, or at 3 han with 70 fu or more. Above it: 跳満 haneman (6-7 han, 12,000), 倍満 baiman (8-10 han, 16,000), 三倍満 sanbaiman (11-12 han, 24,000) and 役満 yakuman (32,000); the {{oya}} gets half as much again.

Many decisions turn here. A hand that is already haneman without riichi stays in {{dama}}. In {{oshihiki}}, "expensive" means a guaranteed 7,700 or more. A mangan tsumo (2,000 / 4,000) closes a gap of 10,000 on another {{ko}} and 12,000 on the oya, which makes it the natural target when you are behind.

Remember the edge: 4 han at 30 fu stops at 7,700. It takes 40 fu to make it mangan, and a closed ron with a concealed [[999m]] in the hand is enough.`,
    when: `Count han and fu against the thresholds above.`,
    mistake: `Riichi on a hand that is already haneman; pushing every tile from 2-shanten "because it is mangan".`,
    related: ['han', 'fu', 'dama', 'gyakuten', 'oshihiki'],
  },
  {
    id: 'dora',
    jp: 'ドラ',
    romaji: 'dora',
    en: 'bonus tile',
    category: 'value',
    short: `A bonus tile worth one {{han}} per copy, named by the indicator: the dora is the next tile in order.`,
    body: `If the indicator is [[3m]] the dora is [[4m]]; a 9 points to the 1, the winds run 東 南 西 北 東, the dragons 白 發 中 白. Dora are not a {{yaku}}, but below {{mangan}} each one doubles the hand: a dora pair turns 2,000 into 7,700.

So a lone dora is worth keeping over a lone middle tile, and its neighbours gain value. Not when the hand is already mangan, when only speed matters, or when the dora would break the hand's yaku.

On defence the dora is worse in two ways: the {{houjuu}} costs a han more, and players hold on to shapes that use it ({{dora-soba}}). The dora you can see tell you about the others' hands: each one visible to you lowers a riichi's average value by about 400 points (600 for an {{oya}} riichi).`,
    when: `Check the indicator at the start of every hand and after every {{kan}}; remember that the indicator itself uses up one copy of its tile.`,
    mistake: `Cutting a lone dora on turn 1 "to get it out safely" from a hand that needs it; pushing a live dora late; forgetting the copy on the indicator when counting {{ukeire}}.`,
    related: ['akadora', 'uradora', 'han', 'dora-soba', 'mangan'],
  },
  {
    id: 'akadora',
    jp: '赤ドラ',
    romaji: 'akadora',
    en: 'red five',
    category: 'value',
    short: `The red fives [[0m0p0s]], one per suit, each worth one {{han}} whatever the indicator says.`,
    body: `They change tile values. A 4 or a 6 gains, because it takes an akadora into a {{ryanmen}}; {{yaku:tanyao}} hands gain, because the akadora always fits. An open tanyao is not cheap while the akadora are unaccounted for.

When you thin a shape such as [[445p]], check whether [[0p]] is still live before deciding which side to keep.

For reading: fives are the tiles most often swapped ({{karagiri}} of a plain five for the red one), so a late {{tedashi}} of a 5 from a hand that looks tenpai may mean nothing at all.`,
    when: `The rule set has akadora (three is standard); count the ones visible when you estimate anyone's hand.`,
    mistake: `Forgetting the akadora when estimating an open hand's value; cutting the 4 from [[445p]] while [[0p]] is still unseen.`,
    related: ['dora', 'kuitan', 'karagiri', 'han'],
  },
  {
    id: 'uradora',
    jp: '裏ドラ',
    romaji: 'uradora',
    en: 'hidden riichi dora',
    category: 'value',
    short: `The tile under each dora indicator, turned over only for a winning {{riichi}} hand.`,
    body: `Roughly one riichi win in three hits at least one. Together with {{ippatsu}} and the higher share of tsumo wins, this is why a riichi is worth about a han and a half on average, not one.

You cannot plan around it. When you need an exact number of points, use a guaranteed route first and count on uradora only when there is none.

Two details. Each {{kan}} adds another uradora for riichi hands, which is one reason a kan helps whoever is in riichi. And a pair or triplet in hand hits less often but harder than separate tiles: [[55m]] is one indicator from two han.`,
    when: `You are in riichi and you win.`,
    mistake: `Counting on uradora for an overtake when a certain route exists.`,
    related: ['riichi', 'dora', 'ippatsu', 'kan'],
  },
  {
    id: 'yakuhai',
    jp: '役牌',
    romaji: 'yakuhai',
    en: 'value honors',
    category: 'value',
    short: `A triplet of dragons, of the {{bakaze}} or of your {{jikaze}}: one {{han}} each.`,
    body: `[[555z]], [[666z]] and [[777z]] are a yaku for anyone. The value of yakuhai is that one {{pon}} settles the yaku and the rest of the hand can be finished open. Strong players pon the first copy 83% of the time.

A yakuhai pair is worth calling even in a cheap hand, because kept closed it blocks both {{yaku:pinfu}} and {{yaku:tanyao}} and tends to end as riichi-only. The exception is a hand that is both cheap and far from tenpai with bad shapes, where the pair is worth more as two {{anzenpai}}.

A single one ranks above a lone 1 or 9 and below a lone 2 or 8 in the discard order. Late in the hand a live one ({{shonpai}}) becomes dangerous, above all against an open hand with no visible yaku ({{atozuke}}) or a {{honitsu-plan}}.`,
    when: `You hold a pair or more of a dragon, the {{bakaze}} or your {{jikaze}}; or you are about to discard one that nobody has discarded yet.`,
    mistake: `Passing the first pon in a hand that has nothing better to do closed; throwing a live dragon late into two open hands.`,
    related: ['bakaze', 'jikaze', 'otakaze', 'pon', 'atozuke', 'shonpai'],
  },
  {
    id: 'yakunashi',
    jp: '役無し',
    romaji: 'yaku nashi',
    en: 'no yaku',
    category: 'value',
    short: `A hand or a {{tenpai}} with no {{yaku}}, which therefore cannot win as it stands.`,
    body: `[[123m99m456p23479s]] is tenpai on [[8s]] with nothing: no {{yaku:tanyao}}, no {{yaku:pinfu}} on a {{kanchan}}. Closed, it can still win by {{riichi}} or by drawing the tile itself ({{yaku:menzen-tsumo}}). In {{dama}} it cannot ron anything.

Hence the rule for closed hands: riichi when you make a yakuless hand tenpai, and if you are not going to riichi, do not sit in tenpai ({{shanten-modoshi}}).

An open yakuless hand cannot win at all, apart from luck such as {{yaku:rinshan}}. Its only use is the {{noten}} payment ({{keiten}}).`,
    examples: [{ tiles: '123m 99m 456p 234s 79s', caption: `Tenpai on [[8s]], no yaku without riichi.` }],
    when: `Check every tenpai you can reach: at least one winning tile must come with a yaku.`,
    mistake: `Calling into a hand that has no yaku left; sitting in yakuless dama and watching the winning tile go by.`,
    related: ['yaku', 'atozuke', 'keiten', 'riichi', 'shanten-modoshi'],
  },
  {
    id: 'atozuke',
    jp: '後付け',
    romaji: 'atozuke',
    en: 'yaku decided by the last tile',
    category: 'value',
    short: `A tenpai, or a call, whose {{yaku}} depends on which tile arrives later.`,
    body: `[[111m456s99p55z]] with [[789s]] called waits on [[9p]] and [[5z]], but only [[5z]] wins. The [[9p]] gives no yaku, and if someone discards it you cannot ron and are {{furiten}} for that turn. A {{yaku:tanyao}} hand waiting with [[78m]] has the same problem: only [[6m]] wins.

It is allowed under the usual rules, and if the hand is worth winning it is worth the risk, especially from the middle game and with two or more dora. It works best when the hand has a second pair besides the {{yakuhai}} pair, since a call can never make the {{jantou}}.

For reading: an opponent who calls a group of terminals or {{otakaze}} with no yaku in sight is probably holding a yakuhai pair. Live yakuhai are then the dangerous tiles ({{shibori}}).`,
    examples: [{ tiles: '111m 456s 99p 55z', caption: `With [[789s]] called: [[5z]] wins, [[9p]] does not.` }],
    when: `After a call or at tenpai, some winning tiles give no yaku.`,
    mistake: `Atozuke with no second pair; forgetting that the yakuless side cannot be won on and makes you furiten.`,
    related: ['yakuhai', 'furiten', 'takame-yasume', 'yakunashi', 'shibori'],
  },
  {
    id: 'kuitan',
    jp: '喰い断',
    romaji: 'kuitan',
    en: 'open tanyao',
    category: 'value',
    short: `{{yaku:tanyao}} made with calls, allowed under the usual rule (喰い断あり kuitan ari).`,
    body: `It is the fastest common yaku: any hand of {{chunchanpai}} can call freely. On its own it is worth 1,000 to 2,000, but tanyao with three dora is 7,700, and the {{akadora}} all fit.

Open it when the yaku is certain and the hand is either fast or valuable. Check the final wait: [[78m]] in a tanyao hand wins only on [[6m]] ({{atozuke}}).

The cost is defence. An open tanyao is a short hand of middle tiles, the worst hand to fold with. Calling with a hand that is both cheap and slow is one of the two classic sins of the game; the other is pointless {{dama}}.`,
    when: `The hand is all 2-8, or will be, and a call is offered.`,
    mistake: `Opening a 1,000-point kuitan from far away and then holding nothing but 3-7 tiles when a riichi arrives; assuming every open hand of simples is cheap.`,
    related: ['naki', 'chunchanpai', 'akadora', 'atozuke', 'kuikae'],
  },
  {
    id: 'menzen',
    jp: '門前',
    romaji: 'menzen',
    en: 'closed hand',
    category: 'value',
    short: `A hand with no {{chii}}, {{pon}} or open {{kan}}; an {{ankan}} keeps it closed.`,
    body: `Staying closed keeps {{riichi}} and everything that comes with it, {{yaku:menzen-tsumo}}, the closed-only yaku ({{yaku:pinfu}}, {{yaku:iipeikou}}, {{yaku:chiitoitsu}}), the full value of yaku that lose a han when open ({{kuisagari}}), 10 extra {{fu}} on a ron, and thirteen tiles to defend with.

The difference shows in the averages: a first riichi that wins collects about 6,800 points, an open hand's ron about 3,200.

What it costs is speed, and that is the whole question of {{naki}}. A hand like [[45677m23344p455s]] is a closed mangan in waiting; calling it down to 1,000 points is a mistake until very late in the hand.`,
    when: `You have made no open call.`,
    mistake: `Opening a hand that was a comfortable closed mangan; refusing every call with a slow hand whose only asset is a {{yakuhai}} pair.`,
    related: ['naki', 'riichi', 'kuisagari', 'fuuro'],
  },
  {
    id: 'honitsu-plan',
    jp: '染め手',
    romaji: 'somete',
    en: 'going for a flush',
    category: 'value',
    short: `Building the hand in one suit: {{yaku:honitsu}} with honors, {{yaku:chinitsu}} without.`,
    body: `Honitsu is 3 han closed and 2 open, so it stays worth something after calls and combines with {{yakuhai}}, {{yaku:toitoi}} and {{yaku:ittsuu}}. Open honitsu with a yakuhai and one dora is 7,700.

Go for it when two things hold. The suit and the honors already give five {{block}} or the seeds of them: [[1m55m79m8p24s11z3z77z]] has [[55m]], [[79m]], [[11z]], [[77z]] and two {{koritsuhai}}. And there is value besides the somete. A bare open honitsu is 2,000 points and not worth the detour; nor is a hand already worth 5,200 without it.

Technique: discard the two other suits in an order that hides which one you are keeping, call in the order that keeps the highest value possible, and do not pon away your only pair of honors if it has to be the {{jantou}}. Expect the table to stop feeding you once the suit is obvious ({{honitsu-yomi}}).`,
    examples: [{ tiles: '1m 55m 79m 8p 24s 11z 3z 77z', caption: `Four blocks and two {{koritsuhai}} in manzu and honors: go.` }],
    when: `About nine or ten tiles in one suit plus honors, with a yakuhai pair or dora among them.`,
    mistake: `Forcing a cheap somete with no other value; breaking a finished group of another suit for it when the points do not matter.`,
    related: ['honitsu-yomi', 'yakuhai', 'kuisagari', 'shibori', 'naki'],
  },
  {
    id: 'bakaze',
    jp: '場風',
    romaji: 'bakaze',
    en: 'round wind',
    category: 'value',
    short: `The wind of the round, [[1z]] in the East round and [[2z]] in the South round, which is {{yakuhai}} for all four players.`,
    body: `A triplet is one han for anyone, and a pair adds 2 {{fu}}. When it is also your {{jikaze}} it is a double wind (連風牌, "double East") worth two han.

Because everyone can use it, a lone bakaze goes out before the dragons and before your own jikaze. When it is another player's double wind, do not sit on a lone copy for long: let it go early, before they have paired it.

In the South round [[1z]] is no longer a yakuhai for the {{ko}}.`,
    when: `The tile is a wind equal to the current bakaze.`,
    mistake: `Holding a lone bakaze for many turns with no plan for it; forgetting that East stops being a value tile for {{ko}} in the South round.`,
    related: ['jikaze', 'yakuhai', 'otakaze', 'oya'],
  },
  {
    id: 'jikaze',
    jp: '自風',
    romaji: 'jikaze',
    en: 'seat wind',
    category: 'value',
    short: `Your own seat's wind, which is {{yakuhai}} for you alone.`,
    body: `Seats run East ({{oya}}), South, West, North in playing order and move on when the oya fails to repeat. As the West seat, [[333z]] is a yaku for you and for nobody else.

That is why it is the last lone honor to discard: the others cannot use it, so they throw it, and your pair of it is an easy {{pon}}.

On defence, ask whose jikaze a "safe" wind is. A live copy of the riichi player's own jikaze deals in about 4.0% of the time, against 2.6% for a wind that is {{otakaze}} to them.`,
    when: `The tile is a wind equal to your seat. For safety: equal to the seat of the player you fear.`,
    mistake: `Cutting your own wind before the otakaze; treating every wind as equally safe without checking whose it is.`,
    related: ['bakaze', 'yakuhai', 'otakaze', 'kamicha'],
  },
  {
    id: 'otakaze',
    jp: '客風',
    romaji: 'otakaze',
    en: 'valueless wind',
    category: 'value',
    short: `A wind that is neither the {{bakaze}} nor your {{jikaze}}: no yaku for you.`,
    body: `As a builder it is the weakest tile in the game, with 3 tiles that pair it and nothing else, so a lone one is normally the first discard. Each turn you hold it, the chance that someone has paired it rises by about 2 points, from about 9% on turn 1 to 19% on turn 6. Remember that your otakaze is somebody else's {{jikaze}}.

It has two uses. It is the best all-round {{anzenpai}}: live it deals into a riichi 2.6% of the time, with one copy already out 1.5%, with two out 0.12%. And a pair of it is easy {{pon}} material for {{yaku:toitoi}} or a {{honitsu-plan}}, and a head that keeps {{yaku:pinfu}}.

In a bad hand, or with a lead, keep [[4z]] and let a dangerous middle tile go instead.`,
    when: `The tile is a wind that gives you no han.`,
    mistake: `Not noticing whose {{jikaze}} a safe-looking wind is; cutting it first out of habit from a hand that will need {{anzenpai}} more than speed.`,
    related: ['jikaze', 'bakaze', 'yakuhai', 'anzenpai', 'koritsuhai'],
  },

  // riichi: riichi and dama
  {
    id: 'riichi',
    jp: '立直',
    romaji: 'riichi',
    en: 'declaring a closed tenpai',
    category: 'riichi',
    short: `Declaring a closed {{tenpai}}: one {{han}}, a 1,000-point stick, and a hand that can no longer change.`,
    body: `With {{ippatsu}}, {{uradora}} and more wins by tsumo it is worth about a han and a half. A hand that pays 1,300 in {{dama}} averages about 5,000 when it wins as a riichi. The costs are real too: you cannot fold or improve, you must take the first winning tile, and the table defends.

A first riichi wins 50.9% of the time; someone else wins 31.5%, and 17.6% end in a draw. On a {{ryanmen}} at turn 8 it wins about 57% and deals in about 11%.

The default is to riichi the first tenpai at once when the wait is {{ryoukei}} and the hand is worth up to 5,200 before riichi. [[234m567m34p678s99s]] with nothing but {{yaku:pinfu}} is a riichi; even a riichi-only ryanmen is worth about +600 points at turn 8. A {{gukei}} with a dora or a yaku is a riichi too.

The exceptions: a hand already haneman; a mangan-class hand with a bad wait or late in the hand; a bad wait with nothing else (marginal); and score situations where the han is not needed or the stick costs a place. The later it gets, the more often dama is right: strong players riichi about 69% of their closed tenpai through turn 7, 61% at turn 12 and 49% at turn 15.`,
    when: `Closed hand, tenpai, at least 1,000 points, at least four tiles left in the {{yama}}.`,
    mistake: `Staying dama on a pinfu hand with a dora "for safety"; waiting for small upgrades; fear of being chased.`,
    related: ['dama', 'sente', 'oikake-riichi', 'ippatsu', 'uradora', 'kyoutaku'],
  },
  {
    id: 'dama',
    jp: 'ダマ',
    romaji: 'dama',
    en: 'silent tenpai',
    category: 'riichi',
    short: `A closed {{tenpai}} kept silent, without {{riichi}}; in full 黙聴 damaten.`,
    body: `It is right when the extra han does not matter or the commitment costs too much: the hand is already haneman; it is mangan-class with a {{gukei}} wait or the hour is late; winning at all is what counts (a big lead, {{oorasu}}); or your wait is {{genbutsu}} against someone else's riichi and you have a yaku. Dama keeps the right to fold and to pass a cheap winning tile ({{takame-yasume}}).

Its edge in win rate is smaller than folklore says. With 5 to 8 live tiles a dama wins about 5 to 9 points more often than the same riichi; with 4 or fewer it wins no more often at all. Overall a first dama wins 42.5% of the time and a first riichi 50.9%, partly because dama is chosen in worse spots.

It needs a {{yaku}}. [[234m567m34p678s99s]] can win in dama because it has {{yaku:pinfu}}; a {{yakunashi}} hand in dama can only tsumo.`,
    when: `Closed tenpai with riichi available, and one of the conditions above is true.`,
    mistake: `Dama on pinfu with one or two dora "to be safe"; dama with no yaku; believing dama wins far more often than riichi.`,
    related: ['riichi', 'tegawari', 'takame-yasume', 'yakunashi', 'oorasu'],
  },
  {
    id: 'sente',
    jp: '先手',
    romaji: 'sente',
    en: 'the initiative',
    category: 'riichi',
    short: `Being first to {{tenpai}}, usually shown by the first {{riichi}} of the hand (先制リーチ senzei riichi).`,
    body: `The first riichi can win off anyone while the others still need to draw, and it forces a decision on three players at once. Most of them fold, which takes them out of the race.

That is why almost any value makes a head-start riichi good. Even a riichi-only {{ryanmen}} such as [[111m456m34p789s99s]] is worth about +1,300 points at turn 5 and +600 at turn 8. On a bad shape with nothing else it is about +500 at turn 5 and slightly negative from turn 8.

When you cannot be first, plan to be a safe second. The average riichi arrives around turn 8 or 9, so turns 6 to 8 are when to shed dangerous spare tiles ({{sakigiri}}). After about turn 12 a first riichi is no longer much of a head start: check for {{dama}} and open tenpai first.`,
    when: `Nobody has declared riichi and nobody looks tenpai ({{tenpai-yomi}}).`,
    mistake: `Giving up the head start to wait for a small {{tegawari}}; treating a turn-14 riichi as if it had the initiative.`,
    related: ['riichi', 'oikake-riichi', 'oshihiki', 'sakigiri'],
  },
  {
    id: 'oikake-riichi',
    jp: '追っかけリーチ',
    romaji: 'oikake riichi',
    en: 'chasing riichi',
    category: 'riichi',
    short: `A {{riichi}} declared after another player's riichi.`,
    body: `It is weaker than a first riichi, because someone is already waiting, but it has one advantage: the first player can no longer fold. A chasing {{ryanmen}} riichi at turn 8 wins about 49% of the time and deals in about 16%, against 57% and 11% for a first one.

Declare it when you reach tenpai with a {{ryoukei}} wait and a hand at or below mangan after riichi. The duel divides roughly by live tiles: if your [[34m]] and their wait each have four tiles left in the {{yama}}, the first riichi wins about 43% of the time and the chaser about 48%. The decision rests on your wait and your {{shanten}} more than on your hand's value.

With a cheap hand and a {{gukei}} wait, fold. The worst option is {{dama}} with a cheap hand: you risk a {{houjuu}} of about 5,300 to win 1,000.

On defence, a chasing riichi has a better wait and a bigger hand than average: its wins average about 8,600 points against 6,800 for a first riichi.`,
    when: `An opponent is in riichi and you reach a closed tenpai.`,
    mistake: `Chasing with a cheap {{gukei}} hand; folding a {{ryoukei}} tenpai; cheap dama against a riichi.`,
    related: ['riichi', 'oshihiki', 'zentsu', 'ippatsu', 'sente'],
  },
  {
    id: 'ippatsu',
    jp: '一発',
    romaji: 'ippatsu',
    en: 'win within one turn of riichi',
    category: 'riichi',
    short: `One extra {{han}} for winning within one go-around of the {{riichi}} declaration, provided nobody calls in between.`,
    body: `About 19% of riichi wins include it. It is part of why a riichi is worth more than its one han.

It matters most to the defenders. Dealing into a {{ko}} riichi costs about 5,300 points on average, and about 2,300 more on the ippatsu turn; against an {{oya}} it is about 7,600 and 3,400 more. So a push that is marginal on any other turn is a fold on this one, while a clear push stays a push.

Any call cancels it (一発消し ippatsu keshi). Calling only for that is rarely right: your hand must be a clear fold, the call must use none of your {{anzenpai}}, and you should still hold about three anzenpai afterwards. Taking [[4p]] with a [[35p]] you were going to break up anyway is fine; spending your {{genbutsu}} to do it is not.`,
    when: `The first go-around after any riichi, yours or theirs.`,
    mistake: `Pushing a marginal tile on the ippatsu turn as if it were any other turn; wrecking your {{anzenpai}} to cancel it.`,
    related: ['riichi', 'uradora', 'oshihiki', 'houjuu', 'naki'],
  },
  {
    id: 'tsumogiri-riichi',
    jp: 'ツモ切りリーチ',
    romaji: 'tsumogiri riichi',
    en: 'riichi on the drawn tile',
    category: 'riichi',
    short: `A {{riichi}} declared while discarding the tile just drawn, which means the hand was already {{tenpai}} in {{dama}}.`,
    body: `There are two usual stories. The player was waiting for a {{tegawari}} that never came, so the wait is probably a {{gukei}}. Or the player held a valuable dama and decided to commit, often right after someone else's riichi.

Both show in the numbers. Against a tsumogiri first riichi, {{suji}} is completely safe only 33-41% of the time, against 56-67% for a riichi declared from the hand, and the wait has about 5 live tiles instead of 6.5. Its wins are also bigger: about 7,800 points on average against 6,800.

For reading, the declared tile says nothing about the hand. If the riichi tile was a drawn [[5p]], use the last {{tedashi}} before it for {{matagi-suji}}.`,
    when: `The riichi discard is the tile that player just drew, and it was not a {{karagiri}}.`,
    mistake: `Trusting suji against a tsumogiri first riichi; reading the neighbourhood of the declared tile.`,
    related: ['dama', 'tsumogiri', 'tedashi', 'suji', 'matagi-suji'],
  },

  // call: calling
  {
    id: 'naki',
    jp: '鳴き',
    romaji: 'naki',
    en: 'calling a discard',
    category: 'call',
    short: `Taking another player's discard to complete a group: {{chii}}, {{pon}} or {{daiminkan}}.`,
    body: `A call buys speed and can settle a yaku. It costs {{riichi}} and the han and a half that goes with it, often a han more ({{kuisagari}}), part of your defence, and information. The averages show the trade: an open hand's ron is worth about 3,200 points, a winning first riichi about 6,800. Strong players still open about a third of their hands.

Three tests before calling. Is there a {{yaku}} afterwards? Is the hand fast (one away, or good shapes everywhere) or expensive (about 7,700 in sight)? A hand that is both cheap and slow should not call. And does the call cut the value from 7,700 or more to 2,000 or less? If it does, wait, at least until late in the hand. With four han still in the hand after the call, call.

Call the bad shapes first. From [[68s]] take the [[7s]]; let the first tile for a {{ryanmen}} go by, because good shapes fill by themselves and a hand that ends on a wide wait wins far more often when someone fights back. Once the hand is open, call everything useful and get to tenpai.`,
    when: `A discard completes a group, the hand has a yaku after the call, and {{kuikae}} leaves you a legal discard.`,
    mistake: `Calling the ryanmen first and ending on a {{kanchan}} with four tiles in hand; opening with no yaku; calling for speed from 3-shanten with a cheap hand.`,
    related: ['chii', 'pon', 'kan', 'fuuro', 'menzen', 'kuisagari', 'yaku'],
  },
  {
    id: 'fuuro',
    jp: '副露',
    romaji: 'fuuro',
    en: 'an exposed meld',
    category: 'call',
    short: `A meld shown on the table, or the state of having one; the fuuro rate is how often a player opens the hand.`,
    body: `The number of melds is the main public signal of how far a hand has come. The chance that an opponent is tenpai with 1 / 2 / 3 melds: at turn 6, 14% / 35% / 75%; at turn 9, 30% / 54% / 85%; at turn 12, 44% / 66% / 89%. The short version: about even odds at three melds on turn 4, two melds on turn 9, one meld on turn 14.

The melds also show value, which a riichi never does. A pon of the dora means at least four han. Two chii of middle tiles with every {{akadora}} and dora visible elsewhere is a cheap {{kuitan}}. A pon of [[555z]] next to a pon of [[111z]] by the {{oya}} in the East round is three han before anything else.

Use both: how likely the hand is tenpai, and what it costs if it is ({{tenpai-yomi}}).`,
    when: `Count each opponent's melds and note the turn on which each was made.`,
    mistake: `Assuming one early call means tenpai; ignoring a two-meld hand in the middle game.`,
    related: ['naki', 'tenpai-yomi', 'menzen', 'honitsu-yomi'],
  },
  {
    id: 'pon',
    jp: 'ポン',
    romaji: 'pon',
    en: 'calling for a triplet',
    category: 'call',
    short: `Calling any player's discard to turn a pair into a {{koutsu}}.`,
    body: `Pon is usually faster than {{chii}}, because three players can feed it. If you plan to open the hand, keep your pairs: three pairs are three live calls, and with the hand open two pairs is the shape to hold. Pairs of terminals and {{otakaze}} get ponned easily; pairs of 3-7 seldom.

A pon also moves the turn to you. Whoever sits between the discarder and you is skipped, and {{shimocha}} plays next. When shimocha is the {{oya}} or the leader, that is a small reason to pon a little less.

In a {{yaku:toitoi}} plan, take the hard pairs when they come: pon [[55p]] before [[11z]], since the honor will still be discarded later and the middle tile will not. As a read, the discard after a pon says little; the wait can be anything.`,
    when: `Any opponent discards a tile you hold two of.`,
    mistake: `Ponning away the only pair in a hand that still needs a {{jantou}}; passing a {{yakuhai}} pon in a hand that had no other way to win.`,
    related: ['naki', 'chii', 'koutsu', 'toitsu', 'yakuhai'],
  },
  {
    id: 'chii',
    jp: 'チー',
    romaji: 'chii',
    en: 'calling for a sequence',
    category: 'call',
    short: `Calling {{kamicha}}'s discard to complete a {{shuntsu}}.`,
    body: `Only one player can feed it, so a chii adds far less speed than a {{pon}}: a {{ryanmen}} gains 4 tiles from it. It earns its keep on the bottleneck shapes, the [[7s]] for [[68s]] or the [[3m]] for [[12m]]. A first chii onto a ryanmen is usually worth passing unless the hand is already valuable or all its shapes are good.

For reading, look at the discard that follows a chii. If it is in the same suit as the call, the area around it is fairly safe: chii of [[3p]] with [[45p]] and then a discard of [[4p]] means the player held [[445p]]. If it is in another suit, the area around that discard is dangerous, because that was the last shape the player settled.

Every chii is subject to {{kuikae}}.`,
    when: `Kamicha discards a tile that makes a run with two tiles in your hand.`,
    mistake: `A chii that leaves a bare {{tanki}} or a hand with no yaku; feeding {{shimocha}} middle tiles when your own hand is going nowhere.`,
    related: ['naki', 'pon', 'kuikae', 'kuinobashi', 'kamicha'],
  },
  {
    id: 'kan',
    jp: '槓',
    romaji: 'kan',
    en: 'four of a kind',
    category: 'call',
    short: `Four identical tiles set aside as one group: {{ankan}}, {{daiminkan}} or {{kakan}}.`,
    body: `A kan gives a replacement draw and turns over a new {{dora}} indicator, plus another {{uradora}} for riichi hands. The new dora goes to whoever wins, so a kan is an aggressive move: make it when you expect the winner to be you.

That means tenpai on a good wait, a good {{iishanten}} early in the hand, or a score that needs the points. Do not kan while folding, when an opponent is tenpai and you are not, or when you are comfortably ahead. And do not kan tiles the hand uses elsewhere: in [[234444m]] the fourth [[4m]] belongs to [[234m]].

Two side effects. A concealed kan of terminals or honors is 32 {{fu}}, enough to lift 3 han 40 fu to a mangan. And any kan on the table is a complete {{kabe}} for all four players.`,
    when: `You hold four identical tiles, or three with the fourth just discarded, or the fourth copy of a tile you ponned.`,
    mistake: `A reflex kan from a hand far from tenpai; kan as the leader; kan against a riichi when you are not tenpai.`,
    related: ['ankan', 'daiminkan', 'kakan', 'dora', 'fu', 'kabe'],
  },
  {
    id: 'daiminkan',
    jp: '大明槓',
    romaji: 'daiminkan',
    en: 'open kan from a discard',
    category: 'call',
    short: `An open {{kan}} made by calling a discard onto a concealed triplet.`,
    body: `It is the strictest of the three kan. It opens the hand, so {{riichi}} is gone, and the new dora is as likely to help an opponent as you.

It is justified in a narrow case: the hand is already open and tenpai on a good wait, and worth about 2,000 to 5,200, the range where one more dora changes the score most. With [[67m88p123s777z]] and a chii of [[123p]] on the table, waiting on [[58m]], calling the fourth [[7z]] is reasonable. With a bad wait, or with a 1,000-point hand, it is not.

Otherwise the reasons are placement: you need the fu or the dora to change your rank, or you are far behind and need the variance.`,
    when: `You hold a concealed triplet and someone discards the fourth tile.`,
    mistake: `Opening a closed hand only to kan; an open kan from a hand that is not tenpai.`,
    related: ['kan', 'ankan', 'kakan', 'naki', 'dora'],
  },
  {
    id: 'ankan',
    jp: '暗槓',
    romaji: 'ankan',
    en: 'concealed kan',
    category: 'call',
    short: `A {{kan}} of four tiles you drew yourself; the hand stays {{menzen}}.`,
    body: `You keep riichi and gain a draw, {{fu}} (16 for 2-8, 32 for terminals and honors) and a chance at more dora. You lose tiles you might have discarded safely, and you give the table a new dora too.

So be close to tenpai first: an {{iishanten}} with at least one good shape, or a 2-shanten whose shapes are all good. [[344m23p567p22s4444z]] is a kan.

Do not kan when the tiles have another job. In [[4444m789m45p123s78s]] the hand has no other pair, so [[44m]] must be the {{jantou}}: discard a [[4m]] instead. The same goes when the hand is close to {{yaku:chiitoitsu}} or when the kan would cost {{yaku:pinfu}}. After riichi an ankan is allowed only if it leaves the wait unchanged.`,
    examples: [
      { tiles: '344m 23p 567p 22s 4444z', caption: `Good shapes and one away after the kan: declare it.` },
      { tiles: '4444m 789m 45p 123s 78s', caption: `No other pair: keep [[44m]] as the head and discard one [[4m]].` },
    ],
    when: `You hold four identical tiles in the concealed part of your hand.`,
    mistake: `Kan of a tile a sequence or the pair needed; kan from a slow hand, which only gives away dora and {{anzenpai}}.`,
    related: ['kan', 'daiminkan', 'kakan', 'fu', 'menzen'],
  },
  {
    id: 'kakan',
    jp: '加槓',
    romaji: 'kakan',
    en: 'adding to a pon',
    category: 'call',
    short: `Adding the fourth tile to a triplet you ponned earlier; also 小明槓 shouminkan.`,
    body: `It costs less than the other kan, since the hand is already open and only one tile leaves it. It is also the only kan that can be robbed: a player waiting on that tile wins on it ({{yaku:chankan}}).

The standard: one away or better with good shapes and at least two han; or few draws are left and the extra draw matters; or your placement needs the points. With [[23m111p44p223s]] and [[777z]] ponned, the fourth [[7z]] is a kan. From 2-shanten it is not, whatever the hand is worth.

Against a riichi when you are not tenpai, keep the tile or discard it: a kan gives them a dora and possibly the win.`,
    when: `You draw or hold the fourth copy of a tile you have ponned.`,
    mistake: `Kakan from a slow hand "for the dora"; adding a tile that a tenpai opponent may be waiting on.`,
    related: ['kan', 'ankan', 'daiminkan', 'pon'],
  },
  {
    id: 'kuikae',
    jp: '喰い替え',
    romaji: 'kuikae',
    en: 'forbidden call-and-swap',
    category: 'call',
    short: `Calling a tile and then discarding the tile it replaced, which most rules forbid.`,
    body: `After any call you may not discard the same tile you called. After a {{chii}} you also may not discard the tile at the other end of the run: holding [[234m]], you cannot chii [[5m]] with [[34m]] and throw the [[2m]]. If every discard you would have left is forbidden, the call itself is illegal.

It matters when a plan depends on a swap. Moving toward {{yaku:tanyao}} by taking [[6s]] with [[78s]] out of [[789s]] and throwing the [[9s]] is exactly the forbidden move. A tile not connected to the called group is fine: with [[123456s]], chii of [[7s]] with [[56s]] and a discard of [[1s]] is legal.

It bites most often on late calls made only to be tenpai ({{keiten}}).`,
    when: `Right after a chii or pon, before choosing the discard.`,
    mistake: `Planning a swap the rule forbids; forgetting it on a last-row call for tenpai.`,
    related: ['chii', 'kuitan', 'kuinobashi', 'keiten'],
  },
  {
    id: 'kuisagari',
    jp: '喰い下がり',
    romaji: 'kuisagari',
    en: 'han lost by opening',
    category: 'call',
    short: `The one {{han}} that certain {{yaku}} lose when the hand is open.`,
    body: `{{yaku:sanshoku-doujun}}, {{yaku:ittsuu}} and {{yaku:chanta}} fall from 2 han to 1; {{yaku:honitsu}} and {{yaku:junchan}} from 3 to 2; {{yaku:chinitsu}} from 6 to 5. {{yakuhai}}, {{yaku:tanyao}} and {{yaku:toitoi}} keep their value. {{riichi}}, {{yaku:pinfu}} and {{yaku:iipeikou}} do not survive a call at all.

So a call can cost much more than one han. Closed, a hand with [[234m234p23s]] is heading for riichi plus sanshoku, three han before any dora. Take the [[4s]] by chii and what is left is one han, 1,000 points.

The working rule: do not call when the value falls from 7,700 or more to 2,000 or less. A drop from haneman to mangan is fine.`,
    when: `A call is offered and the hand's value rests on one of the yaku above.`,
    mistake: `Counting an open sanshoku or ittsuu as two han; calling with a hand whose only yaku was closed-only.`,
    related: ['naki', 'menzen', 'han', 'yaku', 'honitsu-plan'],
  },
  {
    id: 'kuinobashi',
    jp: '喰い延ばし',
    romaji: 'kuinobashi',
    en: 'calling to move the wait',
    category: 'call',
    short: `Calling into a run-plus-one shape to shift or widen the wait.`,
    body: `[[34568p]] waits on [[7p]]. Chii of [[2p]] with [[34p]] and a discard of [[8p]] leaves [[56p]]: the {{kanchan}} has become a {{ryanmen}} on [[47p]]. For a hand that is already open it is a sound reason to call again.

For the defenders there is a tell. The called tile and the discard that follows lie on one {{suji}} line, here [[2p]] and [[8p]] with [[5p]] between them. The dangerous tiles are on the line beside it, [[47p]], and waits of that kind are heavily over-represented after this pattern.`,
    examples: [{ tiles: '34568p', caption: `Chii [[2p]], discard [[8p]]: the wait moves from [[7p]] to [[47p]].` }],
    when: `An open player takes a tile by chii and at once discards a tile of the same suit on the same suji line.`,
    mistake: `Treating the suit around a fresh call as settled and safe.`,
    related: ['chii', 'kuikae', 'tedashi', 'tenpai-yomi'],
  },
  {
    id: 'shibori',
    jp: '絞り',
    romaji: 'shibori',
    en: 'holding back wanted tiles',
    category: 'call',
    short: `Withholding the tiles an opponent wants to call, usually from {{shimocha}} or from an obvious open hand.`,
    body: `Against a player with two pon in souzu that means the souzu and the live honors. Against a hand that called [[999m]] with no yaku in sight it means the live {{yakuhai}} ({{atozuke}}).

It pays only when your own hand is not going to win, or theirs is expensive. With a real hand do the opposite: discard the tile they want early, before they are tenpai, and get on with your own win. Choking from a winning hand costs you the tenpai.

There is a reverse use. When you are folding against a riichi and an open player is pushing, feed that player tiles that are safe against the riichi. It keeps a second fighter in the hand, and it does not matter how many tiles they call from you as long as you do not give them the last one.`,
    when: `An opponent has a visible need (a {{honitsu-plan}} suit, live yakuhai, shimocha's chii range) and your own hand is weak or theirs is clearly expensive.`,
    mistake: `Choking with a hand that should be winning; choking a cheap hand whose quick win would have helped you.`,
    related: ['shimocha', 'honitsu-yomi', 'atozuke', 'sashikomi', 'yakuhai'],
  },

  // defense: defence and tile safety
  {
    id: 'genbutsu',
    jp: '現物',
    romaji: 'genbutsu',
    en: 'a tile they cannot win on',
    category: 'defense',
    short: `A tile that is completely safe against one player because that player is {{furiten}} on it.`,
    body: `Three sources: every tile in their own {{kawa}}; after their riichi, every tile anyone discards that they do not win on; and, for the current go-around only, any tile discarded since their last discard. If the riichi player threw [[4p]] early, [[4p]] is safe against them for the rest of the hand, and against nobody else.

While folding, spend first the genbutsu that are safe only against the riichi and keep the ones that are safe against everyone for when a second player attacks.

How many you hold matters. Folding a closed hand against a riichi still deals in about 10% of the time with no genbutsu, 7% with one, 5% with two and under 4% with three. The supply does renew: around turn 10, about 29% of the tiles you draw against a riichi are genbutsu or a fourth honor.`,
    when: `The tile is in that opponent's discards, or was discarded by anyone after their riichi.`,
    mistake: `Using a tile that is genbutsu against the riichi but live against a third player who is pushing; discarding {{suji}} while still holding genbutsu.`,
    related: ['furiten', 'anzenpai', 'betaori', 'suji', 'kawa'],
  },
  {
    id: 'anzenpai',
    jp: '安全牌',
    romaji: 'anzenpai',
    en: 'safe tile',
    category: 'defense',
    short: `A tile that cannot, or almost cannot, deal in; often shortened to 安牌 anpai.`,
    body: `Strictly safe are {{genbutsu}} and the fourth copy of an honor. Practically safe are the third copy of an honor (0.1-0.3%), then suji terminals and honors with one copy out (1-2%).

The word also means a tile kept in hand for later. From around {{iishanten}} the {{yojouhai}} slot can hold an {{otakaze}} or an honor already discarded once, a [[4z]] with one in the {{kawa}} for instance. With two or more anzenpai in hand you usually survive a riichi, since a closed hand draws a new anzenpai about half the time each turn.

Always ask: safe against whom? A tile that is safe against the riichi may be live against the open hand beside it, and a live dragon you would not dare throw into a fight is not doing the job at all.`,
    when: `For each opponent: the tile is genbutsu, or so many copies are visible that almost no wait can use it.`,
    mistake: `Holding a "safe" tile that is safe against one player only; a cheap open hand with no anzenpai in it.`,
    related: ['genbutsu', 'yojouhai', 'sakigiri', 'otakaze', 'betaori'],
  },
  {
    id: 'suji',
    jp: '筋',
    romaji: 'suji',
    en: 'tiles three apart',
    category: 'defense',
    short: `The lines 1-4-7, 2-5-8 and 3-6-9: when a player has discarded one tile of a line, a {{ryanmen}} cannot be waiting on the tile three away.`,
    body: `If [[4p]] is {{genbutsu}}, both [[23p]] and [[56p]] would be {{furiten}}, so [[1p]] and [[7p]] cannot be hit by a ryanmen. Against a riichi, suji 1 and 9 deal in 1.5% of the time, suji 2 and 8 3.0%, suji 3 and 7 4.5%. Without suji the same tiles are 6.6%, 8.2% and 9.6%.

Suji only removes the ryanmen, which is 54-59% of riichi waits. The order of safety follows from what is left: a 1 or 9 can only be hit by {{shanpon}} or {{tanki}}, a 2 or 8 also by {{kanchan}}, a 3 or 7 also by {{penchan}}.

Not all suji are equal. Suji of the riichi declaration tile is much worse ({{suji-hikkake}}), suji beside the dora deserves suspicion ({{dora-soba}}), and against {{yaku:toitoi}}, {{yaku:chiitoitsu}} or any {{kawa}} that looks irregular it means nothing.`,
    examples: [{ tiles: '147p', caption: `One line: with [[4p]] discarded, [[1p]] and [[7p]] are suji.` }],
    when: `For a 1, 2 or 3: the tile three above is genbutsu. For a 7, 8 or 9: the tile three below. A 4, 5 or 6 needs both sides ({{nakasuji}}).`,
    mistake: `Calling a 4, 5 or 6 suji with one side covered ({{katasuji}}); trusting suji of the riichi tile; discarding suji while genbutsu remain.`,
    related: ['nakasuji', 'katasuji', 'muji', 'suji-hikkake', 'suji-count', 'kabe'],
  },
  {
    id: 'nakasuji',
    jp: '中筋',
    romaji: 'nakasuji',
    en: 'middle tile, both sides covered',
    category: 'defense',
    short: `A 4, 5 or 6 whose partners on both sides are {{genbutsu}}.`,
    body: `With [[1p]] and [[7p]] both discarded by the riichi player, [[4p]] cannot be hit by [[23p]] or [[56p]]. What remains is {{kanchan}}, {{shanpon}} and {{tanki}}, and middle tiles are poor choices for those. The {{houjuu}} rate is 2.1-2.2%, safer than {{suji}} 2 and 8.

If one of the two partners is the riichi declaration tile, the rate rises to 3.5-3.9%. A [[357p]] {{ryankan}} that discards [[7p]] to riichi waits on exactly that [[4p]].`,
    when: `The tile is a 4, 5 or 6, and both the tile three below and the tile three above are genbutsu.`,
    mistake: `Stopping at one side. That is a {{katasuji}} at over 8%, not a nakasuji.`,
    related: ['suji', 'katasuji', 'suji-hikkake', 'muji'],
  },
  {
    id: 'katasuji',
    jp: '片筋',
    romaji: 'katasuji',
    en: 'middle tile, one side covered',
    category: 'defense',
    short: `A 4, 5 or 6 with only one of its two partners {{genbutsu}}.`,
    body: `With [[1p]] discarded and [[7p]] not, [[4p]] is still hit by [[56p]]. It deals in 8.3-8.7% of the time, against 14.4% with neither side covered and about 2% with both ({{nakasuji}}). That puts it level with a {{muji}} 2 or 8.

So it is not an {{anzenpai}}. It is, however, clearly the better choice when you must push a middle tile, and in a {{suji-count}} it clears one line.`,
    when: `The tile is a 4, 5 or 6 and exactly one of the tiles three away is genbutsu.`,
    mistake: `Treating it as suji; or the reverse, ignoring that it is far better than a 4-6 with both lines live.`,
    related: ['suji', 'nakasuji', 'muji', 'suji-count'],
  },
  {
    id: 'muji',
    jp: '無筋',
    romaji: 'musuji',
    en: 'tile with no suji',
    category: 'defense',
    short: `A tile that is neither {{genbutsu}} nor {{suji}}.`,
    body: `Baseline {{houjuu}} rates against a riichi: 6.6% for a 1 or 9, 8.2% for a 2 or 8, 9.6% for a 3 or 7, and 14.4% for a 4, 5 or 6, which sit on two lines at once (両無筋 ryou-musuji). A musuji [[5p]] is more than twice the risk of a musuji [[1p]].

The rates climb as the hand goes on. A musuji 4-6 is about 10% at turn 6, 14% at turn 10 and 19% at turn 15. More exactly, they climb as the untested lines run out ({{suji-count}}): a musuji 5 is 9.6% with 15 lines live, 21% with 6 and 31.5% with 3.

Musuji is also information. A player with one meld who throws a musuji tile into a riichi goes from about 25% to about 55% likely to be tenpai.`,
    when: `No suji partner of the tile is genbutsu; for a 4, 5 or 6, neither one.`,
    mistake: `Treating all musuji alike; pushing two of them from {{iishanten}} without adding the risks together.`,
    related: ['suji', 'katasuji', 'suji-count', 'oshihiki', 'houjuu'],
  },
  {
    id: 'suji-count',
    jp: '筋カウント',
    romaji: 'suji count',
    en: 'counting live suji lines',
    category: 'defense',
    short: `Judging the danger of a {{muji}} tile from how many of the 18 suji lines are still untested.`,
    body: `There are six lines per suit (1-4, 2-5, 3-6, 4-7, 5-8, 6-9), 18 in all. Each genbutsu 4, 5 or 6 clears two; any other number tile clears one. If the riichi is a {{ryanmen}}, it sits on one of the lines still live: a {{muji}} [[2p]] hits once in the live count, a musuji [[5p]] twice. Real rates are about 60-75% of that, since only about six riichi in ten are ryanmen.

Typical live counts are 13 at turn 6, 10 at turn 10 and 7 at turn 14. A quick formula for the {{houjuu}} rate in percent is a coefficient divided by the live lines: 140 for a musuji 4-6, 100 for a 3 or 7, 90 for a 2 or 8, 80 for a 1 or 9 or a {{katasuji}}. With 8 lines live that gives 17.5, 12.5, 11 and 10, a little above the measured rates.

A practical line: with a mangan you can keep pushing down to about 8 live lines, even 6; with an ordinary hand, take defence seriously from 12 down.`,
    when: `An opponent is in riichi: live lines are 18 minus those cleared by genbutsu, updated with every discard.`,
    mistake: `Forgetting that a 4, 5 or 6 counts double; not compounding consecutive pushes (1 in 7 and then 1 in 6 is over 25%).`,
    related: ['muji', 'suji', 'katasuji', 'oshihiki', 'aida-yonken'],
  },
  {
    id: 'kabe',
    jp: '壁',
    romaji: 'kabe',
    en: 'all four copies visible',
    category: 'defense',
    short: `A wall: when all four copies of a tile are visible, no sequence can contain it.`,
    body: `With four [[3p]] in sight there is no [[23p]] and no [[34p]], so [[1p]] and [[2p]] cannot be hit by a {{ryanmen}} ({{no-chance}}). The tiles made safer: a wall of 2 covers the 1; of 3, the 1 and 2; of 4, the 2 and 3; of 5, the 3 and 7; of 6, the 7 and 8; of 7, the 8 and 9; of 8, the 9. Only tiles on the outside benefit: four [[3p]] say nothing about [[4p]] or [[5p]].

Visible includes your own hand, so a concealed triplet plus one discard is a wall only you know about. Unlike {{suji}} it works against all three opponents at once.

It is useless against pair waits, and so against {{yaku:toitoi}}, {{yaku:chiitoitsu}} or a hadaka {{tanki}}. A wall also removes yaku: four [[3m]] visible means no manzu {{yaku:ittsuu}} and no 123, 234 or 345 {{yaku:sanshoku-doujun}}, so a {{houjuu}} in that area tends to be cheaper.`,
    examples: [{ tiles: '3333p', caption: `All four visible: [[1p]] and [[2p]] cannot be hit by a ryanmen.` }],
    when: `You can see four copies of a number tile across discards, melds, dora indicators and your own hand.`,
    mistake: `Treating the inside tiles as safe; using kabe against a hand that is obviously built on pairs.`,
    related: ['no-chance', 'one-chance', 'suji', 'kan'],
  },
  {
    id: 'no-chance',
    jp: 'ノーチャンス',
    romaji: 'no chance',
    en: 'no ryanmen can hit it',
    category: 'defense',
    short: `A tile that no {{ryanmen}} can be waiting on because a {{kabe}} is complete.`,
    body: `With all four [[3p]] visible, [[2p]] is a no-chance tile, and so is [[1p]]. Such tiles deal in about 3% of the time, the same class as {{suji}}, and a wall of 3 or 7 removes the {{kanchan}} as well.

One caution. A no-chance terminal that is the first copy you have seen is not quite safe: if you cannot see the other three, someone may be holding a pair. With one copy already out it is suji-level; with two out, only a {{jigoku-machi}} can take it.

No-chance and suji do not add up. A tile that is both is no safer than either alone.`,
    when: `Every ryanmen that could wait on the tile needs a tile whose four copies are all visible.`,
    mistake: `Throwing a live no-chance terminal as if it were {{genbutsu}}.`,
    related: ['kabe', 'one-chance', 'suji', 'shonpai'],
  },
  {
    id: 'one-chance',
    jp: 'ワンチャンス',
    romaji: 'one chance',
    en: 'three of four visible',
    category: 'defense',
    short: `A tile whose {{ryanmen}} threat needs the last unseen copy of a tile you can see three of.`,
    body: `With three [[3p]] visible, a [[23p]] or [[34p]] needs the fourth, so [[1p]] and [[2p]] are somewhat safer. The discount is real but modest: at turn 10 a one-chance 1 or 9 deals in about 4.4-5.5% of the time against 6.4% plain, and a one-chance 2 or 8 about 5.2-5.8% against roughly 8%.

It fades. By turn 14 the same tiles are at 6.3-7.0% and 7.0-8.1%, close to an ordinary {{muji}} tile: if nobody has shown the fourth copy by then, the riichi player may well hold it. Over all turns one-chance tiles deal in 7.3-7.9% and {{no-chance}} tiles 2.7-3.3%, so do not rank the two together.

It is worth more when the three copies are in your own hand, where the opponent cannot see them, and when two neighbouring tiles are both three-visible (double one-chance).`,
    when: `A tile needed by the ryanmen that would hit yours has exactly three copies visible.`,
    mistake: `Relying on it in the last row; ranking it with suji.`,
    related: ['kabe', 'no-chance', 'muji', 'mawashi-uchi'],
  },
  {
    id: 'shonpai',
    jp: '生牌',
    romaji: 'shonpai',
    en: 'tile nobody has shown',
    category: 'defense',
    short: `A live tile: one with no copy visible anywhere; the word is used mostly of honors.`,
    body: `A live honor is not an {{anzenpai}}, and it gets worse every turn. Against a riichi it deals in about 2.5% of the time in the first few turns, 4.0% at turn 9, 5.9% at turn 12, 9% at turn 15 and 12.8% at turn 18. With one copy already out the figure at turn 9 is 1.5%; with two out, 0.14%.

Against open hands it is worse. A live honor thrown at an open tenpai hand deals in 11.3% of the time at turn 12, about twice the riichi figure, because open hands lean on {{yakuhai}} and {{shanpon}} waits. Against {{yaku:toitoi}}, live tiles of every kind are the danger and {{suji}} and {{kabe}} mean nothing.

In your own hand the logic runs the other way. With a good hand, discard a live [[7z]] early, before anyone has paired it; between two lone honors, the one already discarded goes first.`,
    when: `You are about to discard a tile, usually an honor, that nobody has discarded and no meld shows.`,
    mistake: `"Honors are safe" in the last row; ranking a live dora honor with ordinary honors.`,
    related: ['yakuhai', 'anzenpai', 'jigoku-machi', 'honitsu-yomi', 'atozuke'],
  },
  {
    id: 'dora-soba',
    jp: 'ドラそば',
    romaji: 'dora soba',
    en: 'tiles next to the dora',
    category: 'defense',
    short: `The tiles beside the {{dora}}, which are more dangerous than the same tiles elsewhere.`,
    body: `Players keep shapes that can use the dora, bad waits included. If [[7s]] is the dora, a hand that holds it keeps [[67s]] or [[78s]] and waits on [[58s]] or [[69s]]; a hand that hopes for it keeps [[89s]] or [[68s]] long after it would normally have dropped them.

One measurement, from older Tenhou data: a {{muji}} 2, 3, 7 or 8 within two of the dora deals in 12.5% of the time when the riichi player has not discarded the dora, against 10.3% for other tiles. When the riichi player has thrown the dora itself, the extra danger is gone (8.2%).

The {{houjuu}} is also dearer, since the hand that takes it is using a dora. So discount {{suji}} near the dora: a one-sided wait built around it is common.`,
    when: `Your tile is within two of the dora in its suit, and the player you fear has not discarded the dora.`,
    mistake: `Treating a suji tile beside the dora as ordinary suji.`,
    related: ['dora', 'suji', 'penchan', 'houjuu'],
  },
  {
    id: 'betaori',
    jp: 'ベタオリ',
    romaji: 'betaori',
    en: 'folding completely',
    category: 'defense',
    short: `A full fold: giving up the hand and discarding the safest tile every turn.`,
    body: `The order: {{genbutsu}}; the fourth or third copy of an honor; suji 1 and 9 and honors with one copy out (1-2%); {{nakasuji}} and {{no-chance}} tiles (2-3%); suji 2 and 8 and a live {{otakaze}} (about 3%); suji 3 and 7 (4.5%); then {{muji}} terminals, and only then anything else. Break groups and pairs without regret.

Between tiles that are equally safe now, throw first the one that may become dangerous to someone else later ([[6p]] before [[1p]]) and keep the tile that is safe against everybody. With nothing safe, a pair or triplet of the least dangerous kind buys two or three turns for one risk.

Folding is not free. Against a riichi it still deals in 3-10% of the time, depending on how many genbutsu you start with, and its average result against a {{ko}} riichi is about minus 1,500 points. That is the figure a push has to beat. It is also why a half-fold is the worst of both: you take the risk of the tile and give up the win anyway.`,
    when: `You have decided to fold ({{oshihiki}}) and someone is tenpai or presumed tenpai.`,
    mistake: `"One more tile, then I fold"; discarding suji before genbutsu; spending first the tile that was safe against everyone.`,
    related: ['genbutsu', 'anzenpai', 'oshihiki', 'mawashi-uchi', 'suji'],
  },
  {
    id: 'mawashi-uchi',
    jp: '回し打ち',
    romaji: 'mawashi uchi',
    en: 'detouring around danger',
    category: 'defense',
    short: `Continuing toward {{tenpai}} while discarding only fairly safe tiles.`,
    body: `You give up some {{ukeire}} to hold the dangerous tile and rebuild around it, discarding {{suji}}, {{no-chance}} tiles, {{sotogawa}} tiles and honors with copies out. Drawing a dangerous [[5p]], you keep it and let a suji [[1m]] go from [[12m]] instead, hoping the [[5p]] finds a neighbour.

Re-evaluate every turn. A dangerous draw you cannot absorb means {{betaori}}; a tenpai that arrives in time means you push. It suits a {{ryoukei}} {{iishanten}} with real value.

It is still pushing, only more slowly. At turn 9 a {{kanzen-iishanten}} that discards nothing worse than suji wins about 10% of the time and deals in about 11%, 5 points more than a clean fold. That can be worth it for a valuable hand and is not for a cheap one.`,
    when: `An opponent is tenpai, your hand is one away with real value, and a suji-level discard keeps it there.`,
    mistake: `Calling reckless pushes mawashi; continuing into the last row; detouring with a cheap hand that should simply fold.`,
    related: ['betaori', 'oshihiki', 'sotogawa', 'suji', 'one-chance'],
  },
  {
    id: 'sakigiri',
    jp: '先切り',
    romaji: 'sakigiri',
    en: 'discarding danger early',
    category: 'defense',
    short: `Discarding a useful but dangerous tile early, taking a small loss of efficiency for safety later.`,
    body: `From [[334m]] with [[4m]] as dora, cutting [[3m]] now fixes the shape as [[34m]] and frees a slot for an {{anzenpai}}. The free version is always right: of two tiles that do nothing, discard the more dangerous one first.

Do it around turns 6 to 8, since the average riichi arrives at turn 8 or 9; with a weak or slow hand; with a lead; and when the tile adds four tiles of {{ukeire}} or fewer and what remains is still a {{ryanmen}}. As a bonus, your early discard makes the tiles outside it look safe to the others ({{sotogawa}}).

Do not do it with a hand that is fast or worth mangan, when you plan to open the hand (keep the pon material), or in the first few turns. In the last row it is no longer sakigiri, only pushing. The benchmark: in an even position at turn 8, four tiles of ukeire are worth more than one anzenpai.`,
    when: `Turn 6 to 8, or later with a weak hand; the tile adds four tiles or fewer; the shape left behind is still a ryanmen; the hand is not worth mangan.`,
    mistake: `Sakigiri in a hand that should be racing; keeping a "safety" tile that is itself live and dangerous.`,
    related: ['yojouhai', 'anzenpai', 'sente', 'sotogawa', 'kanzen-iishanten'],
  },
  {
    id: 'houjuu',
    jp: '放銃',
    romaji: 'houjuu',
    en: 'dealing in',
    category: 'defense',
    short: `Discarding the tile an opponent wins on, and paying the whole hand alone.`,
    body: `Strong players deal in on about 12.5% of hands and win about 21%. Across the ranks the win rate hardly moves while the houjuu rate keeps falling, from about 15% at the kyu ranks to 11-12% at the top. A sound target is a win rate at least 10 points above your houjuu rate.

The cost: about 5,300 points to a {{ko}} riichi, about 7,600 to an {{oya}} riichi, and 2,300 to 3,400 more on the {{ippatsu}} turn. Each dora you can see makes it a little cheaper.

Risks add up over the tiles still to come. A 1-in-13 tile followed by a 1-in-6 tile is a 23% chance of dealing in. Judge a push by the total for every tile you will have to throw before you are tenpai, a [[5p]] now and a [[4s]] when the hand is ready, not by the first one alone.

Not every houjuu is a mistake. Pushing a {{ryoukei}} tenpai is right even on the occasions when it loses.`,
    when: `Your discard is in an opponent's wait and they are not {{furiten}}.`,
    mistake: `Judging one push in isolation; calling a houjuu unlucky when the tile was the last and worst of a series.`,
    related: ['oshihiki', 'betaori', 'muji', 'suji-count', 'ron'],
  },
  {
    id: 'sashikomi',
    jp: '差し込み',
    romaji: 'sashikomi',
    en: 'dealing in on purpose',
    category: 'defense',
    short: `Deliberately dealing into a cheap hand to end the {{kyoku}} or to stop a more dangerous player.`,
    body: `It is a leader's move. With a comfortable lead in {{oorasu}}, or when the {{oya}}'s riichi threatens a big hand, feeding an open 1,000-point hand ends things on your terms and prevents a {{renchan}}. If a rival has called [[345p]] and [[678s]], every dora is in sight, and they seem to need a [[4s]], that [[4s]] can be the best discard on the table.

It needs two checks. The score: the worst plausible payment, {{honba}} included, must leave your placement intact. And the read: the hand must really be cheap, which is likeliest when its owner needs nothing but speed.

The pattern shows in the statistics. Leaders ahead by 20,000 or more deal in more often than average, and most of the extra {{houjuu}} are worth 1,000 to 2,000 points.`,
    when: `Your lead is larger than the most the target hand can plausibly cost, and the alternative (an {{oya}} repeat, a big hand) is a real danger.`,
    mistake: `Feeding a hand that turns out to be a mangan; feeding the {{oya}}.`,
    related: ['oorasu', 'shibori', 'houjuu', 'renchan', 'rasu-kaihi'],
  },

  // reading: reading opponents
  {
    id: 'tedashi',
    jp: '手出し',
    romaji: 'tedashi',
    en: 'discard from the hand',
    category: 'reading',
    short: `Discarding a tile from the hand rather than the tile just drawn.`,
    body: `A tedashi means the hand changed. You cannot track all of them, so watch the ones that carry information: the last tedashi before a riichi or a presumed tenpai, whatever follows a dora or a middle tile, and a safe honor that comes out of the hand late.

The last tedashi is often next to the wait: a player who cuts [[4p]] to become tenpai may well have held [[445p]]. If the last tedashi was an {{anzenpai}}, the hand was already settled and the one before it is the one that counts. A late tedashi of a safe honor with no threat on the table means the hand no longer needs its safety: tenpai, or close.

After a call each tedashi is progress. An open hand that is about even odds to be tenpai right after its call is about 70% after one more tedashi and about 90% after two.`,
    when: `Every discard is either tedashi or {{tsumogiri}}. Note which, and remember each player's last tedashi.`,
    mistake: `Trying to remember everything instead of the few that matter; reading a tedashi 5 as progress when it may be a swap for the {{akadora}} ({{karagiri}}).`,
    related: ['tsumogiri', 'karagiri', 'matagi-suji', 'tenpai-yomi', 'kawa'],
  },
  {
    id: 'tsumogiri',
    jp: 'ツモ切り',
    romaji: 'tsumogiri',
    en: 'discarding the drawn tile',
    category: 'reading',
    short: `Discarding the tile just drawn, so the hand does not change.`,
    body: `One tsumogiri means nothing; a run of them does. A closed player who throws back draw after draw in the middle of a hand is either far away or already waiting, and tenpai players are the ones who stop changing their hands. An open hand that keeps discarding its draws should be treated as tenpai.

Tsumogiri of dangerous tiles is the loudest signal on the table. A closed player who throws one {{muji}} tile, a drawn [[6s]] say, into a riichi at turn 10 goes from about 9% to about 30% likely to be tenpai; a player with one meld from 25% to 55%.

When you fold, check that your tile is safe against that player too, not only against the riichi.`,
    when: `The discard is the tile that player just drew.`,
    mistake: `Ignoring a silent player who tsumogiris dangerous tiles into a riichi.`,
    related: ['tedashi', 'karagiri', 'dama', 'tsumogiri-riichi', 'tenpai-yomi'],
  },
  {
    id: 'karagiri',
    jp: '空切り',
    romaji: 'karagiri',
    en: 'swapping in the drawn tile',
    category: 'reading',
    short: `Drawing a tile you already hold and discarding the copy from your hand, so that a {{tsumogiri}} looks like a {{tedashi}}.`,
    body: `The one clearly good use is the swap for an {{akadora}}: draw [[0p]], discard the plain [[5p]]. Beyond that it is a tool for blurring what others read: breaking a run of tsumogiri while in {{dama}}, or hiding which tedashi mattered when your hand is open.

It always shows something, so do not do it without knowing what. Next to your waiting shape it advertises the area.

For the reader it is a caution. Fives and honors are the tiles most often swapped this way, so a late tedashi of a 5 or of an honor may carry no information at all.`,
    when: `The tile you draw is one you already hold, and you are going to discard that kind.`,
    mistake: `Doing it by habit; doing it beside the shape you are waiting with.`,
    related: ['tedashi', 'tsumogiri', 'akadora'],
  },
  {
    id: 'matagi-suji',
    jp: '跨ぎ筋',
    romaji: 'matagi suji',
    en: 'suji straddling a discard',
    category: 'reading',
    short: `The suji lines that straddle a discarded tile: for a [[3m]], the lines 1-4 and 2-5.`,
    body: `The lines belong to the shapes that would have contained the tile: [[233m]] or [[334m]] for a discarded [[3m]]. The table: 2 gives 1-4; 3 gives 1-4 and 2-5; 4 gives 2-5 and 3-6; 5 gives 3-6 and 4-7; 6 gives 4-7 and 5-8; 7 gives 5-8 and 6-9; 8 gives 6-9.

What it means depends on when the tile went out. Early: a player does not break up [[334m]] early, so those ryanmen are unlikely and the straddling tiles are safer than average, 8.2-8.6% against 11.2-11.4% for the average {{muji}} tile. This is the same effect as {{sotogawa}}.

Late, or as the riichi tile: the old teaching is that these are the dangerous lines, since [[334m]] cuts a [[3m]] to become tenpai. The numbers are milder. Matagi-suji of the riichi tile deals in 9.3-10.2% of the time: it loses the discount, and is no worse than any other musuji tile. If the riichi was a {{tsumogiri-riichi}}, look at the last {{tedashi}} instead of the declared tile.`,
    when: `Your tile is within two of one of that player's discards. Classify the discard as early (the first six, and not the riichi tile) or late.`,
    mistake: `Applying "near their discards is safe" to the riichi tile; folding a real hand only because a tile is matagi-suji of the riichi tile.`,
    related: ['sotogawa', 'ura-suji', 'tedashi', 'tsumogiri-riichi', 'suji'],
  },
  {
    id: 'ura-suji',
    jp: '裏筋',
    romaji: 'ura suji',
    en: 'the line beside a discard',
    category: 'reading',
    short: `The old theory that the suji line next to an early discard is especially dangerous.`,
    body: `The reasoning: a player with [[35m]] who draws [[2m]] discards the [[5m]] and keeps [[23m]], so an early [[5m]] is supposed to point at 1-4 (and, by symmetry, at 6-9). The table: 3 points to 4-7; 4 to 5-8; 5 to 1-4 and 6-9; 6 to 2-5; 7 to 3-6.

The statistics do not support treating it as a warning. In Tenhou logs ura-suji tiles deal in 11.3-11.8% of the time, against 11.2-11.4% for the average {{muji}} tile; ura-suji of the riichi tile is lower, 8.9-9.7%. An ura-suji tile is as dangerous as any musuji tile and no more.

What is true in the theory is already counted when you count the live lines of that suit ({{suji-count}}), and wherever {{suji}}, {{kabe}} or {{sotogawa}} apply, they decide. One related effect is real: after an early 5, the 1 and 9 of that suit are more dangerous than usual (11-16%), not safer.`,
    when: `An opponent discarded a 3-7 tile early and your tile lies on the line beside it.`,
    mistake: `Folding a good hand over ura-suji; using it to choose between tiles instead of finding one that is measurably safer.`,
    related: ['matagi-suji', 'aida-yonken', 'sotogawa', 'suji-count', 'muji'],
  },
  {
    id: 'aida-yonken',
    jp: '間四軒',
    romaji: 'aida yon ken',
    en: 'two discards five apart',
    category: 'reading',
    short: `Two discards five apart from the same player, such as [[1p]] and [[6p]], and the theory that the suji between them is dangerous.`,
    body: `The pairs are 1 and 6 (pointing at 2-5), 2 and 7 (3-6), 3 and 8 (4-7), 4 and 9 (5-8). The reasoning is that with [[1p]] and [[6p]] both gone the lines through them are {{furiten}}, which leaves 2-5 as the healthy ryanmen of the suit.

Measured in Tenhou logs, aida yon ken tiles deal in 10.4-11.8% of the time, against 11.2-11.4% for the average musuji tile. They are no more dangerous than any other {{muji}} tile.

The sound part is ordinary {{suji-count}}: when most lines of a suit have been cleared, the ones still live carry more of the weight. Count the lines; no separate rule is needed.`,
    when: `One player's discards contain two tiles five apart in a suit, with nothing discarded between them.`,
    mistake: `Treating the pattern as an alarm; memorising it instead of counting live lines.`,
    related: ['ura-suji', 'suji-count', 'matagi-suji', 'sotogawa'],
  },
  {
    id: 'sotogawa',
    jp: '外側',
    romaji: 'sotogawa',
    en: 'outside an early discard',
    category: 'reading',
    short: `Tiles on the outside of an early discard, further from 5, are safer than they look.`,
    body: `A player who threw [[3s]] in the first few turns is unlikely to be holding [[23s]] or [[13s]], so [[1s]] and [[2s]] are safer against them.

The effect is large. At turn 10 a {{muji}} 1 or 9 falls from 7.7% to 2.5% when the tile one step inside it was an early discard, and to 3.7% when it was the tile two steps inside. A musuji 2 or 8 falls from 8.6% to 3.1% and 4.1%; a musuji 3 or 7 from 9.5% to 4.4% and 5.6%. That is {{suji}}-level safety from a tile with no suji.

The limits. Early means the first six discards and never the riichi tile; from later discards the effect is about half. It works toward the edge only, not for tiles on the inside. An early 5 does not protect the 1 and 9 at all. And it assumes the opponent builds efficiently, so trust it less against weak players. It is a discount on a push, not a {{genbutsu}}.`,
    examples: [{ tiles: '12s', caption: `Behind an early [[3s]]: both are far safer than their class suggests.` }],
    when: `The riichi player's first six discards (not the riichi tile) include a tile from 2 to 8, and your tile is in the same suit, one or two steps closer to the edge.`,
    mistake: `Applying it to the riichi tile, to tiles on the inside, or behind a 5.`,
    related: ['matagi-suji', 'suji', 'yama-yomi', 'mawashi-uchi', 'sakigiri'],
  },
  {
    id: 'tenpai-yomi',
    jp: '聴牌読み',
    romaji: 'tenpai yomi',
    en: 'reading for tenpai',
    category: 'reading',
    short: `Estimating whether a player who has not declared riichi is {{tenpai}}.`,
    body: `Start from the base rates by melds and turn ({{fuuro}}): with one meld 30% at turn 9 and 44% at turn 12; with two melds 54% and 66%; with three melds about 75% as early as turn 6. A closed, silent hand is tenpai only about 6-10% of the time at turn 9 and 12-16% at turn 12.

Then adjust. Signs that raise it: an {{anzenpai}} coming out of the hand ({{tedashi}}); the dora, or a tile dangerous to another visible hand, being discarded; a {{honitsu-plan}} discarding its own suit ({{honitsu-yomi}}); a {{muji}} tile thrown into a riichi (a one-meld hand goes from 25% to 55%); another call after pushing. Signs that lower it: a {{taatsu-otoshi}}, or a {{genbutsu}} discarded against the riichi (25% down to 16%).

Do not fold to ghosts. A silent [[234m567m34p678s99s]] does exist, but paying off the occasional {{dama}} costs less than folding good hands every time a closed player looks calm.`,
    when: `Every turn, for each opponent: melds, turn, the last tedashi, and what they do against a declared threat.`,
    mistake: `Folding to a single early call; ignoring a two-meld hand at turn 9.`,
    related: ['fuuro', 'tedashi', 'tsumogiri', 'honitsu-yomi', 'oshihiki'],
  },
  {
    id: 'yama-yomi',
    jp: '山読み',
    romaji: 'yama yomi',
    en: 'reading the wall',
    category: 'reading',
    short: `Estimating which tiles are still in the {{yama}} rather than in someone's hand.`,
    body: `The count of unseen tiles is an upper bound, because some of them sit in the other three hands. For each opponent, ask whether it makes sense for them to hold the tile. Tiles outside their early discards are probably not in their hand ({{sotogawa}}). A suit missing from everyone's {{kawa}} is being held. A suit everyone discards freely is in the {{yama}} and makes a good wait.

A useful tell when people are folding: if you need a tile that is {{genbutsu}} against the riichi and nobody produces it, it is probably still in the yama, since they would have thrown it if they had it.

Use it to choose between waits or blocks with the same nominal count, [[23m]] against [[67p]] for instance. The stake is real: for a riichi, each additional winning tile actually in the yama is worth about 7 points of win rate.`,
    when: `Two waits or two blocks look equal by {{ukeire}}; compare what each opponent's early discards say about them.`,
    mistake: `Counting only visible tiles and assuming all the rest can be drawn; trusting the read against players whose discards follow no logic.`,
    related: ['yama', 'sotogawa', 'ukeire', 'machi', 'kawa'],
  },
  {
    id: 'honitsu-yomi',
    jp: '染め手読み',
    romaji: 'somete yomi',
    en: 'reading a flush hand',
    category: 'reading',
    short: `Recognising a {{honitsu-plan}} from its calls and discards, and judging how close it is.`,
    body: `The signs: calls all in one suit or in honors; that suit missing from the player's {{kawa}}; middle tiles of the other two suits, even dora, discarded early. Three melds such as [[111s]], [[345s]] and [[678s]] need no reading at all.

The moment that matters is the first discard of the player's own suit (余り牌 amari hai, the overflow). Before it, a {{honitsu-plan}} is less likely to be tenpai than an ordinary open hand with the same melds: with two melds at turn 9, 30% against 54%. After it the figure is 58%. With one meld it goes from 17% to 35%; with three, from 59% to 86%.

The danger tiles are the suit and the live honors ({{shonpai}}); the other two suits are safe. Dealing in costs anything from 3,900 to a haneman. With a weak hand, shed your loose tile of that suit early and then hold the rest ({{shibori}}). With a good hand, keep attacking until the overflow appears.`,
    when: `An opponent's calls are all in one suit or honors and that suit is absent from their discards. Then watch for the first tile of the suit.`,
    mistake: `Folding to a one-call "{{honitsu-plan}}" that has not overflowed; feeding the suit and live honors to {{shimocha}} late in the hand.`,
    related: ['honitsu-plan', 'tenpai-yomi', 'shibori', 'shonpai', 'fuuro'],
  },

  // judgement: push or fold
  {
    id: 'oshihiki',
    jp: '押し引き',
    romaji: 'oshihiki',
    en: 'push or fold',
    category: 'judgement',
    short: `The decision whether to keep attacking when someone else is, or may be, {{tenpai}}.`,
    body: `The factors in order of weight: your {{shanten}}, the quality of your wait, your hand's value, the danger of the tile you must throw, the turn, and how many {{anzenpai}} you hold. A short rule covers most cases. Take three statements: you are tenpai; the hand is worth 7,700 or more; the wait is {{ryoukei}}. Push when two are true, fold when two are false.

Shanten outweighs value. A 3,900-point tenpai is a better hand to attack with than an 8,000-point {{iishanten}}, and from 2-shanten the answer is to fold however many dora you hold.

In numbers, against a {{ko}} riichi in the middle game, when the tile is about as bad as a {{muji}} 2 or 8: a ryoukei tenpai pushes whatever it is worth. A {{gukei}} tenpai folds at 1 han, is close at 2 and pushes at 3. From iishanten even a {{kanzen-iishanten}} needs 3 or 4 han and an early turn; with a bad shape still in the hand, fold even a mangan. Against an {{oya}} riichi, move every answer one step toward folding.

What is being compared: a fold costs about 1,500 points on average, a {{houjuu}} about 5,300, or 7,600 to the oya. Throwing a musuji [[5p]] instead of a musuji [[2p]], roughly 5 more points of houjuu rate, costs about 260 points of expectation, 380 against the oya.`,
    when: `An opponent is in riichi or presumed tenpai, and the discard your own hand wants is not safe.`,
    mistake: `Judging by hand value alone; pushing "one fairly safe tile" from a hand with no realistic win; pushing once and then folding.`,
    related: ['betaori', 'zentsu', 'mawashi-uchi', 'suji-count', 'houjuu', 'tenpai-yomi'],
  },
  {
    id: 'zentsu',
    jp: '全ツ',
    romaji: 'zentsu',
    en: 'pushing everything',
    category: 'judgement',
    short: `A full push: playing your own hand as if nobody were tenpai; in full 全ツッパ zentsuppa.`,
    body: `It is right with a {{ryoukei}} tenpai, and from one away only when value and shape are both certain. [[234m66m667p45s666z]] with [[6z]] as dora is not tenpai, but it is worth at least 7,700 and every tile that advances it leaves a {{ryanmen}}: push everything.

It is also right when the situation leaves no choice: last place in {{oorasu}}, or a hand with almost no {{anzenpai}} in it. In the second case, go back to folding the moment anzenpai appear.

It is not right "because I am the {{oya}}", since the oya seat itself is worth only 400-700 points, and not from 2-shanten "because it is a mangan".`,
    examples: [{ tiles: '234m 66m 667p 45s 666z', caption: `Dora [[6z]]: one away, 7,700 guaranteed, a ryanmen guaranteed. Push.` }],
    when: `Tenpai on a good wait; or one away with a guaranteed 7,700 and a guaranteed good wait; or a score that requires a win.`,
    mistake: `A full push from far away on the strength of dora; a full push as {{oya}} by default.`,
    related: ['oshihiki', 'betaori', 'oikake-riichi', 'oya'],
  },
  {
    id: 'keiten',
    jp: '形聴',
    romaji: 'keiten',
    en: 'tenpai in shape only',
    category: 'judgement',
    short: `A {{tenpai}} with no yaku, held only for the payment at {{ryuukyoku}}; short for 形式聴牌 keishiki tenpai.`,
    body: `At {{ryuukyoku}} the {{noten}} players pay the tenpai players 3,000 points in total, and an {{oya}} who is tenpai keeps the seat. So in the last row a tenpai is worth having even if it cannot win. [[45m678p99s]] with [[123s]] and [[222m]] called has no yaku, and at turn 16 that no longer matters.

From about turn 13, take the calls that make tenpai, yaku or not, as long as the tile you discard is safe. Mind {{kuikae}} on these late calls.

Do not pay for it with dangerous tiles against a known tenpai: a 1-in-7 chance of dealing into a mangan costs about 1,150 points, as much as a noten payment. Only at the very end does the balance move: from turn 17, a hand that is tenpai can throw tiles below about 15% to stay that way.`,
    when: `The last row of the hand, a call or a discard makes tenpai, and no yaku is available.`,
    mistake: `Pushing dangerous tiles for keiten against a riichi; never calling for it at all; forgetting kuikae.`,
    related: ['noten', 'ryuukyoku', 'yakunashi', 'renchan', 'kuikae'],
  },

  // score: score and placement situation
  {
    id: 'oya',
    jp: '親',
    romaji: 'oya',
    en: 'the dealer',
    category: 'score',
    short: `The dealer: the player in the East seat.`,
    body: `The oya's hands pay half as much again, the oya pays a double share when someone else wins by tsumo, and the oya repeats on a win or, under the usual rules, when tenpai at a draw ({{renchan}}).

For the other three this changes defence. An oya riichi that wins averages about 9,600 points against 6,800 for a {{ko}}, and dealing into one costs about 7,600 against 5,300. A hand that is not tenpai almost never has a profitable push of a {{muji}} tile against an oya riichi.

For the oya the extra value justifies somewhat more riichi and somewhat more pushing: riichi-only on [[111m456m34p789s99s]] is 2,000 instead of 1,300. But the oya seat itself is worth only about 400-700 points. "Because I am the oya" is not a reason for a bad riichi, call or push.`,
    when: `Your {{jikaze}}, or the opponent's, is East.`,
    mistake: `Over-pushing as oya; treating an oya riichi as just another riichi.`,
    related: ['ko', 'renchan', 'honba', 'oshihiki', 'agari-yame'],
  },
  {
    id: 'ko',
    jp: '子',
    romaji: 'ko',
    en: 'a non-dealer',
    category: 'score',
    short: `A non-dealer: any of the three players who are not {{oya}}.`,
    body: `A ko's ron is paid by the discarder alone. On a ko's tsumo the {{oya}} pays half and the other two a quarter each: a mangan tsumo is 2,000 / 4,000.

That asymmetry matters when you count gaps. Your tsumo takes twice as much from the oya as from another ko, so a mangan tsumo closes 12,000 on the oya and 10,000 on a ko ({{gyakuten}}). In the same way, somebody else's tsumo costs the oya double.`,
    when: `Your {{jikaze}} is not East.`,
    mistake: `Using {{oya}} payments when working out what a ko win will change.`,
    related: ['oya', 'gyakuten', 'tsumo'],
  },
  {
    id: 'renchan',
    jp: '連荘',
    romaji: 'renchan',
    en: 'dealer repeat',
    category: 'score',
    short: `A dealer repeat: the {{oya}} stays, the seats do not move, and one {{honba}} is added.`,
    body: `It happens when the {{oya}} wins and, under the usual rules, when the oya is tenpai at {{ryuukyoku}}.

In an average position the repeat is worth only about 500-750 points. It should tip decisions that were already close: one more safe push for {{keiten}} in the last row (even [[45m678p99s]] with two calls and no yaku keeps the seat if it is tenpai), or a marginal riichi. It should not overturn a clearly better play.

Late in the game it grows. A trailing oya needs repeats to come back. A leader wants the oya's turn over, and a fast cheap win that ends the last-place player's oya turn is worth much more than its points.`,
    when: `You are the {{oya}} near the end of a hand, or an opponent's oya turn stands between you and the end of the game.`,
    mistake: `Changing a clearly better play "to stay {{oya}}".`,
    related: ['oya', 'honba', 'keiten', 'agari-yame'],
  },
  {
    id: 'honba',
    jp: '本場',
    romaji: 'honba',
    en: 'repeat counter',
    category: 'score',
    short: `A counter on the table: each one adds 300 points to the next win.`,
    body: `It goes up by one on any draw and on any {{oya}} win, and resets when a {{ko}} wins. On a ron the discarder pays the extra 300 per counter; on a tsumo each player pays 100. A ko mangan tsumo at 2 honba collects 8,600.

One or two counters change nothing outside {{oorasu}}. Many of them, together with {{kyoutaku}}, make a fast cheap win attractive: at 3 honba with one stick on the table, a 1,000-point hand, a pon of [[555z]] and nothing else, collects 2,900.

For overtaking, each counter closes 400 points by tsumo, 300 by a ron from a third player and 600 by a direct hit on your rival ({{gyakuten}}).`,
    when: `The count is above zero. It matters when honba and sticks together are large next to your hand's value, and always in oorasu.`,
    mistake: `Leaving honba out of the oorasu arithmetic.`,
    related: ['kyoutaku', 'renchan', 'gyakuten', 'oorasu'],
  },
  {
    id: 'kyoutaku',
    jp: '供託',
    romaji: 'kyoutaku',
    en: 'riichi sticks on the table',
    category: 'score',
    short: `The riichi sticks lying on the table, 1,000 points each, which go to the next player who wins.`,
    body: `Every {{riichi}} puts 1,000 points on the table. If the hand is drawn they stay there, and whoever wins next takes them all. Two sticks and 2 {{honba}} add 2,600 to any win at all.

That changes what is worth doing. With two or more sticks out, any win is at least 3,300, close to a 3,900 hand, so calls you would normally refuse with a cheap, slow hand become reasonable. With 3,000 or more in sticks and honba, a hand like [[234m567m34p678s99s]] that has only {{yaku:pinfu}} should stay in {{dama}}: riichi adds about 1,000 to its value and lowers the chance of collecting the pot.

In a push/fold decision count them on your side: each stick beyond the riichi player's own is worth about one extra han to a 1-han hand.`,
    when: `There are sticks on the table, from an earlier draw or from a riichi in this hand.`,
    mistake: `Riichi in {{oorasu}} when the 1,000-point deposit itself drops you a place; ignoring a fat pot when choosing between speed and value.`,
    related: ['honba', 'riichi', 'dama', 'gyakuten'],
  },
  {
    id: 'oorasu',
    jp: 'オーラス',
    romaji: 'oorasu',
    en: 'the last hand',
    category: 'score',
    short: `All last: the final scheduled hand, South 4 in a normal game.`,
    body: `Only the final placement matters now, and every player knows what they need. About three quarters of games actually end in this hand.

Work out the gaps before the first discard ({{gyakuten}}). The useful ones between two {{ko}}: 4,000 is overturned by a 2-han tsumo or by a draw where one of you is {{noten}}; 8,000 by a mangan from anyone; 10,000 by a mangan tsumo; 12,000 by a mangan tsumo when the target is the {{oya}}. Check {{honba}}, {{kyoutaku}} and the tie-break rule.

Then let the need set the play. If an open hand or a {{dama}} already gets the place you want, take the speed: a leader holding [[55z]] pons the first one. Riichi only when the points are needed or the hand has no other yaku. Do not win a hand that leaves you where you are.

Prepare from South 2. Aim to enter oorasu within a mangan tsumo of the place above you and beyond one from the place below, even if that means taking 2,000-point wins on the way.`,
    when: `The last scheduled hand of the game.`,
    mistake: `Winning a hand that does not change your placement, or lowers it; riichi as the leader; ignoring sticks and honba.`,
    related: ['gyakuten', 'rasu-kaihi', 'agari-yame', 'sashikomi', 'dama'],
  },
  {
    id: 'gyakuten',
    jp: '逆転',
    romaji: 'gyakuten',
    en: 'overtaking in placement',
    category: 'score',
    short: `An overtake: passing another player in the placement, especially in the last hand.`,
    body: `What a {{ko}}'s win closes on a rival depends on how it is won. A tsumo closes the hand's value plus what the rival pays: a mangan tsumo closes 10,000 on a ko and 12,000 on the {{oya}}. A ron from a third player closes the hand's value, 8,000. A direct hit closes double, 16,000.

The small steps by tsumo, against a ko / against the oya: 1 han 30 fu 1,400 / 1,600; 2 han 2,500 / 3,000; 3 han 5,000 / 6,000; 4 han 9,900 / 11,800. Add 400 per {{honba}} by tsumo, 300 by ron, 600 by direct hit, and 1,000 for every stick on the table.

Then choose the route. If the points are guaranteed open or in {{dama}}, take the speed: when 1,000 is enough, pon the first [[5z]]. When you need 12,000, stay closed even with four han in sight. Rely on the random part of a riichi ({{uradora}}, {{ippatsu}}, tsumo) only when no guaranteed route exists.`,
    when: `{{oorasu}} or late in the South round: the gap to each neighbour, who is {{oya}}, honba and sticks.`,
    mistake: `Winning without enough points; forgetting that the {{oya}} pays double on your tsumo; overlooking the direct hit.`,
    related: ['oorasu', 'honba', 'kyoutaku', 'takame-yasume', 'rasu-kaihi'],
  },
  {
    id: 'rasu-kaihi',
    jp: 'ラス回避',
    romaji: 'rasu kaihi',
    en: 'avoiding last place',
    category: 'score',
    short: `Playing to avoid fourth place rather than to maximise points or to win the game.`,
    body: `Online ranking systems punish last place heavily. A Tenhou 7-dan scores +90 / +45 / 0 / -135 for first to fourth: the step from third to fourth is three times the step between the places above.

Under such rules a certain third beats a coin flip between second and fourth. Dealing in to the player in last is the most expensive {{houjuu}} there is. Players who are not last prefer {{dama}} and quick hands late in the game. And a third-place player just ahead of a last-place riichi in {{oorasu}} has to attack, since folding loses the place to a tsumo anyway.

A usable rule: when winning would not raise your placement but dealing in would lower it, play as if your hand were one han cheaper.

It does not apply in the East round with level scores, or under rules that mostly reward first place.`,
    when: `The rule set has a large last-place penalty, and the game is in the South round or someone is close to bankrupt.`,
    mistake: `Playing fourth-avoidance in East 1; a riichi for a placement you do not need that exposes you to fourth.`,
    related: ['oorasu', 'gyakuten', 'dama', 'sashikomi', 'oshihiki'],
  },
  {
    id: 'agari-yame',
    jp: '和了り止め',
    romaji: 'agari yame',
    en: 'dealer ends the game',
    category: 'score',
    short: `The rule that the game ends when the {{oorasu}} {{oya}} wins while in first place.`,
    body: `On Tenhou and Mahjong Soul it is automatic: if the {{oya}} of the last hand wins, or is tenpai at a draw, and is in the lead, the game is over. Under rules without it, a leading oya who wins has to play another hand.

It changes the last hand for both sides. As the leading oya with the rule on, any win ends the game, so the cheapest and fastest hand is the right one: pon the first [[5z]]. Without the rule, an oya far ahead may prefer not to win at all.

As a chaser, know which rule is in force before you decide how much time you have.`,
    when: `You are, or are chasing, the {{oya}} in the last hand.`,
    mistake: `Not knowing which rule is in force.`,
    related: ['oorasu', 'renchan', 'oya'],
  },
  {
    id: 'ryuukyoku',
    jp: '流局',
    romaji: 'ryuukyoku',
    en: 'drawn hand',
    category: 'score',
    short: `An exhaustive draw: the {{yama}} runs out and nobody has won.`,
    body: `About 15% of hands end this way; about 50% end by ron and 35% by tsumo. The {{noten}} players pay the tenpai players, the {{honba}} count rises, and the {{kyoutaku}} stay on the table.

Plan for it in the last row. That means one {{anzenpai}} kept for the final discards, a [[4z]] with two copies already out for instance, and knowing which call would make you tenpai ({{keiten}}).

In {{oorasu}} the draw payments alone can decide the placement: a gap of up to 4,000 disappears when one player is tenpai and the other is not.`,
    when: `The live wall is empty after the last discard.`,
    mistake: `Reaching the last few discards with no {{anzenpai}} and no plan for tenpai.`,
    related: ['noten', 'keiten', 'honba', 'renchan', 'yama'],
  },
  {
    id: 'noten',
    jp: 'ノーテン',
    romaji: 'noten',
    en: 'not tenpai',
    category: 'score',
    short: `Not {{tenpai}}; at {{ryuukyoku}} the noten players pay the tenpai players.`,
    body: `The payment is 3,000 points in total. One tenpai player receives 1,000 from each of the others; two receive 1,500 each from the two who are noten; three receive 1,000 each from the one who is not.

So being noten costs between 1,000 and 3,000, and the swing against a tenpai rival is up to 4,000. Break [[34p]] out of [[234m567m34p678s99s]] on the last turn and you pay instead of collecting. That is small next to a {{houjuu}}, which averages over 5,000 against a riichi. As a yardstick, a 1-in-7 chance of dealing into a mangan costs about 1,150 points, the same as one noten payment.`,
    when: `The hand ends in {{ryuukyoku}} and your {{shanten}} is 1 or more.`,
    mistake: `Dealing in on the last turns to avoid a 1,000-point payment; or the reverse, breaking up a tenpai that was safe to keep.`,
    related: ['tenpai', 'keiten', 'ryuukyoku'],
  },

  // table: table vocabulary
  {
    id: 'tsumo',
    jp: '自摸',
    romaji: 'tsumo',
    en: 'win by self-draw',
    category: 'table',
    short: `Winning on your own draw; all three opponents pay.`,
    body: `A closed tsumo adds {{yaku:menzen-tsumo}}, one han, so [[123m99m456p23479s]] with no yaku at all still wins by drawing the [[8s]]. {{furiten}} does not prevent it. About 41% of all wins are by tsumo; for riichi hands it is about half, for {{dama}} hands a quarter to a third.

Because everyone pays, a tsumo moves the placement more than a ron from a bystander: your rival pays too, and the {{oya}} pays double ({{gyakuten}}).

The word also means the draw itself and the tile drawn, as in {{tsumogiri}}.`,
    when: `The tile you draw completes the hand and the hand has a yaku.`,
    mistake: `Forgetting that an open hand with no yaku cannot win by tsumo either; forgetting the {{oya}}'s double share when counting a gap.`,
    related: ['ron', 'agari', 'menzen', 'gyakuten'],
  },
  {
    id: 'ron',
    jp: 'ロン',
    romaji: 'ron',
    en: 'win on a discard',
    category: 'table',
    short: `Winning on another player's discard; the discarder pays the whole hand.`,
    body: `About 59% of wins are by ron. A closed ron adds 10 {{fu}}. It is impossible while you are {{furiten}}, and passing one has a price: temporary furiten for a silent hand, permanent for a riichi hand.

A ron from the player you are chasing is a direct hit and swings twice the hand's value.

You need a yaku on the tile you claim. With [[78m]] in a {{yaku:tanyao}} hand, [[9m]] completes the shape but is not a win ({{atozuke}}).`,
    when: `An opponent discards a tile of your wait, the hand has a yaku with that tile, and you are not furiten.`,
    mistake: `Claiming a ron on the side of the wait that has no yaku; passing a winning tile while in riichi.`,
    related: ['tsumo', 'agari', 'furiten', 'houjuu'],
  },
  {
    id: 'agari',
    jp: '和了',
    romaji: 'agari',
    en: 'a win',
    category: 'table',
    short: `A win: a complete hand with at least one {{yaku}}, by {{ron}} or {{tsumo}}.`,
    body: `[[234m567m34p678s99s]] becomes an agari on [[2p]] or [[5p]]. Only one player wins a hand, double ron aside, so every win, however cheap, also takes the hand away from three others. A 1,000-point win that cancels someone's mangan tenpai is worth far more than 1,000.

The average strong player wins 21% of hands, for about 5,700 points each time. Put the other way round, you do not win about four hands in five, and what you do in those hands decides your results as much as the wins do.`,
    when: `You have the winning tile, a yaku, and (for ron) no {{furiten}}.`,
    mistake: `Playing every hand as if it were the one you are going to win.`,
    related: ['tsumo', 'ron', 'yaku', 'houjuu'],
  },
  {
    id: 'jun',
    jp: '巡目',
    romaji: 'junme',
    en: 'turn number',
    category: 'table',
    short: `The turn number within a hand, counted by your own discards.`,
    body: `A hand lasts at most 18 turns, and the {{kawa}} is laid out in three rows of six: turns 1-6, 7-12 and 13-18.

The landmarks: riichi declarations peak at turn 8 and wins at turn 10. By turn 8, 18% of hands are {{tenpai}} and 41% are {{iishanten}}; by turn 12, 36% are tenpai.

A default stance by row: in the first, build and look; in the second, when in doubt defend; in the third, defend, or secure {{keiten}}. This is why so many rules of thumb name a turn: the same [[5p]] is an ordinary discard at turn 4 and a real risk at turn 12.`,
    when: `Count your own discards.`,
    mistake: `Playing turn 12 like turn 4: fishing for upgrades and cutting dangerous tiles late.`,
    related: ['kawa', 'sakigiri', 'oshihiki', 'keiten'],
  },
  {
    id: 'kyoku',
    jp: '局',
    romaji: 'kyoku',
    en: 'one hand of play',
    category: 'table',
    short: `One hand of play, from the deal until a win or a draw.`,
    body: `A kyoku is named by the {{bakaze}}, its number within the round and the {{honba}} count: 東1局0本場 is East 1, no counters. The number moves on when the {{oya}} does not repeat.

A game with no repeats is eight kyoku; real games average about 10.6. That is all the time there is: for a leader, each kyoku that ends is a share of the others' chances gone.

Not to be confused with 場 ba, a whole wind round.`,
    when: `Always known from the table: {{bakaze}}, {{oya}} seat, honba.`,
    mistake: `Forgetting how few hands are left when weighing a slow, expensive plan against a fast, cheap one.`,
    related: ['oya', 'honba', 'renchan', 'oorasu'],
  },
  {
    id: 'kamicha',
    jp: '上家',
    romaji: 'kamicha',
    en: 'player on your left',
    category: 'table',
    short: `The player on your left, who plays just before you.`,
    body: `This is the only player you can {{chii}} from, so what they discard decides how fast your sequences fill.

The tile kamicha has just discarded is safe for you this turn against everyone: it is {{genbutsu}} against kamicha, and the other two let it pass a moment ago, which makes them {{furiten}} on it until their next turn. If kamicha throws [[6s]] and nobody reacts, your [[6s]] is safe right now. Against a player who is not in riichi, that safety lasts one turn only.

For reading open hands: tiles that the caller's own kamicha discards after the call, and that go uncalled, are tiles the caller did not need for a {{ryanmen}} or {{kanchan}}.`,
    when: `Fixed for the whole game: the seat to your left.`,
    mistake: `Forgetting that a tile passed this turn is safe for this turn only against players not in riichi.`,
    related: ['shimocha', 'toimen', 'chii', 'genbutsu'],
  },
  {
    id: 'shimocha',
    jp: '下家',
    romaji: 'shimocha',
    en: 'player on your right',
    category: 'table',
    short: `The player on your right, who plays just after you.`,
    body: `Shimocha is the only player who can {{chii}} your discards, so your middle tiles feed this hand more than any other. A [[4p]] thrown to a shimocha who has called twice in pinzu is a different discard from the same [[4p]] thrown past {{toimen}}. Holding such tiles back is {{shibori}}.

Your {{pon}} helps this player too: the turn passes from you to shimocha, and whoever sat between the discarder and you is skipped. When shimocha is the {{oya}} or the leader, that is a small reason to pon less.

If you will have to discard a tile shimocha is likely to call, discard it sooner rather than later.`,
    when: `Fixed for the whole game: the seat to your right.`,
    mistake: `Feeding shimocha's open hand middle tiles when your own hand is going nowhere.`,
    related: ['kamicha', 'toimen', 'shibori', 'chii'],
  },
  {
    id: 'toimen',
    jp: '対面',
    romaji: 'toimen',
    en: 'player opposite you',
    category: 'table',
    short: `The player sitting opposite you.`,
    body: `You can {{pon}} and {{ron}} from toimen but not {{chii}}, and toimen cannot chii from you. A [[4p]] that would feed {{shimocha}}'s sequences is only a pon risk to toimen.

A pon from toimen's discard skips {{kamicha}}'s turn.`,
    when: `Fixed for the whole game: the seat across the table.`,
    mistake: `Watching only the two neighbours you trade tiles with; toimen's riichi and toimen's open hand are just as real.`,
    related: ['kamicha', 'shimocha', 'pon'],
  },
  {
    id: 'yama',
    jp: '山',
    romaji: 'yama',
    en: 'the wall',
    category: 'table',
    short: `The wall: the tiles not yet drawn.`,
    body: `Of 136 tiles, 52 are dealt and 14 form the dead wall (王牌 wanpai, which holds the {{dora}} indicators and the replacement tiles for a {{kan}}). That leaves 70 draws, 17 or 18 for each player if nobody calls.

What matters about the wall is what is in it. A wait is only as good as the copies still there to be drawn, and those are fewer than the unseen copies, since some sit in other hands ({{yama-yomi}}). A [[23m]] whose [[14m]] are all in the yama is a different wait from the same shape with its tiles spread over three hands.

When the wall is empty the hand is a draw ({{ryuukyoku}}).`,
    when: `The number of tiles left tells you how many draws remain; a riichi needs at least four.`,
    mistake: `Treating every unseen tile as drawable.`,
    related: ['yama-yomi', 'ryuukyoku', 'kawa', 'ukeire'],
  },
  {
    id: 'kawa',
    jp: '河',
    romaji: 'kawa',
    en: 'the discard pile',
    category: 'table',
    short: `The river: a player's discards, laid out in order in rows of six.`,
    body: `Almost all defence is read from it. A player's kawa gives their {{genbutsu}} and {{suji}}; its early part gives {{sotogawa}}; whether each tile was {{tedashi}} or {{tsumogiri}} gives their progress.

A normal kawa runs from honors and terminals through 2s and 8s to the middle tiles. When it does not, ask why. A [[5p]] thrown before the honors, discards in pairs, middle tiles first and honors after: that is {{yaku:toitoi}}, {{yaku:chiitoitsu}}, {{yaku:chanta}} or a {{honitsu-plan}}, and against such a kawa suji cannot be trusted.

Your own kawa matters as well. It is what makes you {{furiten}}, and it is what the others are reading.`,
    when: `Before any defensive decision, and whenever a discard looks out of order.`,
    mistake: `Reading an irregular kawa with the rules for a normal one; settling on a single explanation and treating it as fact.`,
    related: ['genbutsu', 'tedashi', 'tsumogiri', 'yama', 'jun'],
  },
]
