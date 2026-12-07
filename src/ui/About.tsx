import type { ReactNode } from 'react'
import { Markup } from './Markup'

const SECTIONS: { title: string; text: string }[] = [
  {
    title: 'What gets graded',
    text: 'Every discard, every {{riichi}} decision, every {{kan}} and every answer to a {{pon}} or {{chii}} chance. The trainer works out the expected points of each legal move and compares yours with the best. Losing under about 30 points is “best”, under 110 “good”, under 320 an inaccuracy, under 850 a mistake, anything more a blunder.',
  },
  {
    title: 'How a move gets its number',
    text: 'Expected points = points you win − points you deal in, with three ingredients. Speed and value: the trainer looks ahead through every tile that improves the hand ({{ukeire}}), the best discard after each, and scores every {{tenpai}} it can reach with the real yaku rules. Danger: for each opponent it counts every wait they could still have, given what they discarded and what you can see; a tile is as dangerous as the share of those waits that win on it. That is why {{genbutsu}} comes out at zero and {{suji}} comes out low. Push or fold: pushing is worth the wins minus the deal-ins of every later tile; folding costs whatever your safest tiles cost. The move is graded on the better of the two.',
  },
  {
    title: 'Where the numbers come from',
    text: 'Deal-in rates by tile class, how often an open hand is tenpai by turn, what a riichi costs and how often it wins are taken from published statistics on Tenhou 鳳凰卓 games (nisi’s 鳳凰卓の基礎パラメータ series and koba::blog’s 牌の危険度表). The strategy vocabulary follows Daina Chiba’s Riichi Book 1 and the Riichi Nomi advanced-concepts material.',
  },
  {
    title: 'How it is checked',
    text: 'Playing its own first choice against the three computer players for 1,008 whole hanchan, the evaluator finished 2.24 on average (2.50 is break-even), first 34% of the time and last 18%. Its forecasts are checked too: over 3,080 hands, on the decisions where it pressed on it forecast a win 16.9% of the time and won 16.5%. The computer players are simple, so this shows the advice is sound, not that it is expert.',
  },
  {
    title: 'What it does not see',
    text: 'It weighs the final order only from South 3; earlier hands are played for points. It reads discards for {{suji}}, {{kabe}}, early discards and flush hands, but not finer tells such as {{tedashi}} order. The opponents are deliberately ordinary club players, not experts. Treat a close call as a close call: two moves within a hundred points are both fine.',
  },
  {
    title: 'The rules at this table',
    text: 'Four players, ありあり: {{kuitan}} and {{atozuke}} allowed, one {{akadora}} per suit, {{ippatsu}} and {{uradora}}, more than one player may {{ron}}. No abortive draws. Single hands are dealt fresh at 25,000 points with a random {{oya}}; a hanchan runs East 1 to South 4 with {{renchan}} and {{honba}}, and ends early if someone falls below zero.',
  },
]

export function About(): ReactNode {
  return (
    <div className="page page-narrow">
      <div className="page-head">
        <h2>How it works</h2>
      </div>
      {SECTIONS.map((s) => (
        <section className="group" key={s.title}>
          <h3>{s.title}</h3>
          <p>
            <Markup text={s.text} />
          </p>
        </section>
      ))}
    </div>
  )
}
