import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Brain, Calculator, Check, ChevronRight, Clock3, Grid2X2, LoaderCircle, Play, RotateCcw, Sparkles, Timer, Tv, X } from "lucide-react";
import { useLocation, useRoute } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAdSession } from "@/hooks/useAdSession";
import { useAdFlow } from "@/hooks/useAdFlow";
import { cancelRegisteredAdSession, postWithAdVerification } from "@/lib/adRewardClaim";
import { showNotification } from "@/components/AppNotification";

type GameId = "flip-sense" | "sliding-sense" | "calculate-fast";
type GameInfo = { id: GameId; title: string; subtitle: string; icon: typeof Brain; accent: string; tint: string };
const INFO: Record<GameId, GameInfo> = {
  "flip-sense": { id: "flip-sense", title: "Flip Sense", subtitle: "Remember the symbols and match every pair.", icon: Brain, accent: "#7FB3DD", tint: "rgba(143,105,255,.17)" },
  "sliding-sense": { id: "sliding-sense", title: "Sliding Sense", subtitle: "Slide the tiles into the right order.", icon: Grid2X2, accent: "#55A8E8", tint: "rgba(34,211,197,.15)" },
  "calculate-fast": { id: "calculate-fast", title: "Calculate Fast", subtitle: "Answer as many sums as you can in one minute.", icon: Calculator, accent: "#E9B64D", tint: "rgba(251,169,66,.15)" },
};
type Run = { sessionId: string; gameId: GameId; challenge: any; startedAt: string; remaining: number; durationSeconds: number };
type Status = { played: number; dailyLimit: number; remaining: number; rewardUsd: string };
const solved = [1, 2, 3, 4, 5, 6, 7, 8, 0];

