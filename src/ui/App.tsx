import { type ReactNode, useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import { About } from './About'
import { Coach } from './Coach'
import { UiContext } from './context'
import { Game, type Settings } from './game'
import { Learn, TermPanel } from './Glossary'
import { Progress } from './Progress'
import { TableView } from './TableView'

type Tab = 'play' | 'learn' | 'progress' | 'about'

function SettingsPanel({ game, onClose }: { game: Game; onClose: () => void }): ReactNode {
  const s = game.settings
  const set = (patch: Partial<Settings>) => () => game.setSettings(patch)
  return (
    <div className="popover" role="dialog" aria-label="Settings">
      <div className="popover-row">
        <span>Speed</span>
        <div className="seg">
          {(['slow', 'normal', 'fast'] as const).map((v) => (
            <button type="button" key={v} className={s.speed === v ? 'seg-on' : ''} onClick={set({ speed: v })}>
              {v}
            </button>
          ))}
        </div>
      </div>
      <div className="popover-row">
        <span>Stop me before</span>
        <div className="seg">
          {(
            [
              ['inaccuracy', 'inaccuracies'],
              ['mistake', 'mistakes'],
              ['never', 'nothing'],
            ] as const
          ).map(([v, label]) => (
            <button type="button" key={v} className={s.pauseOn === v ? 'seg-on' : ''} onClick={set({ pauseOn: v })}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <label className="popover-row">
        <span>Show the other hands</span>
        <input type="checkbox" checked={s.peek} onChange={(e) => game.setSettings({ peek: e.target.checked })} />
      </label>
      <label className="popover-row">
        <span>Numerals on 萬子 manzu</span>
        <input type="checkbox" checked={s.numbers} onChange={(e) => game.setSettings({ numbers: e.target.checked })} />
      </label>
      <button type="button" className="btn btn-quiet" onClick={onClose}>
        Done
      </button>
    </div>
  )
}

/** One table for the life of the page (created here, not in a hook, so StrictMode cannot start two). */
const game = new Game()
if (import.meta.env.DEV) (window as unknown as { naze: Game }).naze = game

export function App(): ReactNode {
  useSyncExternalStore(game.subscribe, game.getVersion)
  const [tab, setTab] = useState<Tab>('play')
  const [terms, setTerms] = useState<string[]>([])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const openTerm = useCallback((id: string) => setTerms((t) => (t[t.length - 1] === id ? t : [...t, id])), [])
  const ui = useMemo(() => ({ openTerm, numbers: game.settings.numbers }), [openTerm, game.settings.numbers])
  const current = terms[terms.length - 1]
  return (
    <UiContext.Provider value={ui}>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <span className="brand-jp" lang="ja">
              何故
            </span>
            <span className="brand-name">naze</span>
            <span className="brand-tag">riichi trainer that tells you why</span>
          </div>
          <nav className="tabs">
            {(
              [
                ['play', 'Play'],
                ['learn', 'Concepts'],
                ['progress', 'Progress'],
                ['about', 'How it works'],
              ] as const
            ).map(([id, label]) => (
              <button type="button" key={id} className={tab === id ? 'tab tab-on' : 'tab'} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </nav>
          <div className="topbar-right">
            {tab === 'play' && (
              <button type="button" className="btn btn-quiet" onClick={() => (game.match ? game.startHanchan() : game.nextHand())}>
                {game.match ? 'New hanchan' : 'New hand'}
              </button>
            )}
            <button type="button" className="btn btn-quiet" onClick={() => setSettingsOpen((o) => !o)} aria-expanded={settingsOpen}>
              Settings
            </button>
            {settingsOpen && <SettingsPanel game={game} onClose={() => setSettingsOpen(false)} />}
          </div>
        </header>
        {tab === 'play' && (
          <main className="play">
            <TableView game={game} />
            <Coach game={game} />
          </main>
        )}
        {tab === 'learn' && <Learn game={game} openTerm={openTerm} />}
        {tab === 'progress' && <Progress game={game} />}
        {tab === 'about' && <About />}
        {current && (
          <>
            <div className="scrim" onClick={() => setTerms([])} />
            <TermPanel id={current} canGoBack={terms.length > 1} onBack={() => setTerms((t) => t.slice(0, -1))} onClose={() => setTerms([])} />
          </>
        )}
      </div>
    </UiContext.Provider>
  )
}
