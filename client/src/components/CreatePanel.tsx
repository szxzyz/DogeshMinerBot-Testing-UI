import { useState, useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  X, Loader2, AlertTriangle, ClipboardList,
  CheckCircle2, Plus, ChevronLeft,
  Type, LayoutGrid, ArrowUpRight, Trash2, Pause, Play,
  Radio, Rocket,
} from "lucide-react";
import { showNotification } from "@/components/AppNotification";
import { useLanguage } from "@/hooks/useLanguage";
import DepositPopup from "@/components/DepositPopup";

// Advertiser billing: 0.1 TON per 100 executions. Amount is always
// calculated server-side too; this client value is only a live estimate.
const TON_PER_100_EXECUTIONS = 0.1;

type Flow       = "advertise" | "giveaway" | null;
type Category   = "channel" | "bot" | "website";
interface Props { open: boolean; onClose: () => void; onFlowChange?: (flow: Flow) => void; pageMode?: boolean; }
interface MyTask {
  id: string;
  title: string;
  taskType: string;
  status: string;
  currentClicks: number;
  totalClicksRequired: number;
}

const getBotName = (appConfigBotName?: string) => {
  const name = appConfigBotName?.replace(/^@/, '').trim();
  return name ? `@${name}` : 'your bot';
};

// spring preset — very fast, no bounce (pill stack)

// native iOS-style sheet easing (matches vaul's drawer feel used elsewhere in the app)
const SHEET_TRANSITION = { type: "tween" as const, duration: 0.28, ease: [0.32, 0.72, 0, 1] as [number, number, number, number] };

const BLUE = "#2563eb";

