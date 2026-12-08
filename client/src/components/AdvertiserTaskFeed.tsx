import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Bot, Send } from "lucide-react";
import { useLocation } from "wouter";
import AdvertiserTaskSheet from "@/components/AdvertiserTaskSheet";
import { apiRequest } from "@/lib/queryClient";
import { formatUserReward } from "@/lib/rewardFormat";
import { showNotification } from "@/components/AppNotification";

export type AdvertiserTaskKind = "partner" | "social" | "game" | "all";

interface UnifiedTask {
  id: string;
  type: "advertiser";
  taskType: string;
  title: string;
  link: string | null;
  rewardUSD?: number;
  rewardGems?: number;
  rewardBUG?: number;
  rewardType: string;
  isAdminTask: boolean;
  isAdvertiserTask?: boolean;
  priority: number;
  verificationRequired?: boolean;
  channelVerified?: boolean;
  currentClicks?: number;
  totalClicksRequired?: number;
}

interface AdvertiserTaskFeedProps {
  kind: AdvertiserTaskKind;
  taskType?: string;
  title: string;
  subtitle?: string;
  allowCreate?: boolean;
  hideTitle?: boolean;
  hideEmptyState?: boolean;
  featuredCarousel?: boolean;
  lightMode?: boolean;
  onTaskCompleted?: () => void;
}

