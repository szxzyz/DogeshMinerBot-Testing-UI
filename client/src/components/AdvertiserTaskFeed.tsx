import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Bot, Send } from "lucide-react";
import AdvertiserTaskSheet from "@/components/AdvertiserTaskSheet";
import CreatePanel from "@/components/CreatePanel";
import { apiRequest } from "@/lib/queryClient";
import { formatUserReward } from "@/lib/rewardFormat";
import { showNotification } from "@/components/AppNotification";

export type AdvertiserTaskKind = "partner" | "social" | "game" | "website";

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
}

function TaskAvatar({ link, isBot }: { link: string | null; isBot: boolean }) {
  const [imageOk, setImageOk] = React.useState(Boolean(link));
  const src = link ? `/api/advertiser-tasks/avatar?link=${encodeURIComponent(link)}` : "";

  return (
    <div className="angular-cut-control" style={{
      width: 44, height: 44, borderRadius: 15, flexShrink: 0,
      overflow: "hidden", background: "rgba(37,99,235,0.12)",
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
        <Bot style={{ width: 20, height: 20, color: "#3b82f6" }} />
      ) : (
        <Send style={{ width: 20, height: 20, color: "#3b82f6" }} />
      )}
    </div>
  );
}

function TaskCard({
  task,
  onGo,
  showSponsoredLayout,
  directPending,
  directReady,
  onClaimDirect,
}: {
  task: UnifiedTask;
  onGo: (task: UnifiedTask) => void;
  showSponsoredLayout: boolean;
  directPending?: boolean;
  directReady?: boolean;
  onClaimDirect?: () => void;
}) {
  const isBot = task.taskType === "bot" || task.taskType === "website";
  const reward = task.rewardUSD ?? task.rewardGems ?? 0;
  const currentClicks = Math.max(0, task.currentClicks ?? 0);
  const totalClicks = Math.max(0, task.totalClicksRequired ?? 0);
  const limitReached = totalClicks > 0 && currentClicks >= totalClicks;

  return (
    <div
      onClick={() => onGo(task)}
      style={{ width: "100%", boxSizing: "border-box", padding: showSponsoredLayout ? 0 : "11px 12px", borderRadius: 18, overflow: "hidden", background: "#1E1E26", border: "none", boxShadow: "0 5px 14px rgba(0,0,0,0.16)", cursor: "pointer" }}
      className="angular-page-card active:scale-[0.98] transition-transform"
    >
      {showSponsoredLayout ? (
        <>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 12px" }}>
            <TaskAvatar link={task.link} isBot={isBot} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: 10, color: "rgba(255,255,255,0.42)", lineHeight: 1.3, marginBottom: 2 }}>Sponsored by</p>
              <p className="text-white font-bold" style={{ fontSize: 13, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{task.title}</p>
            </div>
            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <p style={{ fontSize: 9, color: "rgba(255,255,255,0.38)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 2 }}>Task Limit</p>
              <span style={{ fontSize: 13, fontWeight: 800, color: limitReached ? "rgba(239,68,68,0.85)" : "rgba(255,255,255,0.75)" }}>
                {currentClicks}<span style={{ fontSize: 10, color: "rgba(255,255,255,0.38)", fontWeight: 500 }}>/{totalClicks}</span>
              </span>
            </div>
          </div>
          <div style={{ padding: "0 12px 12px", display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ flex: 1 }}>
              <p style={{ fontSize: 9, color: "rgba(255,255,255,0.38)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 3 }}>Reward</p>
              <span className="card-reward-amount" style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#f4ce48" }}>${formatUserReward(reward)}</span>
            </div>
            <button
              onClick={(event) => {
                event.stopPropagation();
                if (directReady && onClaimDirect) onClaimDirect();
                else if (!directPending) onGo(task);
              }}
              disabled={limitReached || directPending}
              className="angular-cut-control"
              style={{
                height: 38, boxSizing: "border-box", padding: "0 16px", borderRadius: 12, minWidth: 92,
                fontSize: 12, fontWeight: 700, border: "none", cursor: limitReached || directPending ? "default" : "pointer",
                letterSpacing: "0.02em", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", justifyContent: "center",
                background: limitReached || directPending ? "rgba(255,255,255,0.12)" : "linear-gradient(90deg, #3d1580, #6b21a8)",
                color: limitReached || directPending ? "rgba(255,255,255,0.48)" : "#fff",
                transition: "opacity 0.2s",
              }}
            >
              {limitReached ? "LIMIT" : directPending ? "WAIT 5s" : directReady ? "CLAIM" : "Start"}
            </button>
          </div>
        </>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <TaskAvatar link={task.link} isBot={isBot} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="text-white font-bold" style={{ fontSize: 15, lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {task.taskType === "website" ? "Visit website" : task.title}
            </p>
            {task.taskType === "website" && <span style={{ display: "block", color: "rgba(255,255,255,0.48)", fontSize: 11, marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{task.title}</span>}
            <span className="card-reward-amount" style={{ display: "inline-flex", alignItems: "center", color: "#f4ce48", marginTop: 5 }}>
              ${formatUserReward(reward)}
            </span>
          </div>
          <button
            onClick={(event) => {
              event.stopPropagation();
              if (directReady && onClaimDirect) onClaimDirect();
              else if (!directPending) onGo(task);
            }}
            disabled={limitReached || directPending}
            className="angular-cut-control"
            style={{
              height: 38, boxSizing: "border-box", padding: "0 10px", borderRadius: 20, minWidth: 92,
              fontSize: 12, fontWeight: 850, border: "none", cursor: limitReached || directPending ? "default" : "pointer",
              letterSpacing: "0.02em", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", justifyContent: "center",
              background: limitReached || directPending ? "rgba(255,255,255,0.12)" : "linear-gradient(90deg, #3d1580, #6b21a8)",
              color: limitReached || directPending ? "rgba(255,255,255,0.48)" : "#fff",
            }}
          >
            {limitReached ? "DONE" : directPending ? "WAIT 5s" : directReady ? "CLAIM" : "Start"}
          </button>
        </div>
      )}
    </div>
  );
}

export default function AdvertiserTaskFeed({ kind, taskType: requestedTaskType, title, subtitle, allowCreate = false, hideTitle = false, hideEmptyState = false }: AdvertiserTaskFeedProps) {
  const queryClient = useQueryClient();
  const [activeTask, setActiveTask] = React.useState<UnifiedTask | null>(null);
  const [createTaskOpen, setCreateTaskOpen] = React.useState(false);
  const [directTaskId, setDirectTaskId] = React.useState<string | null>(null);
  const [directClaimReady, setDirectClaimReady] = React.useState(false);
  const [claimedTaskIds, setClaimedTaskIds] = React.useState<Set<string>>(new Set());
  const directTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const taskType = requestedTaskType ?? (kind === "social" ? "channel" : kind === "game" ? "bot" : kind === "website" ? "website" : "partner");

  const { data, isLoading, isError } = useQuery<{ success: boolean; tasks: UnifiedTask[] }>({
    queryKey: ["/api/tasks/home/unified"],
    queryFn: async () => {
      const response = await fetch("/api/tasks/home/unified", { credentials: "include" });
      if (!response.ok) {
        throw new Error(`Home task feed request failed (${response.status})`);
      }
      const result = await response.json();
      if (!result?.success || !Array.isArray(result.tasks)) {
        throw new Error("Home task feed returned an invalid response");
      }
      return result;
    },
    refetchInterval: 15000,
    refetchIntervalInBackground: false,
    retry: false,
  });

  const clickTaskMutation = useMutation({
    mutationFn: async ({ taskId }: { taskId: string; reward: number }) => {
      const clickResponse = await apiRequest("POST", `/api/advertiser-tasks/${taskId}/click`);
      const clickData = await clickResponse.json();
      if (!clickResponse.ok || !clickData.success) {
        throw new Error(clickData.message || "Task could not be opened.");
      }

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
      queryClient.invalidateQueries({ queryKey: ["/api/spin/status"] });
      const reward = Number(data?.rewardUSD ?? (data?.currency === "USD" ? data?.reward ?? data?.amount : undefined)
        ?? (data?.rewardGems != null || data?.rewardGold != null ? Number(data?.rewardGems ?? data?.rewardGold) / 100_000 : undefined)
        ?? data?.reward ?? data?.amount ?? variables.reward ?? 0);
      showNotification("Task claimed", "success", reward > 0 ? reward : undefined);
      setActiveTask(null);
    },
    onError: (error: any, variables) => {
      setClaimedTaskIds((previous) => {
        const next = new Set(previous);
        next.delete(variables.taskId);
        return next;
      });
      showNotification(error?.message || "Task unavailable", "error");
    },
  });

  const tasks = (data?.tasks || []).filter((task) => task.taskType === taskType && !claimedTaskIds.has(task.id));

  React.useEffect(() => () => {
    if (directTimerRef.current) clearTimeout(directTimerRef.current);
  }, []);

  const handleTaskSelect = (task: UnifiedTask) => {
    // Open the instruction sheet first. The sheet owns the start/open/check
    // sequence so a task is not counted until the user confirms completion.
    setActiveTask(task);
  };

  const handleDirectClaim = (taskId: string) => {
    if (!directClaimReady || directTaskId !== taskId || clickTaskMutation.isPending) return;
    const task = tasks.find((item) => item.id === taskId);
    const reward = Number(task?.rewardUSD ?? task?.rewardGems ?? 0);
    setClaimedTaskIds((previous) => new Set(previous).add(taskId));
    setDirectTaskId(null);
    setDirectClaimReady(false);
    clickTaskMutation.mutate({ taskId, reward });
  };

  return (
    <section style={{ marginBottom: 10 }}>
      {!hideTitle && <div style={{ marginBottom: 8, paddingLeft: 4 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: "#fff", letterSpacing: "0.02em" }}>{title}</div>
        {subtitle && <div style={{ fontSize: 12, color: "rgba(255,255,255,0.35)", marginTop: 0 }}>{subtitle}</div>}
      </div>}

      {allowCreate && (
        <button
          onClick={() => setCreateTaskOpen(true)}
          style={{ width: "100%", padding: "12px", borderRadius: 16, background: "linear-gradient(145deg, #1a1c20 0%, #121317 100%)", boxShadow: "0 8px 22px rgba(0,0,0,0.25)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", gap: 8, fontSize: 14, fontWeight: 800, marginBottom: 10 }}
          className="active:scale-[0.98] transition-transform"
        >
          <Plus size={18} color="#3b82f6" strokeWidth={3} />
          Add Your Task
        </button>
      )}

      {isLoading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: "30px 0" }}><Loader2 className="animate-spin text-white/20" /></div>
      ) : isError && !data ? (
        <div role="status" aria-live="polite" className="angular-page-card" style={{ width: "100%", boxSizing: "border-box", textAlign: "center", padding: "13px 12px", background: "#1E1E26", border: "none", boxShadow: "0 5px 14px rgba(0,0,0,0.16)", color: "rgba(255,255,255,0.52)", fontSize: 13, fontWeight: 650 }}>
          Tasks are temporarily unavailable. Retrying…
        </div>
      ) : tasks.length === 0 ? hideEmptyState ? null : (
        <div
          role="status"
          aria-live="polite"
          className="angular-page-card"
          style={{ width: "100%", boxSizing: "border-box", textAlign: "center", padding: "13px 12px", background: "#1E1E26", border: "none", boxShadow: "0 5px 14px rgba(0,0,0,0.16)", color: "rgba(255,255,255,0.52)", fontSize: 13, fontWeight: 650 }}
        >
          {kind === "social" || kind === "game" || kind === "website" ? "No task available" : "No partner tasks are available right now."}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {tasks.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              onGo={handleTaskSelect}
              showSponsoredLayout={kind === "social" || kind === "game"}
              directPending={directTaskId === task.id && !directClaimReady}
              directReady={directTaskId === task.id && directClaimReady}
              onClaimDirect={() => handleDirectClaim(task.id)}
            />
          ))}
        </div>
      )}

      <AdvertiserTaskSheet
        open={!!activeTask}
        task={activeTask as any}
        reward={activeTask?.rewardUSD ?? activeTask?.rewardGems ?? 0}
        onClose={() => setActiveTask(null)}
        onClaim={(id) => clickTaskMutation.mutate({ taskId: id, reward: Number(activeTask?.rewardUSD ?? activeTask?.rewardGems ?? 0) })}
        claiming={clickTaskMutation.isPending}
      />
      <CreatePanel open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} />
    </section>
  );
}