export default function CreatePanel({ open, onClose, onFlowChange, pageMode = false }: Props) {
  const queryClient = useQueryClient();
  const { t } = useLanguage();

  // ── state
  const [flow,         setFlow]         = useState<Flow>(null);
  const [category,     setCategory]     = useState<Category>("channel");
  const [taskName,     setTaskName]     = useState("");
  const [channelLink,  setChannelLink]  = useState("");
  const [botUser,      setBotUser]      = useState("");
  const [executionCount, setExecutionCount] = useState("100");
  const [depositOpen, setDepositOpen] = useState(false);
  const [chState,      setChState]      = useState<"idle" | "checking" | "ok" | "err">("idle");
  const [chError,      setChError]      = useState("");
  const [advTab,       setAdvTab]       = useState<"add" | "mine">("add");
  const [addClicksTaskId, setAddClicksTaskId] = useState<string | null>(null);
  const [addClicksValue,  setAddClicksValue]  = useState("500");
  const { data: appSettings } = useQuery<any>({ queryKey: ["/api/app-settings"], retry: false });

  const { data: botInfo } = useQuery<{ username?: string }>({
    queryKey: ['/api/bot-info'],
    staleTime: 5 * 60_000,
    retry: false,
  });

  const { data: authUser } = useQuery<any>({
    queryKey: ["/api/auth/user"],
    retry: false,
  });
  const tonBalance   = parseFloat(authUser?.tonBalance || "0");

  const isVerif = category === "channel";
  const executions = Number(executionCount);
  const costAmount = Number.isInteger(executions) && executions >= 100 ? executions * TON_PER_100_EXECUTIONS / 100 : 0;
  const cost = costAmount > 0 ? costAmount.toFixed(4) : null;
  const hasEnoughBalance = tonBalance >= costAmount;
  const depositBonusPercent = Math.max(0, Number(appSettings?.tonDepositBonusPercent) || 0);
  const chVerified  = chState === "ok";

  // Notify parent whenever flow changes so Layout.tsx can swap the + button icon
  const setFlowWithNotify = useCallback((f: Flow) => {
    setFlow(f);
    onFlowChange?.(f);
  }, [onFlowChange]);

  // The + button now opens the Create panel directly on the Advertise form —
  // no more Advertise/Ambassador pill-menu step (Ambassador already lives in the bottom nav).
  // Synced during render (not an effect) so there's no menu flash before the form appears.
  const prevOpenRef = useRef(open);
  if (open !== prevOpenRef.current) {
    prevOpenRef.current = open;
    if (open && flow === null) {
      setFlow("advertise");
      onFlowChange?.("advertise");
    }
  }

  // Effect to ensure flow is always "advertise" when component is used in a page context
  useEffect(() => {
    if (open && flow === null) {
      setFlow("advertise");
      onFlowChange?.("advertise");
    }
  }, [open, flow, onFlowChange]);

  const reset = useCallback(() => {
    setFlowWithNotify(null); setCategory("channel");
    setTaskName(""); setChannelLink(""); setBotUser("");
    setExecutionCount("100"); setChState("idle"); setChError("");
    setAdvTab("add"); setAddClicksTaskId(null); setAddClicksValue("500");
  }, [setFlowWithNotify]);

  const handleClose = useCallback(() => {
    onClose(); setTimeout(reset, 400);
  }, [onClose, reset]);

  const resetCh = () => { setChState("idle"); setChError(""); };

  const verifyChannel = async () => {
    const url = channelLink.trim();
    if (!url) return;
    setChState("checking"); setChError("");
    try {
      const res  = await fetch("/api/advertiser-tasks/verify-channel", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelLink: url }),
      });
      const data = await res.json();
      if (data.success) setChState("ok");
      else { setChState("err"); setChError(data.message || t("bot_not_admin_error")); }
    } catch { setChState("err"); setChError(t("network_error_retry")); }
  };

  const { data: myTasksData, isLoading: isLoadingMyTasks } = useQuery<{ success: boolean; tasks: MyTask[] }>({
    queryKey: ["/api/advertiser-tasks/my-tasks"],
    enabled: flow === "advertise" && advTab === "mine",
  });
  const myTasks = myTasksData?.tasks || [];

  const invalidateMyTasks = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/advertiser-tasks/my-tasks"] });
    queryClient.invalidateQueries({ queryKey: ["/api/advertiser-tasks"] });
  };

  const deleteMutation = useMutation({
    mutationFn: async (taskId: string) => {
      const res = await fetch(`/api/advertiser-tasks/${taskId}`, { method: "DELETE", credentials: "include" });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || "Failed to delete");
      return data;
    },
    onSuccess: () => { showNotification(t("mission_deleted_msg"), "success"); invalidateMyTasks(); },
    onError: (e: Error) => showNotification(e.message, "error"),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ taskId, action }: { taskId: string; action: "pause" | "resume" }) => {
      const res = await fetch(`/api/advertiser-tasks/${taskId}/${action}`, { method: "POST", credentials: "include" });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || "Failed");
      return data;
    },
    onSuccess: (_d, vars) => { showNotification(vars.action === "pause" ? t("mission_paused_msg") : t("mission_resumed_msg"), "success"); invalidateMyTasks(); },
    onError: (e: Error) => showNotification(e.message, "error"),
  });

  const addClicksMutation = useMutation({
    mutationFn: async ({ taskId, additionalClicks }: { taskId: string; additionalClicks: number }) => {
      const res = await fetch(`/api/advertiser-tasks/${taskId}/increase-limit`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ additionalClicks }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || "Failed to add clicks");
      return data;
    },
    onSuccess: () => {
      showNotification("Clicks added!", "success");
      invalidateMyTasks();
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      setAddClicksTaskId(null); setAddClicksValue("500");
    },
    onError: (e: Error) => showNotification(e.message, "error"),
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const buildWebsiteLink = (raw: string): string => {
        const trimmed = raw.trim();
        if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
        if (trimmed.startsWith('t.me/')) return `https://${trimmed}`;
        // @username or plain word without a dot → Telegram bot link
        if (trimmed.startsWith('@') || !trimmed.includes('.')) {
          return `https://t.me/${trimmed.replace(/^@/, '')}`;
        }
        // Bare domain or domain/path (e.g. example.com, timebucks.com/?refID=123) → external website
        return `https://${trimmed}`;
      };
      const link = category === "channel" ? channelLink.trim() : buildWebsiteLink(botUser);
      const res = await fetch("/api/advertiser-tasks/create", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskType: category, title: taskName.trim(), link,
          totalClicksRequired: executions,
          verificationRequired: category === "channel",
          channelVerified: category === "channel" ? chVerified : false,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || "Failed");
      return data;
    },
    onSuccess: () => {
      showNotification(t("mission_created_msg"), "success");
      queryClient.invalidateQueries({ queryKey: ["/api/advertiser-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/advertiser-tasks/my-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks/home/unified"] });
      handleClose();
    },
    onError: (e: Error) => showNotification(e.message, "error"),
  });

  const canSubmit = (() => {
    if (!taskName.trim() || !Number.isInteger(executions) || executions < 100 || createMutation.isPending) return false;
    if (category === "channel") {
      if (!channelLink.trim() || !channelLink.includes("t.me/")) return false;
      if (isVerif && !chVerified) return false;
    } else {
      const raw = botUser.trim();
      if (!raw || raw.includes(' ')) return false;
      if (category === "bot") return /^(https?:\/\/)?(t\.me\/[A-Za-z0-9_+/-]+|@[A-Za-z0-9_]{3,})([?#][^\s]*)?$/i.test(raw);
      try {
        const parsed = new URL(raw.startsWith("http://") || raw.startsWith("https://") ? raw : `https://${raw}`);
        if (!['http:', 'https:'].includes(parsed.protocol) || /(^|\.)t\.me$/i.test(parsed.hostname) || /(^|\.)telegram\.me$/i.test(parsed.hostname)) return false;
      } catch { return false; }
    }
    return true;
  })();


  return (
    <>
      {/* ── dim backdrop for pill menu ── */}
      <AnimatePresence>
        {open && !pageMode && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 z-[1999]"
            style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(6px)", WebkitBackdropFilter: "blur(6px)" }}
            onClick={onClose}
          />
        )}
      </AnimatePresence>

      {/* Pill stack removed to open Advertise sheet directly */}

      {/* ── full-screen page sheet ── */}
      <AnimatePresence>
        {flow !== null && (
          <>
            {!pageMode && <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 z-[1999]"
              style={{ background: "rgba(0,0,0,0.65)" }}
              onClick={handleClose}
            />}

            {/* page */}
            <motion.div
              initial={{ y: pageMode ? 0 : "100%" }} animate={{ y: 0 }} exit={{ y: pageMode ? 0 : "100%" }}
              transition={SHEET_TRANSITION}
              className="fixed inset-0 z-[2000]"
              style={{
                height: "100dvh",
                background: "#000",
                borderRadius: pageMode ? 0 : "22px 22px 0 0",
                display: "flex",
                flexDirection: "column",
                /* GPU layer — eliminates jank */
                willChange: "transform",
                contain: "layout style",
              }}
              onClick={e => e.stopPropagation()}
            >

              {/* ════ HEADER ════ */}
              {flow === "advertise" ? (
                <div style={{
                  flexShrink: 0,
                  background: "#000",
                  paddingTop: "env(safe-area-inset-top, 6px)",
                }}>
                  <div style={{ padding: "10px 16px 12px" }}>
                    <div className="angular-cut-control w-full h-12 flex items-center p-1" style={{ background: "#1b1722", border: "1px solid rgba(192,132,252,0.18)" }}>
                      <button
                        onClick={() => setAdvTab("add")}
                        className="angular-cut-control flex-1 h-full flex items-center justify-center gap-2 active:scale-95 transition-transform"
                        style={{
                          background: advTab === "add" ? "linear-gradient(90deg, #3d1580, #6b21a8)" : "transparent",
                          border: "none", cursor: "pointer",
                        }}
                      >
                        <Plus className="w-4 h-4" style={{ color: advTab === "add" ? "#fff" : "rgba(255,255,255,0.5)" }} />
                        <span className="font-semibold text-sm" style={{ color: advTab === "add" ? "#fff" : "rgba(255,255,255,0.5)" }}>ADD A TASK</span>
                      </button>
                      <button
                        onClick={() => setAdvTab("mine")}
                        className="angular-cut-control flex-1 h-full flex items-center justify-center gap-2 active:scale-95 transition-transform"
                        style={{
                          background: advTab === "mine" ? "linear-gradient(90deg, #3d1580, #6b21a8)" : "transparent",
                          border: "none", cursor: "pointer",
                        }}
                      >
                        <ClipboardList className="w-4 h-4" style={{ color: advTab === "mine" ? "#fff" : "rgba(255,255,255,0.5)" }} />
                        <span className="font-semibold text-sm" style={{ color: advTab === "mine" ? "#fff" : "rgba(255,255,255,0.5)" }}>MY TASKS</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{
                  flexShrink: 0,
                  background: "#000",
                  borderBottom: "1px solid rgba(255,255,255,0.06)",
                  paddingTop: "env(safe-area-inset-top, 6px)",
                }}>
                  {/* drag handle */}
                  <div style={{ display: "flex", justifyContent: "center", paddingTop: 8, paddingBottom: 4 }}>
                    <div style={{ width: 36, height: 4, borderRadius: 2, background: "rgba(255,255,255,0.1)" }} />
                  </div>

                  {/* title row */}
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, padding: "6px 16px 12px" }}>
                    <p style={{ color: "#fff", fontSize: 17, fontWeight: 700 }}>{t("giveaway_label")}</p>
                    <button onClick={handleClose} style={closeBtnStyle}>
                      <X style={{ width: 15, height: 15, color: "rgba(255,255,255,0.55)" }} />
                    </button>
                  </div>
                </div>
              )}

              {/* ════ SCROLLABLE BODY ════ */}
              <div style={{
                flex: 1, overflowY: "auto", overflowX: "hidden",
                WebkitOverflowScrolling: "touch",
                padding: "10px 16px 8px",
              }}>

                {/* ── Giveaway coming soon ── */}
                {flow === "giveaway" && (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, paddingTop: 80 }}>
                    <span style={{ fontSize: 48 }}>🎁</span>
                    <p style={{ color: "#fff", fontWeight: 700, fontSize: 18 }}>{t("coming_soon_label")}</p>
                    <p style={{ color: "rgba(255,255,255,0.35)", fontSize: 14, textAlign: "center" }}>
                      {t("giveaway_coming_soon_text")}
                    </p>
                  </div>
                )}

                {/* ── My Missions list ── */}
                {flow === "advertise" && advTab === "mine" && (
                  <MyMissionsList
                    tasks={myTasks}
                    isLoading={isLoadingMyTasks}
                    onDelete={id => { if (window.confirm(t("delete_mission_confirm"))) deleteMutation.mutate(id); }}
                    onToggleStatus={(id, action) => toggleStatusMutation.mutate({ taskId: id, action })}
                    addClicksTaskId={addClicksTaskId}
                    setAddClicksTaskId={setAddClicksTaskId}
                    addClicksValue={addClicksValue}
                    setAddClicksValue={setAddClicksValue}
                    onConfirmAddClicks={id => {
                      const n = parseInt(addClicksValue, 10);
                      if (!n || n <= 0) { showNotification("Enter a valid number of clicks", "error"); return; }
                      addClicksMutation.mutate({ taskId: id, additionalClicks: n });
                    }}
                    isAddingClicks={addClicksMutation.isPending}
                  />
                )}

                {/* ── Advertise form ── */}
                {flow === "advertise" && advTab === "add" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
                    <div className="angular-page-card angular-page-card--compact" style={{ padding: "10px 12px", background: "#15131a", border: "1px solid rgba(255,255,255,0.08)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                        <div>
                          <p style={{ color: "rgba(255,255,255,0.55)", fontSize: 11, fontWeight: 750 }}>Available for advertising</p>
                          <p style={{ color: "#fff", fontSize: 19, lineHeight: 1.1, fontWeight: 900, marginTop: 2 }}>{tonBalance.toFixed(4)} TON</p>
                          <p style={{ color: "rgba(255,255,255,0.38)", fontSize: 9.5, marginTop: 2 }}>Advertising balance only · Not withdrawable{depositBonusPercent > 0 ? ` · +${depositBonusPercent}% deposit bonus` : ""}</p>
                        </div>
                        <button className="angular-cut-control" type="button" onClick={() => setDepositOpen(true)} style={{ minHeight: 36, padding: "0 12px", border: 0, background: "linear-gradient(90deg, #3d1580, #6b21a8)", color: "#fff", fontSize: 11, fontWeight: 900, whiteSpace: "nowrap" }}>Top up{depositBonusPercent > 0 ? ` +${depositBonusPercent}%` : ""}</button>
                      </div>
                    </div>

                    {/* TASK NAME */}
                    <Field label={t("task_name_label")} icon={<Type size={13} />}>
                      <input
                        className="angular-cut-control"
                        type="text"
                        placeholder={category === "channel" ? "e.g. Join My Channel" : category === "website" ? "e.g. Explore our website" : "e.g. Start My Earning Bot"}
                        value={taskName}
                        onChange={e => setTaskName(e.target.value)}
                        style={INPUT}
                      />
                    </Field>

                    {/* CATEGORY */}
                    <Field label={t("category_label")} icon={<LayoutGrid size={13} />}>
                      <PillToggle
                        options={[
                          { id: "channel", label: "Social" },
                          { id: "bot",     label: "Game" },
                          { id: "website", label: "Website" },
                        ]}
                        value={category}
                        onChange={v => {
                          setCategory(v as Category);
                          setChannelLink(""); setBotUser(""); resetCh();
                          setExecutionCount("100");
                        }}
                      />
                    </Field>

                    {/* ── CHANNEL fields ── */}
                    {category === "channel" && (
                      <Field label={t("channel_link_label")}>
                        <div style={{ display: "flex", gap: 8 }}>
                          <input
                            className="angular-cut-control"
                            type="text"
                            placeholder="https://t.me/YourChannel"
                            value={channelLink}
                            onChange={e => { setChannelLink(e.target.value); resetCh(); }}
                            style={{ ...INPUT, flex: 1 }}
                          />
                          {isVerif && (
                            <button
                              onClick={verifyChannel}
                              disabled={chState === "checking" || chVerified || !channelLink.trim()}
                              className="angular-cut-control transition-colors"
                              style={verifyBtnStyle(chState, !!channelLink.trim())}
                            >
                              {chState === "checking"
                                ? <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} />
                                : chState === "ok"
                                  ? <><CheckCircle2 size={13} /> Done</>
                                  : "Verify"}
                            </button>
                          )}
                        </div>

                        {/* warning / success / error */}
                        <AnimatePresence>
                          {isVerif && chState !== "ok" && (
                            <motion.div
                              key="warn"
                              initial={{ opacity: 0, y: -4, height: 0 }}
                              animate={{ opacity: 1, y: 0, height: "auto" }}
                              exit={{ opacity: 0, y: -4, height: 0 }}
                              transition={{ duration: 0.15 }}
                              style={{ overflow: "hidden" }}
                            >
                              <div style={warningBox}>
                                <AlertTriangle size={13} style={{ color: "#c084fc", flexShrink: 0, marginTop: 1 }} />
                                <p style={{ color: "rgba(233,213,255,0.9)", fontSize: 12, lineHeight: 1.6 }}>
                                  {chState === "err" && chError
                                    ? chError
                                    : <>Add <strong style={{ color: "#d8b4fe" }}>{getBotName(botInfo?.username)}</strong> as <strong style={{ color: "#d8b4fe" }}>Admin</strong> in your channel, then tap <strong style={{ color: "#d8b4fe" }}>Verify</strong>.</>
                                  }
                                </p>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>

                      </Field>
                    )}

                    {category === "bot" && (
                      <Field label="Link to the bot / app">
                        <input className="angular-cut-control" type="url" placeholder="https://t.me/YourGameBot" value={botUser} onChange={e => setBotUser(e.target.value)} style={INPUT} />
                        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 11.5, marginTop: 6, lineHeight: 1.6 }}>Use a Telegram bot or Telegram Mini App link only. External website URLs are not allowed for game tasks.</p>
                      </Field>
                    )}
                    {category === "website" && (
                      <Field label="Website URL">
                        <input className="angular-cut-control" type="url" placeholder="https://example.com" value={botUser} onChange={e => setBotUser(e.target.value)} style={INPUT} />
                        <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 11.5, marginTop: 6, lineHeight: 1.6 }}>Website tasks appear in the separate Visit website feed.</p>
                      </Field>
                    )}

                    {/* MANUAL EXECUTIONS */}
                    <Field label="Number of executions">
                      <input className="angular-cut-control" type="number" inputMode="numeric" min="100" step="1" value={executionCount} onChange={e => setExecutionCount(e.target.value)} placeholder="Minimum 100" style={INPUT} />
                      <p style={{ color: "rgba(255,255,255,0.42)", fontSize: 11.5, marginTop: 7 }}>Minimum 100 executions · 0.1 TON per 100 executions</p>
                      <div style={{ marginTop: 10, display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 13px", borderRadius: 14, background: "#1a1720" }}>
                        <span style={{ color: "rgba(255,255,255,0.62)", fontSize: 13, fontWeight: 700 }}>Estimated cost</span>
                        <strong style={{ color: "#fff", fontSize: 16 }}>{cost ? `${cost} TON` : "— TON"}</strong>
                      </div>
                      {!!cost && !hasEnoughBalance && <p style={{ marginTop: 8, color: "#fca5a5", fontSize: 12, lineHeight: 1.5 }}>Your advertising TON balance ({tonBalance.toFixed(4)} TON) is lower than {cost} TON. Deposit TON to submit this task.</p>}
                    </Field>

                  </div>
                )}
              </div>

              {/* ════ BOTTOM NAV — matches exact floating nav style from Layout.tsx ════ */}
              {flow === "advertise" && (
                <div style={{
                  flexShrink: 0,
                  paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)",
                  paddingLeft: 12, paddingRight: 12, paddingTop: 6,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  gap: 12,
                  background: "transparent",
                }}>
                  {/* Nav pill: TON balance | [Pay] — identical to main app nav */}
                  <nav style={{
                    display: "flex", alignItems: "center",
                    height: 56,
                    background: "#1b1722",
                    backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)",
                    boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
                    border: "1px solid rgba(192,132,252,0.2)",
                    clipPath: "polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)",
                    overflow: "hidden",
                  }}>
                    {/* TON balance + top-up */}
                    <button
                      onClick={() => setDepositOpen(true)}
                      style={{
                        display: "flex", alignItems: "center", gap: 6, padding: "0 10px",
                        background: "transparent", border: "none", cursor: "pointer"
                      }}
                      className="angular-cut-control active:opacity-70 transition-opacity"
                    >
                      <img src="/images/ton.png" alt="TON" style={{ width: 20, height: 20, objectFit: "cover", borderRadius: "50%", flexShrink: 0 }} />
                      <span style={{ color: "#fff", fontSize: 12, fontWeight: 850, letterSpacing: "0.01em", whiteSpace: "nowrap" }}>{tonBalance.toFixed(4)} TON</span>
                      <Plus size={14} color={BLUE} strokeWidth={3} />
                    </button>

                    {/* Divider + Pay — only on Add Missions tab */}
                    {advTab === "add" && (
                      <>
                        <div style={{ width: 1, height: 28, background: "rgba(255,255,255,0.10)", flexShrink: 0 }} />
                        <motion.button
                          onClick={() => { if (!hasEnoughBalance && cost) setDepositOpen(true); else if (canSubmit) createMutation.mutate(); }}
                          disabled={!canSubmit}
                          whileTap={{ scale: canSubmit ? 0.94 : 1 }}
                          transition={{ type: "spring", stiffness: 400, damping: 17 }}
                          style={{
                            height: "100%", padding: "0 12px", border: "none",
                            background: canSubmit ? BLUE : "transparent",
                            color: canSubmit ? "#000" : "rgba(255,255,255,0.25)",
                            fontSize: 12, fontWeight: 750, letterSpacing: "0.01em",
                            whiteSpace: "nowrap", cursor: canSubmit ? "pointer" : "not-allowed",
                            display: "flex", alignItems: "center", gap: 7,
                            clipPath: "polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)",
                            transition: "background 150ms, color 150ms",
                          }}
                        >
                          {createMutation.isPending
                            ? <><Loader2 size={14} style={{ animation: "spin 0.8s linear infinite" }} /> {t("creating_ellipsis")}</>
                            : !hasEnoughBalance && cost ? "+ Deposit TON balance" : <>Pay {cost ? `${cost} TON` : "—"}</>
                          }
                        </motion.button>
                      </>
                    )}
                  </nav>

                  {/* Back button — same size, position, and style as the + button in Layout.tsx */}
                  <motion.button
                    onClick={handleClose}
                    whileTap={{ scale: 0.88 }}
                    transition={{ type: "spring", stiffness: 380, damping: 22 }}
                    aria-label="Back"
                    style={{
                      width: 48, height: 48, flexShrink: 0,
                      background: "#1b1722",
                      backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)",
                      border: "1px solid rgba(192,132,252,0.2)",
                      clipPath: "polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)",
                      boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      cursor: "pointer",
                    }}
                  >
                    <ChevronLeft style={{ width: 22, height: 22, color: "rgba(255,255,255,0.85)", strokeWidth: 2.2 }} />
                  </motion.button>
                </div>
              )}


            </motion.div>
          </>
        )}
      </AnimatePresence>

      <DepositPopup open={depositOpen} onClose={() => setDepositOpen(false)} />
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </>
  );
}

