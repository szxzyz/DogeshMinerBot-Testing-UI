import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatUserReward } from "@/lib/rewardFormat";

export type NotificationType = "success" | "error" | "info" | "destructive";

interface NotificationData {
  message: string | React.ReactNode;
  type?: NotificationType;
  amount?: number;
  duration?: number;
}

let notificationQueue: NotificationData[] = [];
let isDisplaying = false;
let recentNotifications: Map<string, number> = new Map();
// Module-level setter refs so the visibilitychange handler can call them
// without capturing stale closures from the initial useEffect run.
let _setMessage: ((m: string | React.ReactNode) => void) | null = null;
let _setType: ((t: NotificationType) => void) | null = null;
let _setIsVisible: ((v: boolean) => void) | null = null;

const DUPLICATE_PREVENTION_WINDOW = 2000; // 2 seconds
const MIN_NOTIFICATION_DURATION = 3000; // Keep notifications readable for at least 3 seconds

function renderRewardAmounts(message: string | React.ReactNode): React.ReactNode {
  if (typeof message !== "string") return message;
  const pattern = /(?:\+\s*)?(?:\$\s*)?\d[\d,]*(?:\.\d+)?\s*(?:USD|Gold|Gems?|SWAG|TON)\b/gi;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(message)) !== null) {
    if (match.index > cursor) parts.push(message.slice(cursor, match.index));
    parts.push(<span key={`${match.index}-${match[0]}`} className="reward-amount-green">{match[0]}</span>);
    cursor = match.index + match[0].length;
  }
  if (cursor === 0) return message;
  if (cursor < message.length) parts.push(message.slice(cursor));
  return <>{parts}</>;
}

function showNextNotification() {
  if (notificationQueue.length === 0 || isDisplaying) return;
  // Root cause of Issue 3: when the Telegram mini-app is backgrounded (user
  // watching an ad), the notification timer fires and the toast appears and
  // disappears while the screen is off. On return the user sees nothing.
  // Fix: defer display until the document is visible again.
  if (document.hidden) return;

  isDisplaying = true;
  const notification = notificationQueue.shift()!;

  _setMessage?.(notification.message);
  _setType?.(notification.type || "success");
  _setIsVisible?.(true);

  const displayDuration = Math.max(notification.duration ?? MIN_NOTIFICATION_DURATION, MIN_NOTIFICATION_DURATION);

  setTimeout(() => {
    _setIsVisible?.(false);
    setTimeout(() => {
      isDisplaying = false;
      showNextNotification();
    }, 300);
  }, displayDuration);
}

