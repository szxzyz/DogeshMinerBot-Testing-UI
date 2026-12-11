import { useEffect, useMemo, useState } from "react";
import { Brain, Calculator, RotateCcw, Sparkles, Puzzle } from "lucide-react";

type GameId = "flip" | "slide" | "calculate";

const games: { id: GameId; name: string; tagline: string; icon: typeof Brain; accent: string }[] = [
  { id: "flip", name: "Flip Sense", tagline: "Match the hidden pairs", icon: Brain, accent: "#a78bfa" },
  { id: "slide", name: "Sliding Sense", tagline: "Put the numbers in order", icon: Puzzle, accent: "#38d9c8" },
  { id: "calculate", name: "Calculate Fast", tagline: "Solve as many as you can", icon: Calculator, accent: "#ffb454" },
];

const symbols = ["☀", "◆", "●", "✿", "▲", "☾", "✦", "♥"];
const shuffle = <T,>(values: T[]) => [...values].sort(() => Math.random() - 0.5);
const newDeck = () => shuffle([...symbols, ...symbols].map((symbol, index) => ({ id: `${symbol}-${index}`, symbol })));

function FlipSense() {
  const [deck, setDeck] = useState(newDeck);
  const [open, setOpen] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    if (open.length !== 2) return;
    setMoves((n) => n + 1);
    const [first, second] = open.map((id) => deck.find((card) => card.id === id));
    if (first?.symbol === second?.symbol) {
      setMatched((current) => [...current, ...open]);
      setOpen([]);
      return;
    }
    setLocked(true);
    const timer = window.setTimeout(() => { setOpen([]); setLocked(false); }, 700);
    return () => window.clearTimeout(timer);
  }, [open, deck]);

  const restart = () => { setDeck(newDeck()); setOpen([]); setMatched([]); setMoves(0); setLocked(false); };
  const done = matched.length === deck.length;
  return <>
    <GameStats items={[["Moves", String(moves)], ["Pairs", `${matched.length / 2}/8`]]} />
    <div className="mini-memory-grid">
      {deck.map((card) => {
        const revealed = open.includes(card.id) || matched.includes(card.id);
        return <button key={card.id} type="button" aria-label={revealed ? `Card ${card.symbol}` : "Reveal card"} aria-pressed={revealed} disabled={locked || matched.includes(card.id) || open.includes(card.id)} onClick={() => setOpen((current) => [...current, card.id])} className={`mini-memory-card${revealed ? " is-revealed" : ""}${matched.includes(card.id) ? " is-matched" : ""}`}>
          <span>{revealed ? card.symbol : "?"}</span>
        </button>;
      })}
    </div>
    {done && <p className="mini-success"><Sparkles size={15} /> All pairs found in {moves} moves!</p>}
    <GameAction onClick={restart} label="New game" />
  </>;
}

const solvedBoard = [1, 2, 3, 4, 5, 6, 7, 8, 0];
function createPuzzle() {
  let board = [...solvedBoard];
  let blank = 8;
  let previous = -1;
  for (let step = 0; step < 120; step++) {
    const neighbors = [blank - 3, blank + 3, ...(blank % 3 ? [blank - 1] : []), ...(blank % 3 < 2 ? [blank + 1] : [])]
      .filter((index) => index >= 0 && index < 9 && index !== previous);
    const next = neighbors[Math.floor(Math.random() * neighbors.length)];
    [board[blank], board[next]] = [board[next], board[blank]];
    previous = blank;
    blank = next;
  }
  return board;
}
function SlidingSense() {
  const [board, setBoard] = useState(createPuzzle);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const solved = board.every((value, index) => value === solvedBoard[index]);
  useEffect(() => {
    if (solved) return;
    const timer = window.setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => window.clearInterval(timer);
  }, [solved]);
  const move = (index: number) => {
    const blank = board.indexOf(0);
    const adjacent = Math.abs(index - blank) === 3 || (Math.floor(index / 3) === Math.floor(blank / 3) && Math.abs(index - blank) === 1);
    if (!adjacent || solved) return;
    setBoard((current) => { const next = [...current]; [next[index], next[blank]] = [next[blank], next[index]]; return next; });
    setMoves((n) => n + 1);
  };
  const restart = () => { setBoard(createPuzzle()); setMoves(0); setSeconds(0); };
  return <>
    <GameStats items={[["Moves", String(moves)], ["Time", `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`]]} />
    <div className="mini-slide-grid" role="group" aria-label="Number sliding puzzle">
      {board.map((value, index) => <button key={index} type="button" aria-label={value ? `Move tile ${value}` : "Empty space"} disabled={!value || solved} onClick={() => move(index)} className={`mini-slide-tile${value ? "" : " is-empty"}`}>{value || ""}</button>)}
    </div>
    {solved && <p className="mini-success"><Sparkles size={15} /> Puzzle solved in {moves} moves!</p>}
    <GameAction onClick={restart} label="Shuffle puzzle" />
  </>;
}