function MissionStatusBadge({ status }: { status: string }) {
  const { t } = useLanguage();
  const map: Record<string, { label: string; color: string; bg: string }> = {
    running:      { label: t("status_running"),       color: "#4ade80", bg: "rgba(34,197,94,0.14)" },
    under_review: { label: t("status_under_review"),  color: "#facc15", bg: "rgba(234,179,8,0.14)" },
    paused:       { label: t("status_paused"),        color: "#fb923c", bg: "rgba(251,146,60,0.14)" },
    completed:    { label: t("status_completed"),     color: "#4ade80", bg: "rgba(34,197,94,0.14)" },
    rejected:     { label: t("status_rejected"),      color: "#f87171", bg: "rgba(248,113,113,0.14)" },
  };
  const s = map[status] || { label: status, color: "rgba(255,255,255,0.5)", bg: "rgba(255,255,255,0.08)" };
  return (
    <span style={{
      flexShrink: 0, padding: "4px 10px", borderRadius: 20, fontSize: 11.5, fontWeight: 700,
      color: s.color, background: s.bg,
    }}>
      {s.label}
    </span>
  );
}

// ─── Sub-components ────────────────────────────────────────────

function Field({ label, icon, children }: { label: string; icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 9 }}>
        {icon && (
          <div style={{ width: 18, height: 18, borderRadius: "50%", background: "rgba(255,255,255,0.08)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: "rgba(255,255,255,0.45)" }}>
            {icon}
          </div>
        )}
        <p style={{ fontSize: 15, fontWeight: 800, color: "#fff", letterSpacing: "0.02em" }}>
          {label}
        </p>
      </div>
      {children}
    </div>
  );
}

