import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { ArrowUpRight, Gamepad2, Grid2X2, Layers3, MemoryStick, Play, Puzzle, RefreshCw, Rocket, X } from 'lucide-react';
import Layout from '@/components/Layout';

type ActiveGame = 'flappy' | 'doodle' | null;
type CatalogGame = { id: string; name: string; subtitle: string; Icon: typeof Gamepad2; color: string; available: boolean; open?: () => void };

export default function GamePage() {
  const [activeGame, setActiveGame] = useState<ActiveGame>(null);
  useEffect(() => {
    if (!activeGame) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setActiveGame(null); };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', closeOnEscape);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', closeOnEscape); };
  }, [activeGame]);

  const games: CatalogGame[] = [
    { id: 'doodle', name: 'Doodle Jump', subtitle: 'Bounce higher. Beat your best.', Icon: Layers3, color: 'doodle', available: true, open: () => setActiveGame('doodle') },
    { id: 'stack', name: 'Stack Jump', subtitle: 'Time each jump to the top.', Icon: Grid2X2, color: 'stack', available: false },
    { id: 'flappy', name: 'Flappy Spaceship', subtitle: 'Navigate the stars, one tap at a time.', Icon: Rocket, color: 'space', available: true, open: () => setActiveGame('flappy') },
    { id: '2048', name: '2048', subtitle: 'Combine tiles. Reach the goal.', Icon: Puzzle, color: 'tiles', available: false },
    { id: 'snake', name: 'Snake', subtitle: 'A classic, reimagined.', Icon: RefreshCw, color: 'snake', available: false },
    { id: 'memory', name: 'Memory Match', subtitle: 'Find the matching pairs.', Icon: MemoryStick, color: 'memory', available: false },
  ];
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, open?: () => void) => {
    if (open && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); open(); }
  };
  const gameTitle = activeGame === 'doodle' ? 'Doodle Jump' : 'Flappy Spaceship';
  const gameSrc = activeGame === 'doodle' ? '/games/doodle-jump.html' : '/games/flappy-spaceship.html';

  return <Layout>
    <main className="ad2cash-screen ad2cash-games">
      <header className="ad2cash-page-heading"><p className="ad2cash-eyebrow">ARCADE</p><h1>Games</h1><p>Play a little. Collect a little.</p></header>
      <section className="ad2cash-game-catalog" aria-label="Game catalog">
        <div className="ad2cash-section-heading"><h2>All games</h2><span className="ad2cash-section-caption">2 available · 4 coming soon</span></div>
        <div className="ad2cash-game-grid">
          {games.map(({ id, name, subtitle, Icon, color, available, open }) => <button key={id} type="button" className={`ad2cash-game-card game-${color}`} disabled={!available} onClick={open} onKeyDown={(event) => handleKeyDown(event, open)} aria-label={available ? `Play ${name}` : `${name}, coming soon`}>
            <span className="ad2cash-game-art"><span className="ad2cash-game-art-orbit" /><Icon size={29} strokeWidth={1.65} /></span>
            <span className="ad2cash-game-title">{name}</span><span className="ad2cash-game-description">{subtitle}</span>
            <span className="ad2cash-game-stats"><span>Best score <strong>—</strong></span><span>Rewards <strong>{available ? 'Available' : 'Soon'}</strong></span></span>
            <span className="ad2cash-game-meta"><span>{available ? 'Ready to play' : 'Coming soon'}</span>{available ? <span className="ad2cash-game-play"><Play size={12} fill="currentColor" /> Play</span> : <span className="ad2cash-game-soon">Soon</span>}</span>
          </button>)}
        </div>
      </section>
      {activeGame && <div role="dialog" aria-modal="true" aria-label={gameTitle} className="game-modal fixed inset-0 z-[10000] bg-[#11131f]">
        <iframe title={gameTitle} src={gameSrc} allow="fullscreen" className="absolute inset-0 h-full w-full border-0 bg-[#11131f]" />
        <button type="button" onClick={() => setActiveGame(null)} aria-label="Back to games" title="Back to games" className="game-back-button absolute bottom-[calc(env(safe-area-inset-bottom,0px)+46px)] right-3 z-10 flex h-10 items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 px-3 text-xs font-bold text-white shadow-lg backdrop-blur-md"><X size={16} aria-hidden="true" /><span>Back</span></button>
      </div>}
    </main>
  </Layout>;
}