export default function AppNotification() {
  const [isVisible, setIsVisible] = useState(false);
  const [message, setMessage] = useState<string | React.ReactNode>("");
  const [type, setType] = useState<NotificationType>("success");

  useEffect(() => {
    // Expose setters to module scope so showNextNotification (now module-level)
    // can call them without stale closures from the initial useEffect run.
    _setMessage = setMessage;
    _setType = setType;
    _setIsVisible = setIsVisible;

    const handleNotification = (event: CustomEvent<NotificationData>) => {
      const { message: msg, type: notifType, amount, duration } = event.detail;
      let finalMessage = msg;
      const suppliedUsd = amount !== undefined ? Number(amount) : NaN;
      const messageIncludesUsdAmount = typeof msg === "string" && /\$\s*\d[\d,]*(?:\.\d+)?\s*USD\b/i.test(msg);
      const isRewardMessage = typeof msg === "string" && /\b(earned|claimed|reward|bonus|received)\b/i.test(msg);
      const legacyGoldReward = isRewardMessage && typeof msg === "string"
        ? msg.match(/(?:\+\s*)?(\d[\d,]*(?:\.\d+)?)\s*(?:gold|gems?)\b/i)
        : null;

      if (notifType === "success" && legacyGoldReward && typeof msg === "string") {
        const legacyUnits = Number(legacyGoldReward[1].replace(/,/g, ""));
        if (Number.isFinite(legacyUnits)) {
          const usdEquivalent = Number.isFinite(suppliedUsd) && suppliedUsd > 0 ? suppliedUsd : legacyUnits / 100_000;
          finalMessage = msg.replace(legacyGoldReward[0], `$${formatUserReward(usdEquivalent)} USD`);
        }
      } else if (notifType === "success" && Number.isFinite(suppliedUsd) && suppliedUsd > 0 && !messageIncludesUsdAmount) {
        finalMessage = (
          <span className="inline-flex items-center gap-1 whitespace-nowrap">
            <span>{msg}</span><span className="reward-amount-green">+${formatUserReward(suppliedUsd)} USD</span>
          </span>
        );
      }
      
      // Check for duplicate notification
      const notificationKey = typeof finalMessage === 'string' 
        ? `${finalMessage}-${notifType}`
        : `node-${Date.now()}-${notifType}`; // Skip deduplication for nodes or use a timestamp
      const now = Date.now();
      const lastShown = recentNotifications.get(notificationKey);
      
      if (lastShown && (now - lastShown) < DUPLICATE_PREVENTION_WINDOW) {
        return;
      }
      
      recentNotifications.set(notificationKey, now);
      
      // Clean up old entries (older than 5 seconds)
      for (const [key, timestamp] of Array.from(recentNotifications.entries())) {
        if (now - timestamp > 5000) {
          recentNotifications.delete(key);
        }
      }
      
      notificationQueue.push({ message: finalMessage, type: notifType, duration });
      showNextNotification();
    };

    // When the user returns from background (e.g. after watching an ad), drain
    // any queued notifications that were deferred because the doc was hidden.
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        showNextNotification();
      }
    };

    window.addEventListener('appNotification', handleNotification as EventListener);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    
    return () => {
      window.removeEventListener('appNotification', handleNotification as EventListener);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      _setMessage = null;
      _setType = null;
      _setIsVisible = null;
    };
  }, []);

  if (!isVisible) return null;

  const getIcon = () => {
    switch (type) {
      case "success":
        return "✓";
      case "error":
        return "✕";
      case "info":
        return "ℹ";
      default:
        return "✓";
    }
  };

  const getIconStyle = () => ({
    backgroundColor: type === "success" ? "rgba(244, 206, 72, 0.20)" : type === "error" || type === "destructive" ? "rgba(248, 113, 113, 0.20)" : "rgba(96, 165, 250, 0.20)",
    color: type === "success" ? "#f4ce48" : type === "error" || type === "destructive" ? "#f87171" : "#60a5fa",
    border: "1px solid rgba(255,255,255,0.08)",
    fontSize: 16,
    fontWeight: 900,
  } as const);

  const notificationElement = (
    <div 
      className="angular-page-card fixed left-1/2 z-[99999] px-4 py-3 text-white font-semibold text-sm flex items-center gap-3 w-[min(92vw,420px)] max-w-[92vw]"
      style={{
        backgroundColor: '#1E1E26',
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 92px)',
        transform: 'translateX(-50%)',
        pointerEvents: 'auto',
        border: '1px solid rgba(255,255,255,0.20)',
        boxShadow: '0 12px 32px rgba(0,0,0,0.62), 0 0 0 1px rgba(255,255,255,0.04)',
      }}
    >
      <div className="flex items-center justify-center w-7 h-7 rounded-full flex-shrink-0" style={getIconStyle()}>{getIcon()}</div>
      <div className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap leading-5">{type === "success" ? renderRewardAmounts(message) : message}</div>
    </div>
  );

  return createPortal(notificationElement, document.body);
}

export function showNotification(message: string | React.ReactNode, type: NotificationType = "success", amount?: number, duration?: number) {
  const event = new CustomEvent('appNotification', { 
    detail: { message, type, amount, duration } 
  });
  window.dispatchEvent(event);
}