function MyMissionsList({
  tasks, isLoading, onDelete, onToggleStatus,
  addClicksTaskId, setAddClicksTaskId, addClicksValue, setAddClicksValue,
  onConfirmAddClicks, isAddingClicks,
}: {
  tasks: MyTask[];
  isLoading: boolean;
  onDelete: (id: string) => void;
  onToggleStatus: (id: string, action: "pause" | "resume") => void;
  addClicksTaskId: string | null;
  setAddClicksTaskId: (id: string | null) => void;
  addClicksValue: string;
  setAddClicksValue: (v: string) => void;
  onConfirmAddClicks: (id: string) => void;
  isAddingClicks: boolean;
}) {
  const { t } = useLanguage();
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-5 h-5 text-white/30" style={{ animation: "spin 0.8s linear infinite" }} />
      </div>
    );
  }

  if (tasks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-2">
        <ClipboardList className="w-10 h-10 text-white/20" />
        <p className="text-white/40 text-sm">{t("no_missions_yet")}</p>
        <p className="text-white/25 text-xs">{t("create_from_add_tab")}</p>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {tasks.map((task: any) => {
        const pct = task.totalClicksRequired > 0
          ? Math.min(100, Math.round((task.currentClicks / task.totalClicksRequired) * 100))
          : 0;
        const canToggle = task.status === "running" || task.status === "paused";
        const addingHere = addClicksTaskId === task.id;

        return (
          <div key={task.id} style={{ background: "#111", borderRadius: 14, padding: 12 }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8 }}>
              <p style={{ color: "#fff", fontSize: 14, fontWeight: 700, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {task.title}
              </p>
              <MissionStatusBadge status={task.status} />
            </div>

            <a href={task.link} target="_blank" rel="noopener noreferrer"
              style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 4, color: "rgba(76,211,255,0.7)", fontSize: 11.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textDecoration: "none" }}>
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{task.link}</span>
              <ArrowUpRight size={12} style={{ flexShrink: 0 }} />
            </a>

            {/* progress bar */}
            <div style={{ marginTop: 10 }}>
              <div style={{ height: 6, borderRadius: 3, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${pct}%`, borderRadius: 3, background: BLUE, transition: "width 200ms" }} />
              </div>
              <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 11, marginTop: 5 }}>
                {task.currentClicks} / {task.totalClicksRequired} {t("completions_label")} ({pct}%)
              </p>
            </div>

            {/* actions */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
              {canToggle && (
                <button
                  onClick={() => onToggleStatus(task.id, task.status === "running" ? "pause" : "resume")}
                  className="active:scale-95 transition-transform"
                  style={miniActionBtnStyle}
                >
                  {task.status === "running" ? <Pause size={12} /> : <Play size={12} />}
                  {task.status === "running" ? t("pause_label") : t("resume_label")}
                </button>
              )}
              <button
                onClick={() => { setAddClicksTaskId(addingHere ? null : task.id); setAddClicksValue("500"); }}
                className="active:scale-95 transition-transform"
                style={miniActionBtnStyle}
              >
                <Plus size={12} /> {t("add_clicks_label")}
              </button>
              <button
                onClick={() => onDelete(task.id)}
                className="active:scale-95 transition-transform"
                style={{ ...miniActionBtnStyle, background: "rgba(248,113,113,0.12)", color: "#f87171", marginLeft: "auto" }}
              >
                <Trash2 size={12} />
              </button>
            </div>

            <AnimatePresence>
              {addingHere && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.15 }}
                  style={{ overflow: "hidden" }}
                >
                  <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                    <input
                      type="number"
                      min={1}
                      value={addClicksValue}
                      onChange={e => setAddClicksValue(e.target.value)}
                      style={{ ...INPUT, flex: 1, padding: "9px 12px" }}
                      placeholder={t("additional_clicks_placeholder")}
                    />
                    <button
                      onClick={() => onConfirmAddClicks(task.id)}
                      disabled={isAddingClicks}
                      style={{
                        flexShrink: 0, height: 40, padding: "0 16px", borderRadius: 10, border: "none",
                        background: BLUE, color: "#000", fontSize: 12.5, fontWeight: 700,
                        cursor: isAddingClicks ? "default" : "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
                      }}
                    >
                      {isAddingClicks ? <Loader2 size={13} style={{ animation: "spin 0.8s linear infinite" }} /> : t("confirm_label")}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

function PillToggle({ options, value, onChange }: {
  options: { id: string; label: string; icon?: React.ReactNode }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="angular-cut-control" style={{ display: "flex", background: "#1b1722", border: "1px solid rgba(192,132,252,0.18)", padding: 3, gap: 3 }}>
      {options.map(opt => {
        const sel = value === opt.id;
        return (
          <button key={opt.id} onClick={() => onChange(opt.id)}
            style={{
              flex: 1, padding: "9px 6px", borderRadius: 0, border: "none",
              background: sel ? "linear-gradient(90deg, #3d1580, #6b21a8)" : "transparent",
              color: sel ? "#fff" : "rgba(255,255,255,0.52)",
              fontSize: 12.5, fontWeight: sel ? 600 : 400,
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
              transition: "background 100ms, color 100ms",
            }}>
            {opt.icon}{opt.label}
          </button>
        );
      })}
    </div>
  );
}

// ─── Styles / helpers ──────────────────────────────────────────

const INPUT: React.CSSProperties = {
  width: "100%", boxSizing: "border-box",
  background: "#2B2B2B", border: "1px solid rgba(192,132,252,0.16)",
  borderRadius: 0, padding: "13px 14px",
  color: "#fff", fontSize: 14, outline: "none", fontFamily: "Roboto Mono", clipPath: "polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)",
};

const closeBtnStyle: React.CSSProperties = {
  width: 30, height: 30, borderRadius: "50%", flexShrink: 0, marginTop: 2,
  background: "rgba(255,255,255,0.08)", border: "none",
  display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
};

// matches the app's main bottom nav scale (Layout.tsx) for the CreatePanel's own footer icons
const navCircleBtnStyle: React.CSSProperties = {
  width: 40, height: 40, borderRadius: "50%", flexShrink: 0,
  background: "rgba(255,255,255,0.10)", border: "none",
  display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
};

const miniActionBtnStyle: React.CSSProperties = {
  display: "flex", alignItems: "center", gap: 5,
  height: 30, padding: "0 10px", borderRadius: 8, border: "none",
  background: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.75)",
  fontSize: 11.5, fontWeight: 600, cursor: "pointer",
};

const warningBox: React.CSSProperties = {
  marginTop: 8, background: "rgba(107,33,168,0.16)",
  border: "1px solid rgba(192,132,252,0.28)", borderRadius: 0,
  clipPath: "polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)",
  padding: "9px 11px", display: "flex", gap: 8, alignItems: "flex-start",
};

function verifyBtnStyle(state: "idle" | "checking" | "ok" | "err", hasLink: boolean): React.CSSProperties {
  const ok = state === "ok";
  return {
    flexShrink: 0, height: 46, padding: "0 14px", borderRadius: 0, border: "1px solid rgba(192,132,252,0.24)",
    background: ok ? "linear-gradient(90deg, #3d1580, #6b21a8)" : hasLink ? "linear-gradient(90deg, #3d1580, #6b21a8)" : "rgba(107,33,168,0.2)",
    color: ok || hasLink ? "#fff" : "#c084fc", clipPath: "polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)",
    fontSize: 12, fontWeight: 700, whiteSpace: "nowrap",
    display: "flex", alignItems: "center", gap: 5,
    cursor: state === "checking" || ok ? "default" : "pointer",
    transition: "background 150ms, color 150ms",
  };
}
