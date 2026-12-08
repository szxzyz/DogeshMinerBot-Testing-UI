import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/hooks/useLanguage";
import GameWithdrawPopup from "@/components/GameWithdrawPopup";

interface User {
  id?: string;
  telegramId?: string;
  balance?: string;
  usdBalance?: string;
  firstName?: string;
  referralCode?: string;
  [key: string]: any;
}

interface BalanceBottomSheetProps {
  open: boolean;
  onClose: () => void;
}

export default function BalanceBottomSheet({ open, onClose }: BalanceBottomSheetProps) {
  const { user, isFetching, dataUpdatedAt } = useAuth();
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const { t } = useLanguage();
  // Prevent body scroll when sheet is open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => { document.body.style.overflow = ''; };
  }, [open]);

  // Balance calculations
  const typedUser = user as User;
  const balanceUSD = Number(typedUser?.usdBalance || 0);

  const isFirstLoad = isFetching && dataUpdatedAt === 0;

  return (
    <>
      <AnimatePresence>
        {open && (
          <>
            {/* Backdrop */}
            <motion.div
              key="balance-sheet-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={onClose}
              style={{
                position: 'fixed', inset: 0, zIndex: 50,
                background: 'rgba(0,0,0,0.72)',
                backdropFilter: 'blur(2px)',
              }}
            />

            {/* Sheet Panel */}
            <motion.div
              key="balance-sheet-panel"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 320, mass: 0.9 }}
              style={{
                position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 51,
                background: '#1A1A1A',
                borderTopLeftRadius: 24,
                borderTopRightRadius: 24,
                maxHeight: '90vh',
                overflowY: 'auto',
                paddingBottom: 'env(safe-area-inset-bottom, 20px)',
              }}
            >
              {/* Drag handle */}
              <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 12, paddingBottom: 4 }}>
                <div style={{ width: 36, height: 4, borderRadius: 2, background: 'rgba(255,255,255,0.18)' }} />
              </div>

              {/* Close button */}
              <button
                onClick={onClose}
                style={{
                  position: 'absolute', top: 14, right: 16,
                  background: 'rgba(255,255,255,0.08)', border: 'none',
                  width: 30, height: 30, borderRadius: '50%',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: 'pointer', color: 'rgba(255,255,255,0.6)',
                }}
                className="active:scale-90 transition-transform"
              >
                <X size={16} />
              </button>

              {/* The App Core image */}
              <div style={{ paddingLeft: 20, paddingRight: 20, paddingTop: 8, paddingBottom: 4 }}>
                <img
                  src="/the-app-core.jpg"
                  alt="The App Core"
                  style={{
                    width: '100%',
                    borderRadius: 16,
                    objectFit: 'cover',
                    maxHeight: 120,
                    display: 'block',
                  }}
                />
              </div>

              {/* USD balance and withdrawal */}
              <div style={{ padding: '20px 20px 0' }}>
                <p style={{
                  fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.38)',
                  textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 2,
                }}>
                  {t('balance')}
                </p>

                {/* Canonical USD balance */}
                <div style={{ marginBottom: 6, minHeight: 52 }}>
                  {isFirstLoad ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, height: 52 }}>
                      <div style={{
                        width: 140, height: 40, borderRadius: 8,
                        background: 'rgba(255,255,255,0.08)',
                        animation: 'pulse 1.5s ease-in-out infinite',
                      }} />
                      <style>{`@keyframes pulse{0%,100%{opacity:.4}50%{opacity:.9}}`}</style>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                      <span style={{
                        fontSize: 44,
                        fontWeight: 800,
                        color: '#EFEFEF',
                        fontFamily: "Roboto Mono",
                        letterSpacing: '-1.5px',
                        fontVariantNumeric: 'tabular-nums',
                        lineHeight: 1,
                      }}>
                        ${balanceUSD.toFixed(4)}
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 700, color: 'rgba(255,255,255,0.45)' }}>USD</span>
                    </div>
                  )}
                </div>



                {/* Action buttons */}
                <div style={{ display: 'flex', gap: 10, marginBottom: 24 }}>
                  <button
                    onClick={() => { onClose(); setWithdrawOpen(true); }}
                    className="btn-primary active:scale-95 transition-transform"
                    style={{
                      flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      padding: '12px 0', borderRadius: 12, fontSize: 14, fontWeight: 700,
                      cursor: 'pointer', letterSpacing: '0.03em',
                    }}
                  >
                    {t('withdraw_upper')}
                  </button>

                </div>

              </div>

              {/* bottom padding for safe area */}
              <div style={{ height: 20 }} />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <GameWithdrawPopup open={withdrawOpen} onClose={() => setWithdrawOpen(false)} userBalance={balanceUSD} />
    </>
  );
}
