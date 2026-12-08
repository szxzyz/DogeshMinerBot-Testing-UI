import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Wallet, X } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { showNotification } from '@/components/AppNotification';

type Props = { open: boolean; onClose: () => void };

export default function PayoutHistoryPopup({ open, onClose }: Props) {
  const queryClient = useQueryClient();
  const [amountUsd, setAmountUsd] = useState('');
  const { data: user } = useQuery<any>({ queryKey: ['/api/auth/user'], enabled: open, retry: false });
  const { data: appSettings } = useQuery<any>({ queryKey: ['/api/app-settings'], enabled: open, retry: false, staleTime: 60000 });
  const { data: history } = useQuery<any>({ queryKey: ['/api/withdrawals'], enabled: open, retry: false });

  const minimumUsd = Math.max(0.0001, Number(appSettings?.minimumWithdrawalUSD || 1));
  const balanceUsd = Math.max(0, Number(user?.usdBalance || 0));
  const requestAmount = Number(amountUsd || 0);
  const canWithdraw = Number.isFinite(requestAmount) && requestAmount >= minimumUsd && requestAmount <= balanceUsd;
  const withdrawal = useMutation({
    mutationFn: async () => (await apiRequest('POST', '/api/payouts', { usdAmount: requestAmount })).json(),
    onSuccess: (result) => { if (!result.success) throw new Error(result.message); queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] }); queryClient.invalidateQueries({ queryKey: ['/api/withdrawals'] }); showNotification('USD withdrawal request sent to admin', 'success'); },
    onError: (error: any) => showNotification(error.message || 'Could not create withdrawal request', 'error'),
  });

  if (!open) return null;
  const payouts = history?.withdrawals || history?.payouts || [];

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 'calc(68px + env(safe-area-inset-bottom))' }}>
      <section onClick={(event) => event.stopPropagation()} style={{ width: '100%', maxWidth: 440, maxHeight: 'calc(100vh - 92px)', overflowY: 'auto', background: '#171717', borderRadius: '22px 22px 0 0', padding: '18px 18px 28px', color: '#EFEFEF', boxSizing: 'border-box' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}><div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800 }}><Wallet size={18} /> USD Withdrawal</div><button onClick={onClose} aria-label="Close" style={{ background: 'none', border: 0, color: '#EFEFEF' }}><X size={20} /></button></div>
        <div style={{ padding: 11, borderRadius: 10, background: 'rgba(255,255,255,0.05)', fontSize: 12, lineHeight: 1.5, marginBottom: 10 }}>Withdraw directly from your USD balance. Requests are reviewed by an admin.</div>
        <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: 'rgba(255,255,255,0.05)', fontSize: 12, lineHeight: 1.7 }}><div style={{ fontWeight: 800, marginBottom: 3 }}>Withdrawal amount</div><div style={{ color: 'rgba(255,255,255,0.65)', marginBottom: 7 }}>Available: ${balanceUsd.toFixed(4)} USD</div><input inputMode="decimal" type="number" min={minimumUsd} max={balanceUsd} step="0.0001" value={amountUsd} onChange={(event) => setAmountUsd(event.target.value)} placeholder={`Enter USD amount (minimum $${minimumUsd.toFixed(4)})`} style={{ width: '100%', height: 40, boxSizing: 'border-box', border: '1px solid rgba(255,255,255,0.15)', borderRadius: 8, padding: '0 10px', background: '#171717', color: '#EFEFEF', outline: 'none' }} /><div style={{ marginTop: 8 }}>Minimum: ${minimumUsd.toFixed(4)} USD</div></div>
        <button onClick={() => withdrawal.mutate()} disabled={!canWithdraw || withdrawal.isPending} style={{ width: '100%', height: 44, marginTop: 10, border: 0, borderRadius: 10, background: canWithdraw ? '#F9D601' : 'rgba(255,255,255,0.08)', color: '#EFEFEF', fontWeight: 900 }}>{withdrawal.isPending ? 'Submitting...' : 'Request USD Withdrawal'}</button>
        <div style={{ fontSize: 11, fontWeight: 800, color: 'rgba(255,255,255,0.7)', margin: '18px 0 4px' }}>Withdrawal History</div>
        {payouts.length === 0 ? <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.45)', padding: '18px 0' }}>No withdrawals yet</div> : payouts.map((item: any) => <div key={item.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.07)', fontSize: 12 }}><span>${Number(item.usdValue || item.amount || 0).toFixed(4)} USD</span><span>{item.status}</span></div>)}
      </section>
    </div>
  );
}