export default function ArcadeGame() {
  const [, params] = useRoute("/game/:slug");
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const gameId = (params?.slug || "") as GameId;
  const info = INFO[gameId];
  const Icon = info?.icon || Brain;
  const { data: daily } = useQuery<Status>({
    queryKey: ["/api/mini-games/status"],
    queryFn: async () => { const res = await apiRequest("GET", "/api/mini-games/status"); if (!res.ok) throw new Error("Status unavailable"); return res.json(); },
  });
  const { startSession: startAdSession, endSession: endAdSession, cancelSession: cancelAdSession, waitForForeground } = useAdSession();
  const { showMonetagAd } = useAdFlow();
  const [run, setRun] = useState<Run | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [starting, setStarting] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [claimed, setClaimed] = useState(false);
  const [doubled, setDoubled] = useState(false);
  const [error, setError] = useState("");
  const [openCards, setOpenCards] = useState<number[]>([]);
  const [matchedCards, setMatchedCards] = useState<number[]>([]);
  const [board, setBoard] = useState<number[]>([]);
  const [moves, setMoves] = useState<number[]>([]);
  const [answers, setAnswers] = useState<number[]>([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [answerPending, setAnswerPending] = useState(false);
  const [score, setScore] = useState(0);
  const [answerFeedback, setAnswerFeedback] = useState("");
  const completionStarted = useRef(false);
  const flipsRef = useRef<number[]>([]);
  const movesRef = useRef<number[]>([]);
  const answersRef = useRef<number[]>([]);
  const openRef = useRef<number[]>([]);
  const matchedRef = useRef<number[]>([]);
  const finishRef = useRef<() => void>(() => undefined);
  const deckRef = useRef<string[]>([]);

  useEffect(() => {
    if (!run || !playing) return;
    const durationMs = (Number(run.durationSeconds) > 0 ? Number(run.durationSeconds) : 60) * 1000;
    const startedAtMs = Date.parse(run.startedAt);
    const deadline = Number.isFinite(startedAtMs) ? startedAtMs + durationMs : Date.now() + durationMs;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        setPlaying(false);
        if (gameId === "calculate-fast") finishRef.current();
        else {
          // Unsolved puzzle rounds cannot be completed for a reward. Clear the
          // expired run so the player can immediately start another round.
          setRun(null);
          setError("Time ran out. Start another round to try again.");
        }
      }
    };
    tick();
    const timer = window.setInterval(tick, 200);
    return () => window.clearInterval(timer);
  }, [run?.sessionId, run?.startedAt, run?.durationSeconds, playing, gameId]);

  const finishRound = async (events: Record<string, number[]>) => {
    if (!run || completionStarted.current) return;
    completionStarted.current = true;
    setPlaying(false);
    setBusy(true);
    setError("");
    try {
      const response = await apiRequest("POST", "/api/mini-games/complete", { sessionId: run.sessionId, events });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || "Round could not be verified. Try another round.");
      setCompleted(true);
      void queryClient.invalidateQueries({ queryKey: ["/api/mini-games/status"] });
    } catch (e: any) {
      completionStarted.current = false;
      setError(e?.message || "Round could not be verified.");
    } finally { setBusy(false); }
  };
  finishRef.current = () => {
    if (gameId === "calculate-fast") void finishRound({});
    else if (gameId === "flip-sense") void finishRound({ flips: flipsRef.current });
    else void finishRound({ moves: movesRef.current });
  };

  const startRound = async () => {
    if (!info || starting || (daily?.remaining ?? 5) <= 0) return;
    setStarting(true); setError("");
    try {
      const response = await apiRequest("POST", "/api/mini-games/start", { gameId });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.sessionId) throw new Error(result.error || "Could not start this round.");
      const active: Run = result;
      setRun(active); setSecondsLeft(60); setPlaying(true); setCompleted(false); setClaimed(false); setDoubled(false);
      setOpenCards([]); setMatchedCards([]); setMoves([]); setAnswers([]); setQuestionIndex(0); setAnswer("");
      setScore(0); setAnswerFeedback(""); setAnswerPending(false);
      completionStarted.current = false; flipsRef.current = []; movesRef.current = []; answersRef.current = [];
      openRef.current = []; matchedRef.current = [];
      deckRef.current = active.challenge.deck || [];
      setBoard(active.challenge.board || []);
      void queryClient.invalidateQueries({ queryKey: ["/api/mini-games/status"] });
    } catch (e: any) { setError(e?.message || "Could not start this round."); }
    finally { setStarting(false); }
  };

  const chooseCard = (index: number) => {
    if (!playing || openRef.current.length >= 2 || openRef.current.includes(index) || matchedRef.current.includes(index)) return;
    flipsRef.current = [...flipsRef.current, index];
    const nextOpen = [...openRef.current, index]; openRef.current = nextOpen; setOpenCards(nextOpen);
    if (nextOpen.length < 2) return;
    const [first, second] = nextOpen;
    if (deckRef.current[first] === deckRef.current[second]) {
      const nextMatched = [...matchedRef.current, first, second];
      matchedRef.current = nextMatched; setMatchedCards(nextMatched); openRef.current = []; setOpenCards([]);
      if (nextMatched.length === 16) finishRef.current();
    } else {
      window.setTimeout(() => { openRef.current = []; setOpenCards([]); }, 650);
    }
  };
  const moveTile = (index: number) => {
    if (!playing || board[index] === 0) return;
    const blank = board.indexOf(0);
    const adjacent = Math.abs(index - blank) === 3 || (Math.floor(index / 3) === Math.floor(blank / 3) && Math.abs(index - blank) === 1);
    if (!adjacent) return;
    const next = [...board]; [next[index], next[blank]] = [next[blank], next[index]];
    movesRef.current = [...movesRef.current, index]; setMoves(movesRef.current); setBoard(next);
    if (next.every((value, i) => value === solved[i])) finishRef.current();
  };
  const submitAnswer = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!playing || answerPending || !answer.trim() || answersRef.current.length >= 60 || !run) return;
    setAnswerPending(true); setAnswerFeedback("");
    try {
      const response = await apiRequest("POST", "/api/mini-games/answer", { sessionId: run.sessionId, answer: Number(answer) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not check that answer");
      const next = [...answersRef.current, Number(answer)]; answersRef.current = next; setAnswers(next);
      setQuestionIndex(result.nextQuestionIndex); setScore(result.score); setAnswer("");
      setAnswerFeedback(result.correct ? "Correct" : "Not quite");
      window.setTimeout(() => setAnswerFeedback(""), 650);
    } catch (e: any) { setError(e?.message || "Could not check that answer"); }
    finally { setAnswerPending(false); }
  };

  const claimBase = async () => {
    if (!run || busy || claimed) return;
    setBusy(true); setError("");
    try {
      const response = await apiRequest("POST", "/api/mini-games/claim", { sessionId: run.sessionId });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || "Could not claim your reward.");
      setClaimed(true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/earnings"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/user/stats"] }),
      ]);
      showNotification("$0.001 USD added to your balance", "success");
    } catch (e: any) { setError(e?.message || "Could not claim your reward."); }
    finally { setBusy(false); }
  };

  const claimDouble = async () => {
    if (!run || busy || !claimed || doubled) return;
    setBusy(true); setError("");
    let adSessionId: string | null = null;
    let providerCompleted = false;
    try {
      adSessionId = startAdSession();
      const registration = await apiRequest("POST", "/api/ads/register-session", { sessionId: adSessionId, adType: "monetag", context: "mini_game_double" });
      const registrationData = await registration.json().catch(() => ({}));
      if (!registration.ok) throw new Error(registrationData.message || "Rewarded ads are not available right now.");
      const ad = await showMonetagAd(adSessionId, "mini_game_double");
      if (!ad.success) throw new Error(ad.unavailable ? "No rewarded ad is available right now." : "Please finish the ad to unlock 2x.");
      providerCompleted = true;
      await waitForForeground();
      endAdSession();
      await postWithAdVerification("/api/mini-games/double-claim", { sessionId: run.sessionId, adSessionId });
      setDoubled(true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/earnings"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/user/stats"] }),
      ]);
      showNotification("Bonus added — total game reward $0.002 USD", "success");
    } catch (e: any) {
      if (adSessionId && !providerCompleted) await cancelRegisteredAdSession(adSessionId);
      cancelAdSession();
      setError(e?.message || "Could not verify the ad reward.");
    } finally { setBusy(false); }
  };

  if (!info) return <main className="arcade-play-wrap"><button type="button" className="arcade-back" onClick={() => setLocation("/game")}><ArrowLeft size={17} /> Back to games</button><p role="alert">Game not found.</p></main>;
  const timeLabel = `${Math.floor(secondsLeft / 60).toString().padStart(2, "0")}:${(secondsLeft % 60).toString().padStart(2, "0")}`;
  return <main className="arcade-play-wrap" style={{ "--game-accent": info.accent, "--game-tint": info.tint } as React.CSSProperties}>
    <style>{`
      .arcade-play-wrap{max-width:560px;margin:0 auto;padding:8px 14px 118px;color:#f8f7ff;--game-accent:#7FB3DD;--game-tint:rgba(143,105,255,.17)}.arcade-back{display:inline-flex;align-items:center;gap:7px;margin:2px 0 14px;padding:8px 0;border:0;background:transparent;color:rgba(239,236,248,.72);font-size:12px;font-weight:750;cursor:pointer}.arcade-play-hero{display:flex;align-items:center;gap:12px;margin:0 0 14px}.arcade-play-icon{width:54px;height:54px;display:grid;place-items:center;flex:none;border:1px solid color-mix(in srgb,var(--game-accent),transparent 55%);border-radius:17px;background:var(--game-tint);color:var(--game-accent);box-shadow:0 8px 22px var(--game-tint)}.arcade-play-hero h1{margin:0;font-size:25px;line-height:1.05;font-weight:950;letter-spacing:-.045em}.arcade-play-hero p{margin:5px 0 0;color:rgba(235,232,242,.58);font-size:11px;line-height:1.35}.arcade-play-card{padding:14px;border:1px solid rgba(255,255,255,.08);border-radius:21px;background:linear-gradient(145deg,#181720,#111117 70%);box-shadow:0 14px 36px rgba(0,0,0,.22)}.arcade-play-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}.arcade-round-tag{display:inline-flex;align-items:center;gap:5px;border-radius:999px;padding:7px 9px;background:var(--game-tint);color:var(--game-accent);font-size:10px;font-weight:850}.arcade-timer{display:flex;align-items:center;gap:6px;padding:7px 10px;border:1px solid rgba(255,255,255,.1);border-radius:11px;background:#0d0d13;color:#fff;font-family:ui-monospace,monospace;font-size:14px;font-weight:900;font-variant-numeric:tabular-nums}.arcade-timer.is-low{border-color:rgba(248,113,113,.45);color:#fca5a5;animation:arcade-pulse 1s infinite}@keyframes arcade-pulse{50%{opacity:.65}}.arcade-progress{height:5px;margin:-3px 0 13px;border-radius:9px;background:rgba(255,255,255,.07);overflow:hidden}.arcade-progress i{display:block;height:100%;border-radius:inherit;background:var(--game-accent);transition:width .18s linear}.arcade-info{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:9px 1px 0;color:rgba(235,232,242,.52);font-size:10px}.arcade-game-area{min-height:265px;display:flex;flex-direction:column;justify-content:center}.arcade-memory-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.arcade-memory-card{aspect-ratio:1;border:1px solid rgba(255,255,255,.09);border-radius:14px;background:linear-gradient(140deg,#29243a,#1b1925);color:var(--game-accent);font-size:clamp(22px,7.4vw,34px);font-weight:850;cursor:pointer;transition:transform .14s,background .14s}.arcade-memory-card:active{transform:scale(.94)}.arcade-memory-card.is-open{background:#2a2734;color:white}.arcade-memory-card.is-matched{background:var(--game-tint);border-color:color-mix(in srgb,var(--game-accent),transparent 45%);color:var(--game-accent)}.arcade-slide-grid{width:min(100%,310px);margin:0 auto;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.arcade-slide-tile{aspect-ratio:1;border:1px solid color-mix(in srgb,var(--game-accent),transparent 62%);border-radius:17px;background:color-mix(in srgb,var(--game-accent),#13131a 86%);color:white;font-size:clamp(25px,8vw,34px);font-weight:950;cursor:pointer}.arcade-slide-tile:active{transform:scale(.95)}.arcade-slide-tile.is-empty{border-style:dashed;background:rgba(255,255,255,.025);cursor:default}.arcade-calc-question{margin:10px 0 22px;color:white;font-size:clamp(39px,12vw,58px);font-weight:950;letter-spacing:-.06em;text-align:center}.arcade-calc-question span{color:var(--game-accent)}.arcade-answer-form{display:flex;width:100%;max-width:340px;margin:0 auto;gap:8px}.arcade-answer-form input{min-width:0;flex:1;padding:13px 14px;border:1px solid rgba(255,255,255,.14);border-radius:13px;background:#0c0c12;color:white;font-size:18px;outline:none}.arcade-answer-form input:focus{border-color:var(--game-accent)}.arcade-submit{min-width:66px;border:0;border-radius:13px;background:var(--game-accent);color:#17141d;font-weight:950;cursor:pointer}.arcade-start-panel{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:260px;text-align:center}.arcade-start-badge{width:72px;height:72px;display:grid;place-items:center;border-radius:23px;background:var(--game-tint);color:var(--game-accent)}.arcade-start-panel h2{margin:14px 0 5px;font-size:18px;font-weight:900}.arcade-start-panel p{max-width:290px;margin:0 0 14px;color:rgba(235,232,242,.58);font-size:11px;line-height:1.5}.arcade-main-button{min-height:45px;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 19px;border:0;border-radius:14px;background:var(--game-accent);color:#14121a;font-size:13px;font-weight:950;cursor:pointer}.arcade-main-button:disabled{opacity:.48;cursor:not-allowed}.arcade-result{text-align:center;padding:12px 2px}.arcade-result-icon{width:55px;height:55px;margin:0 auto 10px;display:grid;place-items:center;border-radius:18px;background:var(--game-tint);color:var(--game-accent)}.arcade-result h2{margin:0;font-size:20px;font-weight:950}.arcade-result p{margin:5px 0 14px;color:rgba(235,232,242,.58);font-size:11px}.arcade-result-actions{display:grid;gap:8px}.arcade-result-actions .arcade-main-button{width:100%}.arcade-double-button{min-height:44px;display:inline-flex;align-items:center;justify-content:center;gap:7px;border:1px solid color-mix(in srgb,var(--game-accent),transparent 54%);border-radius:14px;background:var(--game-tint);color:var(--game-accent);font-size:12px;font-weight:900;cursor:pointer}.arcade-double-button:disabled{opacity:.45;cursor:not-allowed}.arcade-error{margin:10px 1px 0;padding:9px 11px;border:1px solid rgba(248,113,113,.2);border-radius:11px;background:rgba(127,29,29,.15);color:#fca5a5;font-size:11px;font-weight:700}.arcade-claimed-badge{display:flex;align-items:center;justify-content:center;gap:6px;padding:10px;border:1px solid rgba(52,211,153,.22);border-radius:12px;background:rgba(16,185,129,.1);color:#6ee7b7;font-size:11px;font-weight:850}.arcade-question-counter{margin:-7px 0 8px;text-align:center;color:rgba(235,232,242,.5);font-size:10px;font-weight:750}@media(max-width:370px){.arcade-play-wrap{padding-left:11px;padding-right:11px}.arcade-play-card{padding:11px}.arcade-memory-grid{gap:6px}.arcade-memory-card{border-radius:11px}}
    `}</style>
    <button type="button" className="arcade-back" onClick={() => setLocation("/game")}><ArrowLeft size={16} /> All games</button>
    <header className="arcade-play-hero"><span className="arcade-play-icon"><Icon size={27} strokeWidth={2.1} /></span><div><h1>{info.title}</h1><p>{info.subtitle}</p></div></header>
    <section className="arcade-play-card" aria-label={`${info.title} game`}>
      {run && !completed && <>
        <div className="arcade-play-top"><span className="arcade-round-tag"><Sparkles size={13} /> ROUND REWARD <b>$0.001</b></span><span className={`arcade-timer${secondsLeft <= 10 ? " is-low" : ""}`} aria-live="off"><Clock3 size={14} />{timeLabel}</span></div>
        <div className="arcade-progress" aria-label={`${secondsLeft} seconds remaining`}><i style={{ width: `${secondsLeft / 60 * 100}%` }} /></div>
        <div className="arcade-game-area">
          {gameId === "flip-sense" && <>
            <div className="arcade-memory-grid" role="group" aria-label="Memory matching cards">
              {(run.challenge.deck as string[]).map((symbol, index) => { const revealed = openCards.includes(index) || matchedCards.includes(index); return <button key={index} type="button" aria-label={revealed ? `Card ${symbol}` : "Reveal card"} aria-pressed={revealed} disabled={!playing || openCards.length >= 2 || revealed} className={`arcade-memory-card${revealed ? " is-open" : ""}${matchedCards.includes(index) ? " is-matched" : ""}`} onClick={() => chooseCard(index)}>{revealed ? symbol : "?"}</button>; })}
            </div>
            <p className="arcade-info"><span>Find all 8 pairs</span><span>{matchedCards.length / 2}/8 matched</span></p>
          </>}
          {gameId === "sliding-sense" && <>
            <div className="arcade-slide-grid" role="group" aria-label="Number sliding puzzle">{board.map((value, index) => <button key={index} type="button" aria-label={value ? `Move tile ${value}` : "Empty space"} disabled={!playing || !value} className={`arcade-slide-tile${value ? "" : " is-empty"}`} onClick={() => moveTile(index)}>{value || ""}</button>)}</div>
            <p className="arcade-info"><span>Tap a tile next to the empty space</span><span>{moves.length} moves</span></p>
          </>}
          {gameId === "calculate-fast" && <>
            <p className="arcade-question-counter">Question {Math.min(questionIndex + 1, run.challenge.questions.length)} · {score} correct{answerFeedback ? ` · ${answerFeedback}` : ""}</p>
            <div className="arcade-calc-question" aria-live="polite">{run.challenge.questions[questionIndex] || "All done!"}<span>{run.challenge.questions[questionIndex] ? " = ?" : ""}</span></div>
            <form className="arcade-answer-form" onSubmit={submitAnswer}><input id="arcade-answer" aria-label="Your answer" type="number" inputMode="numeric" autoComplete="off" placeholder="Your answer" value={answer} onChange={(event) => setAnswer(event.target.value)} disabled={!playing || answerPending || questionIndex >= run.challenge.questions.length} /><button className="arcade-submit" type="submit" disabled={!playing || answerPending || !answer.trim() || questionIndex >= run.challenge.questions.length}>{answerPending ? "…" : "Next"}</button></form>
          </>}
        </div>
      </>}
      {!run && <div className="arcade-start-panel"><span className="arcade-start-badge"><Icon size={35} /></span><h2>Ready for a 1-minute round?</h2><p>Solve the challenge before the timer ends. Complete a valid round to claim $0.001 USD. You have {daily?.remaining ?? 5} of 5 daily rounds left.</p><button type="button" className="arcade-main-button" onClick={() => void startRound()} disabled={starting || (daily?.remaining ?? 5) <= 0}>{starting ? <LoaderCircle size={16} className="animate-spin" /> : <Play size={16} fill="currentColor" />} {starting ? "Starting…" : (daily?.remaining ?? 5) <= 0 ? "Daily limit reached" : "Start round"}</button></div>}
      {completed && <div className="arcade-result"><span className="arcade-result-icon"><Check size={27} /></span><h2>Round complete!</h2><p>Claim $0.001 USD now, or optionally watch a rewarded ad to double this game reward.</p><div className="arcade-result-actions">
        {claimed ? <div className="arcade-claimed-badge"><Check size={15} /> {doubled ? "$0.002 claimed" : "$0.001 claimed"}</div> : <button type="button" className="arcade-main-button" onClick={() => void claimBase()} disabled={busy}>{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />} Claim $0.001</button>}
        {claimed && !doubled && <button type="button" className="arcade-double-button" onClick={() => void claimDouble()} disabled={busy}><Tv size={15} /> {busy ? "Verifying ad…" : "Watch ad · Make it $0.002"}<ChevronRight size={15} /></button>}
        <button type="button" className="arcade-double-button" onClick={() => setLocation("/game")}><RotateCcw size={14} /> Back to games</button>
      </div></div>}
      {!run && daily?.remaining === 0 && <p className="arcade-error">You’ve used all 5 game rounds for today. Come back after the daily reset.</p>}
      {error && <p role="alert" className="arcade-error">{error}</p>}
    </section>
    <p className="arcade-info"><span><Timer size={12} /> 5 rounds per day across all games</span><span>Optional ad · 2x reward</span></p>
  </main>;
}