function TaskAvatar({ link, isBot, lightMode = false }: { link: string | null; isBot: boolean; lightMode?: boolean }) {
  const [imageOk, setImageOk] = React.useState(Boolean(link));
  const src = link ? `/api/advertiser-tasks/avatar?link=${encodeURIComponent(link)}` : "";

  return (
    <div className="angular-cut-control" style={{
      width: 42, height: 42, borderRadius: 15, flexShrink: 0,
      overflow: "hidden", background: lightMode ? "#1E2633" : "rgba(54, 112, 255,0.12)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      {imageOk && src ? (
        <img
          src={src}
          alt=""
          onError={() => setImageOk(false)}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : isBot ? (
        <Bot style={{ width: 20, height: 20, color: "#3670FF" }} />
      ) : (
        <Send style={{ width: 20, height: 20, color: "#3670FF" }} />
      )}
    </div>
  );
}

function TaskCard({
  task,
  onGo,
  directReady,
  directCooling,
  onClaimDirect,
  featuredCarousel = false,
  lightMode = false,
}: {
  task: UnifiedTask;
  onGo: (task: UnifiedTask) => void;
  directReady?: boolean;
  directCooling?: boolean;
  onClaimDirect?: () => void;
  featuredCarousel?: boolean;
  lightMode?: boolean;
}) {
  const isBot = task.taskType === "bot";
  const reward = task.rewardUSD ?? task.rewardGems ?? 0;
  const currentClicks = Math.max(0, task.currentClicks ?? 0);
  const totalClicks = Math.max(0, task.totalClicksRequired ?? 0);
  const limitReached = totalClicks > 0 && currentClicks >= totalClicks;
  const disabled = limitReached;
  return (
    <div
      onClick={() => onGo(task)}
      style={{
        display: "flex", alignItems: "center", gap: 9, width: "100%", minHeight: 68,
        boxSizing: "border-box", padding: "8px 10px", borderRadius: 18, overflow: "hidden",
        background: lightMode ? "#EFEFEF" : "#242424", border: lightMode ? "1px solid #2E2E2E" : "none", boxShadow: lightMode ? "0 4px 12px rgba(30, 30, 30, 0.10)" : "0 8px 22px rgba(0,0,0,0.25)",
        color: lightMode ? "#1E1E1E" : "#EFEFEF", cursor: "pointer",
      }}
      className={`angular-page-card active:scale-[0.99] transition-transform ${featuredCarousel ? "featured-task-slide-in" : ""}`}
    >
      <TaskAvatar link={task.link} isBot={isBot} lightMode={lightMode} />
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
        <p className="font-bold" style={{ fontSize: 14, lineHeight: 1.1, fontWeight: 950, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", color: lightMode ? "#1E1E1E" : "#EFEFEF" }}>
          {task.title}
        </p>
        <span className="card-reward-amount" style={{ display: "inline-flex", alignItems: "center", color: "#F9D601" }}>
          ${formatUserReward(reward)}
        </span>
      </div>
      <button
        onClick={(event) => {
          event.stopPropagation();
          if (directReady && onClaimDirect) onClaimDirect();
          else onGo(task);
        }}
        disabled={disabled || Boolean(directCooling)}
        className="angular-cut-control"
        style={{
          height: 34, boxSizing: "border-box", padding: "0 10px", borderRadius: 10, minWidth: 82,
          fontSize: 12, fontWeight: 950, border: "none", cursor: disabled || directCooling ? "not-allowed" : "pointer",
          letterSpacing: "0.02em", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", justifyContent: "center",
          background: disabled ? (lightMode ? "#2A2A2A" : "rgba(255,255,255,0.08)") : "linear-gradient(90deg, #3670FF, #4A82FF)",
          color: disabled ? (lightMode ? "#A3A3A3" : "rgba(255,255,255,0.55)") : "#EFEFEF",
          boxShadow: disabled ? "none" : "0 5px 15px rgba(54, 112, 255,0.16)",
        }}
      >
        {limitReached ? "Done" : directCooling ? <Loader2 size={17} className="animate-spin" aria-label="Task cooldown" /> : directReady ? "Claim" : featuredCarousel ? "Open" : "Start"}
      </button>
    </div>
  );
}
export default function AdvertiserTaskFeed({ kind, taskType: requestedTaskType, title, subtitle, allowCreate = false, hideTitle = false, hideEmptyState = false, featuredCarousel = false, lightMode = false, onTaskCompleted }: AdvertiserTaskFeedProps) {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const [activeTask, setActiveTask] = React.useState<UnifiedTask | null>(null);
  const [directTaskId, setDirectTaskId] = React.useState<string | null>(null);
  const [directClaimReady, setDirectClaimReady] = React.useState(false);
  const [directCooling, setDirectCooling] = React.useState(false);
  const directCooldownTimer = React.useRef<number | null>(null);
  React.useEffect(() => () => { if (directCooldownTimer.current) window.clearTimeout(directCooldownTimer.current); }, []);
  const [claimedTaskIds, setClaimedTaskIds] = React.useState<Set<string>>(new Set());
  const [featuredIndex, setFeaturedIndex] = React.useState(0);
  const taskType = requestedTaskType ?? (kind === "social" ? "channel" : kind === "game" ? "bot" : kind === "all" ? "all" : "partner");

  const { data, isLoading } = useQuery<{ success: boolean; tasks: UnifiedTask[] }>({
    queryKey: ["/api/tasks/home/unified"],
    queryFn: async () => {
      const response = await fetch("/api/tasks/home/unified", { credentials: "include" });
      if (!response.ok) return { success: true, tasks: [] };
      return response.json();
    },
    retry: false,
  });

  const clickTaskMutation = useMutation({
    mutationFn: async ({ taskId }: { taskId: string; reward: number }) => {
      const claimResponse = await apiRequest("POST", `/api/advertiser-tasks/${taskId}/claim`);
      const claimData = await claimResponse.json();
      if (!claimResponse.ok || !claimData.success) {
        throw new Error(claimData.message || "Reward could not be claimed.");
      }
      return claimData;
    },
    onSuccess: (data: any, variables) => {
      queryClient.invalidateQueries({ queryKey: ["/api/advertiser-tasks/completions"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tasks/home/unified"] });
      queryClient.invalidateQueries({ queryKey: ["/api/auth/user"] });
      const reward = Number(data?.rewardUSD ?? (data?.currency === "USD" ? data?.reward ?? data?.amount : undefined)
        ?? (data?.rewardGems != null || data?.rewardGold != null ? Number(data?.rewardGems ?? data?.rewardGold) / 100_000 : undefined)
        ?? data?.reward ?? data?.amount ?? variables.reward ?? 0);
      showNotification("Task claimed", "success", reward > 0 ? reward : undefined);
      setClaimedTaskIds((previous) => new Set(previous).add(variables.taskId));
      onTaskCompleted?.();
      setActiveTask(null);
      setDirectTaskId(null);
      setDirectCooling(false);
    },
    onError: (error: any, variables) => {
      setClaimedTaskIds((previous) => {
        const next = new Set(previous);
        next.delete(variables.taskId);
        return next;
      });
      showNotification(error?.message || "Task unavailable", "error");
      setDirectTaskId(null);
      setDirectCooling(false);
    },
  });

  const tasks = (data?.tasks || []).filter((task) => {
    const matchesFilter = kind === "all"
      ? task.taskType === "bot" || task.taskType === "channel"
      : task.taskType === taskType;
    return matchesFilter && !claimedTaskIds.has(task.id);
  });

  React.useEffect(() => {
    if (!featuredCarousel || tasks.length < 2) return;
    const timer = window.setInterval(() => {
      setFeaturedIndex((previous) => {
        let next = Math.floor(Math.random() * tasks.length);
        if (next === previous) next = (previous + 1) % tasks.length;
        return next;
      });
    }, 3_000);
    return () => window.clearInterval(timer);
  }, [featuredCarousel, tasks.length]);

  React.useEffect(() => {
    if (featuredIndex >= tasks.length) setFeaturedIndex(0);
  }, [featuredIndex, tasks.length]);

  const visibleTasks = featuredCarousel && tasks.length ? [tasks[featuredIndex % tasks.length]] : tasks;

  const handleTaskSelect = (task: UnifiedTask) => {
    const isDirectTask = task.taskType === "bot" || task.taskType === "channel";
    if (isDirectTask && directTaskId === task.id) return;
    if (isDirectTask) {
      const rawLink = task.link?.trim();
      if (!rawLink) {
        showNotification("This task link is unavailable. Please try another task.", "error");
        return;
      }

      let targetUrl: URL;
      try {
        targetUrl = new URL(/^https?:\/\//i.test(rawLink) ? rawLink : `https://${rawLink}`);
        if (targetUrl.protocol !== "https:" && targetUrl.protocol !== "http:") throw new Error("Unsupported task link");
      } catch {
        showNotification("This task link is invalid. Please try another task.", "error");
        return;
      }

      // Register the task start on the server, then enforce a cooldown before Claim.
      // The API request is initiated before handing control to Telegram/the browser.
      setDirectTaskId(task.id);
      setDirectClaimReady(false);
      setDirectCooling(true);
      if (directCooldownTimer.current) window.clearTimeout(directCooldownTimer.current);
      void apiRequest("POST", `/api/advertiser-tasks/${task.id}/click`).then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || "Task could not be started.");
      }).catch((error: any) => {
        if (directCooldownTimer.current) window.clearTimeout(directCooldownTimer.current);
        setDirectTaskId(null);
        setDirectCooling(false);
        showNotification(error?.message || "Task could not be started.", "error");
      });
      directCooldownTimer.current = window.setTimeout(() => {
        setDirectCooling(false);
        setDirectClaimReady(true);
      }, 3_000);

      const telegram = (window as any).Telegram?.WebApp;
      if (telegram && targetUrl.hostname.toLowerCase().endsWith("t.me") && telegram.openTelegramLink) {
        telegram.openTelegramLink(targetUrl.toString());
      } else if (telegram?.openLink) {
        telegram.openLink(targetUrl.toString(), { try_instant_view: false });
      } else {
        const opened = window.open(targetUrl.toString(), "_blank", "noopener,noreferrer");
        if (!opened) window.location.assign(targetUrl.toString());
      }
      return;
    }

    // Partner tasks retain their existing instruction and verification sheet.
    setActiveTask(task);
  };

  const handleDirectClaim = (taskId: string) => {
    if (!directClaimReady || directTaskId !== taskId || clickTaskMutation.isPending) return;
    const task = tasks.find((item) => item.id === taskId);
    const reward = Number(task?.rewardUSD ?? task?.rewardGems ?? 0);
    setDirectClaimReady(false);
    setDirectCooling(true);
    clickTaskMutation.mutate({ taskId, reward });
  };

  return (
    <section style={{ marginBottom: 10 }}>
      {!hideTitle && <div style={{ marginBottom: 8, paddingLeft: 4 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: "#EFEFEF", letterSpacing: "0.02em" }}>{title}</div>
        {subtitle && <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", marginTop: 0 }}>{subtitle}</div>}
      </div>}

      {allowCreate && (
        <button
          onClick={() => setLocation("/tasks/create")}
          style={{ width: "100%", padding: "12px", borderRadius: 16, background: "linear-gradient(145deg, #1B1B1B 0%, #1A1A1A 100%)", boxShadow: "0 8px 22px rgba(0,0,0,0.25)", color: "#EFEFEF", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 14, fontWeight: 800, marginBottom: 10 }}
          className="active:scale-[0.98] transition-transform"
        >
          <Plus size={18} color="#3670FF" strokeWidth={3} />
          Add Your Task
        </button>
      )}

      {isLoading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "20px 0", color: lightMode ? "#A3A3A3" : undefined }}><Loader2 className={lightMode ? "animate-spin" : "animate-spin text-white/20"} /></div>
      ) : tasks.length === 0 ? hideEmptyState ? null : (
        <div
          role="status"
          aria-live="polite"
          className="angular-page-card"
          style={{ width: "100%", boxSizing: "border-box", textAlign: "center", padding: "13px 12px", background: lightMode ? "#EFEFEF" : "#242424", border: lightMode ? "1px solid #2E2E2E" : "none", boxShadow: lightMode ? "0 4px 12px rgba(30, 30, 30, 0.10)" : "0 5px 14px rgba(0,0,0,0.16)", color: lightMode ? "#A3A3A3" : "rgba(255,255,255,0.52)", fontSize: 13, fontWeight: 650 }}
        >
          {kind === "all" ? "No game or social tasks are available right now." : kind === "social" || kind === "game" ? "No task available" : "No partner tasks are available right now."}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12, overflow: featuredCarousel ? "hidden" : undefined }}>
          {visibleTasks.map((task) => (
            <TaskCard
              key={`${task.id}-${featuredCarousel ? featuredIndex : "task"}`}
              task={task}
              onGo={handleTaskSelect}
              directReady={directTaskId === task.id && directClaimReady}
              directCooling={directTaskId === task.id && directCooling}
              onClaimDirect={() => handleDirectClaim(task.id)}
              featuredCarousel={featuredCarousel}
              lightMode={lightMode}
            />
          ))}
        </div>
      )}

      {kind === "partner" && <AdvertiserTaskSheet
        open={!!activeTask}
        task={activeTask as any}
        reward={activeTask?.rewardUSD ?? activeTask?.rewardGems ?? 0}
        onClose={() => setActiveTask(null)}
        onClaim={(id) => clickTaskMutation.mutate({ taskId: id, reward: Number(activeTask?.rewardUSD ?? activeTask?.rewardGems ?? 0) })}
        claiming={clickTaskMutation.isPending}
      />}
    </section>
  );
}
