import type { ReactNode } from 'react'
import type { GradeId } from '../ai/params'
import { getTerm } from '../content'
import { GRADE_LABEL } from './Coach'
import type { Game } from './game'
import { TermLink } from './Markup'

const ORDER: GradeId[] = ['best', 'good', 'inaccuracy', 'mistake', 'blunder']

export function Progress({ game }: { game: Game }): ReactNode {
  const s = game.stats
  const total = Math.max(1, s.decisions)
  const leaks = Object.entries(s.concepts)
    .filter(([id]) => getTerm(id) && !id.startsWith('yaku:'))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
  return (
    <div className="page">
      <div className="page-head">
        <h2>Progress</h2>
      </div>
      {s.decisions === 0 ? (
        <p className="muted">Play a few hands and your results will collect here.</p>
      ) : (
        <>
          <div className="stat-row">
            <div className="stat">
              <span className="stat-value">{s.hands}</span>
              <span className="stat-label">hands</span>
            </div>
            <div className="stat">
              <span className="stat-value">{s.decisions}</span>
              <span className="stat-label">graded decisions</span>
            </div>
            <div className="stat">
              <span className="stat-value">{Math.round((100 * (s.byGrade.best + s.byGrade.good)) / total)}%</span>
              <span className="stat-label">best or good</span>
            </div>
            <div className="stat">
              <span className="stat-value">{Math.round(s.lost / total)}</span>
              <span className="stat-label">points given up per decision</span>
            </div>
            <div className="stat">
              <span className="stat-value">{Math.round((100 * s.wins) / Math.max(1, s.hands))}%</span>
              <span className="stat-label">
                <TermLink id="agari" /> rate
              </span>
            </div>
            <div className="stat">
              <span className="stat-value">{Math.round((100 * s.dealIns) / Math.max(1, s.hands))}%</span>
              <span className="stat-label">
                <TermLink id="houjuu" /> rate
              </span>
            </div>
          </div>
          <section className="group">
            <h3>How your decisions graded</h3>
            <div className="grade-bar" role="img" aria-label={ORDER.map((g) => `${GRADE_LABEL[g]} ${s.byGrade[g]}`).join(', ')}>
              {ORDER.map((g) =>
                s.byGrade[g] > 0 ? <span key={g} className={`grade-seg badge-${g}`} style={{ flexGrow: s.byGrade[g] }} title={`${GRADE_LABEL[g]}: ${s.byGrade[g]}`} /> : null,
              )}
            </div>
            <div className="grade-legend">
              {ORDER.map((g) => (
                <span key={g}>
                  <span className={`dot badge-${g}`} /> {GRADE_LABEL[g]} {s.byGrade[g]}
                </span>
              ))}
            </div>
            <p className="muted">
              For comparison: strong players average roughly a 21% win rate and a 12% deal-in rate per hand (Tenhou 鳳凰卓).
            </p>
          </section>
          <section className="group">
            <h3>Where the points go</h3>
            {leaks.length === 0 ? (
              <p className="muted">No slips yet.</p>
            ) : (
              <>
                <p className="muted">Each time a move graded worse than good, the concepts in its explanation are counted here.</p>
                <ul className="leaks">
                  {leaks.map(([id, n]) => (
                    <li key={id}>
                      <TermLink id={id} />
                      <span className="leak-bar">
                        <span style={{ width: `${(100 * n) / leaks[0][1]}%` }} />
                      </span>
                      <span className="leak-n">{n}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              if (window.confirm('Clear all recorded results?')) game.resetStats()
            }}
          >
            Reset progress
          </button>
        </>
      )}
    </div>
  )
}
