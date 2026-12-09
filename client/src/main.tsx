import { createRoot } from "react-dom/client";
import { Buffer } from "buffer";
import "./index.css";
import "./ad2cash-ticker.css";
import "./xmethod-theme.css";
import TurnstileGate from "./components/TurnstileGate";

const browserGlobal = globalThis as typeof globalThis & { Buffer?: typeof Buffer };
browserGlobal.Buffer ??= Buffer;

// Telegram WebApp SDK is also loadable in ordinary browsers, so its presence,
// platform, or version alone does not prove the app was opened inside Telegram.
// A real Mini App launch provides signed initData, which the API verifies too.
const tg = (window as any).Telegram?.WebApp;
const isTelegram = typeof tg?.initData === "string" && tg.initData.trim().length > 0;

if (!isTelegram && process.env.NODE_ENV === "production") {
  document.body.innerHTML = `
    <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; box-sizing: border-box; background: #171717; color: #EFEFEF; font-family: 'Roboto Mono', monospace; text-align: center; padding: 24px;">
      <h1 style="font-size: 24px; margin-bottom: 10px;">Ad2Cash is available in Telegram</h1>
      <p style="font-size: 16px; line-height: 1.6; color: rgba(255,255,255,.72);">Open the Ad2Cash Mini App from Telegram to continue.</p>
    </div>
  `;
} else {
  // Security: Human Interaction Tracking
let interactionEntropy = 0;
let lastHeartbeat = Date.now();

if (typeof window !== 'undefined') {
  window.addEventListener('mousemove', () => { interactionEntropy += 0.01; });
  window.addEventListener('click', () => { interactionEntropy += 1; });
  window.addEventListener('touchstart', () => { interactionEntropy += 0.5; });
  
  // Focus check
  window.addEventListener('blur', () => { interactionEntropy = 0; });

  // Refresh heartbeat immediately when the user returns to the app — critical
  // for ad watching, where the app goes to the background for 20+ seconds
  // and the server rejects the reward claim if heartbeat > 20s old.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      lastHeartbeat = Date.now();
    }
  });
  window.addEventListener('focus', () => {
    lastHeartbeat = Date.now();
  });

  // Heartbeat loop
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      lastHeartbeat = Date.now();
    }
  }, 5000);
}

// Global fetch wrapper to inject security proof
const originalFetch = window.fetch;
window.fetch = async (...args) => {
  const [url, config = {}] = args as [string, RequestInit];
  const isApi = typeof url === 'string' && url.includes('/api/');
  
  if (isApi) {
    const headers = new Headers(config.headers || {});
    headers.set('x-interaction-proof', JSON.stringify({
      entropy: Math.floor(interactionEntropy),
      timestamp: Date.now(),
      heartbeat: lastHeartbeat,
      visible: document.visibilityState === 'visible'
    }));
    config.headers = headers;
  }
  
  return originalFetch(url, config);
};

// Block the custom context menu app-wide, but not on text inputs — some
// mobile WebViews route the long-press "Paste" popover through the same
// `contextmenu` event, so blocking it unconditionally also blocked paste.
document.addEventListener("contextmenu", (e) => {
  const tag = (e.target as HTMLElement)?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  e.preventDefault();
});

// Anti-leak: prevent long-press text selection everywhere except real
// input fields (promo code etc. keep copy/paste working there).
document.addEventListener("selectstart", (e) => {
  const tag = (e.target as HTMLElement)?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  e.preventDefault();
});

// Anti-leak: prevent image drag (desktop) and long-press image save
document.addEventListener("dragstart", (e) => {
  if ((e.target as HTMLElement)?.tagName === "IMG") e.preventDefault();
});

document.addEventListener("DOMContentLoaded", () => {
  document.body.style.webkitUserSelect = "none";
  document.body.style.userSelect = "none";
  document.body.style.webkitTouchCallout = "none";

  // Anti-leak: mark every image non-draggable / non-saveable.
  const markImage = (img: HTMLImageElement) => {
    img.setAttribute("draggable", "false");
    img.setAttribute("ondragstart", "return false");
  };
  document.querySelectorAll("img").forEach(markImage);
  // Also catch images injected later by React / lazy loading
  new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((node) => {
        if ((node as HTMLElement).tagName === "IMG") markImage(node as HTMLImageElement);
        if ((node as HTMLElement).querySelectorAll) {
          (node as HTMLElement).querySelectorAll("img").forEach(markImage);
        }
      });
    }
  }).observe(document.body, { childList: true, subtree: true });
});

void import("./App")
  .then(({ default: App }) => {
    createRoot(document.getElementById("root")!).render(
      <TurnstileGate><App /></TurnstileGate>,
    );
  })
  .catch((error) => {
    console.error("App bootstrap failed:", error);
    const root = document.getElementById("root");
    if (root) root.textContent = "Unable to load the app. Please reopen it from Telegram.";
  });
}
