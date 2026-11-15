import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { formatCurrency } from "@/lib/utils";

export type NotificationType = "success" | "error" | "info" | "destructive";

interface NotificationData {
  message: string | React.ReactNode;
  type?: NotificationType;
  amount?: number;
  duration?: number;
  isReward?: boolean;
}

let notificationQueue: NotificationData[] = [];
let isDisplaying = false;
let recentNotifications: Map<string, number> = new Map();
// Module-level setter refs so the visibilitychange handler can call them
// without capturing stale closures from the initial useEffect run.
let _setMessage: ((m: string | React.ReactNode) => void) | null = null;
let _setType: ((t: NotificationType) => void) | null = null;
let _setIsReward: ((v: boolean) => void) | null = null;
let _setIsVisible: ((v: boolean) => void) | null = null;

const DUPLICATE_PREVENTION_WINDOW = 2000; // 2 seconds
const MIN_NOTIFICATION_DURATION = 3000; // Keep notifications readable for at least 3 seconds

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
  _setIsReward?.(notification.isReward === true);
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
  const [isRewardMessage, setIsRewardMessage] = useState(false);

  useEffect(() => {
    // Expose setters to module scope so showNextNotification (now module-level)
    // can call them without stale closure issues.
    _setMessage = setMessage;
    _setType = setType;
    _setIsReward = setIsRewardMessage;
    _setIsVisible = setIsVisible;

    const handleNotification = (event: CustomEvent<NotificationData>) => {
      const { message: msg, type: notifType, amount, duration } = event.detail;
      let finalMessage = msg;
      const parsedReward = typeof msg === "string"
        ? msg.match(/(?:\+\s*)?(\d[\d,]*(?:\.\d+)?)\s*(?:gold|gems?)\b/i)
        : null;
      const parsedAmount = parsedReward ? Number(parsedReward[1].replace(/,/g, "")) : undefined;
      const rewardAmount = amount !== undefined ? Number(amount) : parsedAmount;
      const isReward = notifType === "success" && rewardAmount !== undefined && Number.isFinite(rewardAmount) && rewardAmount > 0;

      if (isReward) {
        finalMessage = (
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
            <span>Received {formatCurrency(rewardAmount!, false)}</span>
            <img src="/assets/gem-icon.png" alt="Gold" aria-hidden="true" style={{ width: 20, height: 20, objectFit: "contain" }} />
          </span>
        );
      } else if (amount !== undefined && Number.isFinite(Number(amount)) && Number(amount) > 0) {
        finalMessage = `${msg} +${formatCurrency(amount, false)}`;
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
      
      notificationQueue.push({ message: finalMessage, type: notifType, duration, isReward });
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
      _setIsReward = null;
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

  const notificationElement = (
    <div 
      className="fixed left-1/2 z-[99999] px-4 py-2.5 rounded-xl shadow-2xl text-white font-medium text-sm flex items-center gap-2 w-fit max-w-[92vw]"
      style={{
        backgroundColor: '#1E1E26',
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 92px)',
        transform: 'translateX(-50%)',
        pointerEvents: 'auto',
      }}
    >
      {!isRewardMessage && <div className="flex items-center justify-center w-6 h-6 rounded-full bg-white/20 flex-shrink-0">{getIcon()}</div>}
      <div className={isRewardMessage ? "min-w-0" : "min-w-0 break-words whitespace-normal leading-5 max-h-20 overflow-y-auto"}>{message}</div>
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
