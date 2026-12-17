import { useEffect, useState } from "react";
import { CloudOff } from "lucide-react";

// Reference-style offline pill ("No internet connection · Retry").
// Shows only while the browser reports offline; Retry reloads the app.
export default function NetworkToast() {
  const [offline, setOffline] = useState(() => typeof navigator !== "undefined" && !navigator.onLine);

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div role="status" aria-live="polite" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: 92, zIndex: 2000, display: "flex", alignItems: "center", gap: 10, background: "#17212C", border: "1px solid rgba(233,182,77,0.45)", borderRadius: 999, padding: "9px 16px", boxShadow: "0 12px 30px rgba(0,0,0,0.5)" }}>
      <CloudOff size={16} color="#E9B64D" />
      <span style={{ color: "#fff", fontSize: 12.5, fontWeight: 800, whiteSpace: "nowrap" }}>No internet connection</span>
      <button type="button" onClick={() => window.location.reload()} style={{ border: "none", background: "none", color: "#E9B64D", fontSize: 12.5, fontWeight: 950, cursor: "pointer", padding: 0 }}>
        Retry
      </button>
    </div>
  );
}
