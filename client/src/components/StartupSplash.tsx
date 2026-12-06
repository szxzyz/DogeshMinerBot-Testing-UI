import type { ReactNode } from "react";

export const APP_BOOT_STARTED_AT = Date.now();
export const APP_SPLASH_MIN_DURATION_MS = 2500;

export default function StartupSplash({ children }: { children?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[9999] flex min-h-screen items-center justify-center overflow-hidden bg-black px-6 text-center">
      <div className="relative flex flex-col items-center">
        <img src="/ad2cash-loading.png" alt="Ad2Cash logo" className="h-32 w-32 rounded-full object-cover" />
        <h1 className="mt-7 text-3xl font-black tracking-tight text-white">Ad2Cash</h1>
        <p className="mt-2 text-sm font-semibold text-white/70">Watch ads &amp; earn USDT</p>
        {children}
      </div>
    </div>
  );
}