type Question = { text: string; answer: number };
function makeQuestion(): Question {
  const kind = Math.floor(Math.random() * 3);
  if (kind === 0) { const a = 10 + Math.floor(Math.random() * 40); const b = 10 + Math.floor(Math.random() * 40); return { text: `${a} + ${b}`, answer: a + b }; }
  if (kind === 1) { const a = 20 + Math.floor(Math.random() * 50); const b = 5 + Math.floor(Math.random() * Math.min(25, a - 4)); return { text: `${a} − ${b}`, answer: a - b }; }
  const a = 2 + Math.floor(Math.random() * 11); const b = 2 + Math.floor(Math.random() * 11); return { text: `${a} × ${b}`, answer: a * b };
}
function CalculateFast() {
  const [question, setQuestion] = useState(makeQuestion);
  const [answer, setAnswer] = useState("");
  const [score, setScore] = useState(0);
  const [seconds, setSeconds] = useState(30);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setSeconds((n) => {
      if (n <= 1) { window.clearInterval(timer); setPlaying(false); setFinished(true); return 0; }
      return n - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [playing]);
  const start = () => { setScore(0); setSeconds(30); setAnswer(""); setQuestion(makeQuestion()); setFinished(false); setPlaying(true); };
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!playing || answer.trim() === "") return;
    if (Number(answer) === question.answer) setScore((n) => n + 1);
    setQuestion(makeQuestion());
    setAnswer("");
  };
  return <>
    <GameStats items={[["Score", String(score)], ["Time left", `${seconds}s`]]} />
    <div className="mini-calc-box">
      <div className="mini-equation" aria-live="polite">{playing ? question.text : finished ? "Time’s up!" : "Ready?"}<span>{playing ? " = ?" : ""}</span></div>
      {playing ? <form className="mini-answer-form" onSubmit={submit}>
        <label className="mini-sr-only" htmlFor="mini-calc-answer">Your answer</label>
        <input id="mini-calc-answer" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Answer" autoFocus />
        <button type="submit" disabled={!answer.trim()}>Go</button>
      </form> : <button type="button" className="mini-primary-button" onClick={start}>{finished ? "Play again" : "Start 30-second round"}</button>}
    </div>
    {finished && <p className="mini-success"><Sparkles size={15} /> You solved {score} {score === 1 ? "question" : "questions"}!</p>}
  </>;
}

