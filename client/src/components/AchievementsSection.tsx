import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Lock } from 'lucide-react';
import { apiRequest } from '@/lib/queryClient';
import { showNotification } from '@/components/AppNotification';

interface UserAchievement {
  id: string;
  title: string;
  description: string | null;
  icon: string | null;
  metric: string;
  threshold: number;
  rewardGram: string;
  isActive: boolean;
  progress: number;
  unlocked: boolean;
  claimed: boolean;
  claimedAt: string | null;
  canClaim: boolean;
}

export default function AchievementsSection() {
  const queryClient = useQueryClient();
  const { data } = useQuery<{ success: boolean; enabled: boolean; achievements: UserAchievement[] }>({
    queryKey: ['/api/achievements'],
    queryFn: async () => (await apiRequest('GET', '/api/achievements')).json(),
    retry: false,
    staleTime: 30_000,
  });

  const claimMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await apiRequest('POST', `/api/achievements/${encodeURIComponent(id)}/claim`);
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload?.success !== true) throw new Error(payload?.message || 'Could not claim achievement');
      return payload;
    },
    onSuccess: (payload: any) => {
      showNotification(`Achievement reward claimed: ${Number(payload.reward || 0).toFixed(4)} GRAM`, 'success');
      queryClient.invalidateQueries({ queryKey: ['/api/achievements'] });
      queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
    },
    onError: (error: Error) => showNotification(error.message, 'error'),
  });

  const items = data?.achievements || [];
  if (data && data.enabled === false) return null;
  if (!items.length) return null;

  return (
    <section id="achievements" aria-label="Achievements" style={{ marginBottom: 20, scrollMarginTop: 12 }}>
      <h2 style={{ margin: '0 4px 9px', color: '#fff', fontSize: 15, lineHeight: 1.1, fontWeight: 950, letterSpacing: '0.04em' }}>ACHIEVEMENTS</h2>
      <div className="angular-page-card" style={{ padding: '10px 12px', border: 'none' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          {items.map((item) => {
            const reward = Number(item.rewardGram || 0);
            const percent = item.threshold > 0 ? Math.min(100, (item.progress / item.threshold) * 100) : 0;
            const dim = item.claimed ? false : !item.unlocked;
            return (
              <article key={item.id} aria-label={item.title} style={{ minWidth: 0, padding: '9px 9px 8px', borderRadius: 14, background: '#17212C', border: item.unlocked && !item.claimed ? '1px solid rgba(233,182,77,0.38)' : '1px solid rgba(255,255,255,0.06)', opacity: dim ? 0.62 : 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span aria-hidden="true" style={{ width: 28, height: 28, flexShrink: 0, borderRadius: 9, display: 'grid', placeItems: 'center', fontSize: 15, background: item.unlocked ? 'linear-gradient(135deg, #25527C, #326B9C)' : '#1E2A36' }}>
                    {item.unlocked ? (item.icon || '🏅') : <Lock size={13} color="rgba(255,255,255,0.55)" />}
                  </span>
                  <span style={{ minWidth: 0, color: '#F2F5F8', fontSize: 11, lineHeight: 1.2, fontWeight: 850, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.title}</span>
                </div>
                <div style={{ height: 5, borderRadius: 999, overflow: 'hidden', background: 'rgba(0,0,0,0.35)' }}>
                  <div style={{ width: `${percent}%`, height: '100%', background: item.unlocked ? '#E9B64D' : '#326B9C', borderRadius: 999 }} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ color: '#9AA8B6', fontSize: 9, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{Math.min(item.progress, item.threshold).toLocaleString()}/{item.threshold.toLocaleString()}</span>
                  <span style={{ color: reward > 0 ? '#E9B64D' : '#9AA8B6', fontSize: 9, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{reward > 0 ? `${reward.toFixed(4)} GRAM` : 'Soon'}</span>
                </div>
                {item.claimed ? (
                  <span style={{ alignSelf: 'stretch', textAlign: 'center', padding: '4px 0', borderRadius: 999, background: 'rgba(32,217,135,0.14)', color: '#20D987', fontSize: 10, fontWeight: 900 }}>Claimed ✓</span>
                ) : item.canClaim ? (
                  <button type="button" onClick={() => claimMutation.mutate(item.id)} disabled={claimMutation.isPending} className="angular-cut-control" style={{ alignSelf: 'stretch', minHeight: 26, border: 0, borderRadius: 999, background: 'linear-gradient(90deg, #25527C, #326B9C)', color: '#fff', fontSize: 10, fontWeight: 900, cursor: claimMutation.isPending ? 'default' : 'pointer' }}>{claimMutation.isPending ? '…' : 'Claim'}</button>
                ) : (
                  <span style={{ alignSelf: 'stretch', textAlign: 'center', padding: '4px 0', borderRadius: 999, background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.45)', fontSize: 10, fontWeight: 800 }}>{!item.unlocked ? 'Locked' : 'Soon'}</span>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