function GameStats({ items }: { items: [string, string][] }) {
  return <div className="mini-stats">{items.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>;
}
function GameAction({ onClick, label }: { onClick: () => void; label: string }) {
  return <button type="button" className="mini-secondary-button" onClick={onClick}><RotateCcw size={14} /> {label}</button>;
}

const gameContent: Record<GameId, () => JSX.Element> = { flip: FlipSense, slide: SlidingSense, calculate: CalculateFast };

export default function MiniGamesSection() {
  const [active, setActive] = useState<GameId>("flip");
  const selected = useMemo(() => games.find((game) => game.id === active)!, [active]);
  const Game = gameContent[active];
  return <section className="mini-games-section" aria-label="Mini games">
    <style>{`
      .mini-games-section{--game-accent:${selected.accent};margin:16px 0 22px;color:#f7f5ff}
      .mini-games-title{margin:0 2px 12px;font-size:20px;line-height:1.2;font-weight:900;letter-spacing:-.035em}
      .mini-games-subtitle{margin:4px 2px 14px;color:rgba(235,232,242,.58);font-size:12px;line-height:1.45}
      .mini-game-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-bottom:10px}
      .mini-game-tab{min-height:60px;padding:9px 5px;border:1px solid rgba(255,255,255,.08);border-radius:15px;background:#111117;color:#9996a7;text-align:left;cursor:pointer;transition:background .16s,border-color .16s,transform .16s}
      .mini-game-tab:hover{transform:translateY(-1px)}.mini-game-tab[aria-selected=true]{color:#fff;border-color:color-mix(in srgb,var(--game-accent),transparent 50%);background:color-mix(in srgb,var(--game-accent),#111117 88%)}
      .mini-game-tab-title{display:flex;align-items:center;gap:5px;font-size:clamp(10px,3vw,12px);font-weight:850;white-space:nowrap}.mini-game-tab small{display:block;margin:4px 0 0 20px;font-size:9px;line-height:1.2;color:rgba(235,232,242,.52);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .mini-game-panel{padding:15px;border:1px solid rgba(255,255,255,.08);border-radius:22px;background:linear-gradient(145deg,#17161e,#101015 70%);box-shadow:0 14px 36px rgba(0,0,0,.2)}
      .mini-game-heading{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:0 0 12px}.mini-game-heading h3{margin:0;font-size:16px;font-weight:900;letter-spacing:-.025em}.mini-game-heading span{color:var(--game-accent);font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.1em}
      .mini-stats{display:flex;gap:8px;margin-bottom:11px}.mini-stats>div{flex:1;display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border:1px solid rgba(255,255,255,.06);border-radius:12px;background:rgba(255,255,255,.035)}.mini-stats span{color:rgba(235,232,242,.56);font-size:11px}.mini-stats strong{font-family:ui-monospace,monospace;font-size:13px;color:#fff}
      .mini-memory-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}.mini-memory-card{aspect-ratio:1;border:1px solid rgba(255,255,255,.08);border-radius:13px;background:linear-gradient(140deg,#272238,#1b1925);color:#b7aaff;font-size:clamp(22px,7vw,31px);font-weight:800;cursor:pointer;transition:transform .15s,background .15s}.mini-memory-card:not(:disabled):active{transform:scale(.94)}.mini-memory-card.is-revealed{background:#262231;color:#fff}.mini-memory-card.is-matched{background:color-mix(in srgb,var(--game-accent),#13131a 82%);border-color:color-mix(in srgb,var(--game-accent),transparent 48%);color:var(--game-accent)}
      .mini-slide-grid{width:min(100%,290px);margin:0 auto 12px;display:grid;grid-template-columns:repeat(3,1fr);gap:7px}.mini-slide-tile{aspect-ratio:1;border:1px solid color-mix(in srgb,var(--game-accent),transparent 70%);border-radius:16px;background:color-mix(in srgb,var(--game-accent),#14141b 87%);color:#fff;font-size:25px;font-weight:900;cursor:pointer;box-shadow:inset 0 1px rgba(255,255,255,.08);transition:transform .12s}.mini-slide-tile:not(:disabled):active{transform:scale(.95)}.mini-slide-tile.is-empty{background:rgba(255,255,255,.025);border-style:dashed;box-shadow:none}
      .mini-calc-box{min-height:155px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:18px;border:1px solid rgba(255,255,255,.06);border-radius:18px;background:radial-gradient(ellipse at 50% 0%,color-mix(in srgb,var(--game-accent),transparent 90%),transparent 65%),rgba(255,255,255,.02)}.mini-equation{font-size:clamp(34px,10vw,46px);font-weight:950;letter-spacing:-.045em;font-variant-numeric:tabular-nums}.mini-equation span{color:var(--game-accent)}
      .mini-answer-form{display:flex;width:100%;max-width:280px;gap:8px}.mini-answer-form input{min-width:0;flex:1;padding:11px 12px;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:#0e0e14;color:#fff;font-size:16px;outline:none}.mini-answer-form input:focus{border-color:var(--game-accent)}.mini-answer-form button,.mini-primary-button{border:0;border-radius:12px;padding:0 18px;background:var(--game-accent);color:#14121a;font-weight:900;cursor:pointer}.mini-answer-form button:disabled{opacity:.45}.mini-primary-button{min-height:42px;font-size:13px}.mini-secondary-button{display:flex;align-items:center;justify-content:center;gap:6px;margin:12px auto 0;padding:8px 13px;border:1px solid rgba(255,255,255,.09);border-radius:11px;background:rgba(255,255,255,.04);color:#dedbe6;font-size:11px;font-weight:750;cursor:pointer}.mini-success{display:flex;align-items:center;justify-content:center;gap:6px;margin:10px 0 0;color:var(--game-accent);font-size:12px;font-weight:750;text-align:center}.mini-sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
      @media(max-width:370px){.mini-game-tab{padding:8px 4px}.mini-game-tab-title{gap:3px;font-size:10px}.mini-game-tab-title svg{width:13px;height:13px}.mini-game-tab small{margin-left:16px;font-size:8px}.mini-game-panel{padding:12px}}
    `}</style>
    <h2 className="mini-games-title">Mini games</h2>
    <p className="mini-games-subtitle">Pick a challenge and play right here. No downloads needed.</p>
    <div className="mini-game-tabs" role="tablist" aria-label="Choose a mini game">
      {games.map(({ id, name, tagline, icon: Icon }) => <button key={id} type="button" role="tab" aria-selected={active === id} className="mini-game-tab" onClick={() => setActive(id)}>
        <span className="mini-game-tab-title"><Icon size={15} />{name}</span><small>{tagline}</small>
      </button>)}
    </div>
    <section className="mini-game-panel" role="tabpanel" aria-label={selected.name}>
      <div className="mini-game-heading"><h3>{selected.name}</h3><span>Play now</span></div>
      <Game />
    </section>
  </section>;
}
