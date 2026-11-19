import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import DailyCheckinSheet from '@/components/DailyCheckinSheet';

interface DailyCheckinAutoPromptProps {
  adsgramBlockId?: string;
  onOpenChange?: (open: boolean) => void;
  onStatusReady?: () => void;
}

export default function DailyCheckinAutoPrompt({
  adsgramBlockId,
  onOpenChange,
  onStatusReady,
}: DailyCheckinAutoPromptProps) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  const initialPromptEvaluated = useRef(false);
  const statusReadyReported = useRef(false);
  const { data: status, isFetched } = useQuery<any>({
    queryKey: ['/api/daily-checkin/status'],
    queryFn: async () => {
      const response = await fetch('/api/daily-checkin/status', { credentials: 'include' });
      if (!response.ok) throw new Error('Unable to load check-in status');
      return response.json();
    },
    retry: false,
  });

  const dayIndex = Math.min(6, Math.max(0, Number(status?.dayIndex) || 0));
  const streak = Math.max(0, Number(status?.streak) || 0);
  const alreadyClaimedToday = Boolean(status?.alreadyClaimedToday);

  useEffect(() => {
    if (!isFetched || statusReadyReported.current) return;
    statusReadyReported.current = true;
    onStatusReady?.();
  }, [isFetched, onStatusReady]);

  useEffect(() => {
    if (!status || initialPromptEvaluated.current) return;

    const evaluateInitialOpen = () => {
      if (initialPromptEvaluated.current || document.visibilityState !== 'visible') return;
      initialPromptEvaluated.current = true;
      document.removeEventListener('visibilitychange', evaluateInitialOpen);
      if (!alreadyClaimedToday) setOpen(true);
    };

    evaluateInitialOpen();
    if (!initialPromptEvaluated.current) {
      document.addEventListener('visibilitychange', evaluateInitialOpen);
      return () => document.removeEventListener('visibilitychange', evaluateInitialOpen);
    }
  }, [status, alreadyClaimedToday]);

  useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  return (
    <DailyCheckinSheet
      open={open}
      onClose={() => setOpen(false)}
      streak={streak}
      dayIndex={dayIndex}
      alreadyClaimedToday={alreadyClaimedToday}
      adsgramBlockId={adsgramBlockId || ''}
      onClaimed={() => {
        setOpen(false);
        queryClient.invalidateQueries({ queryKey: ['/api/daily-checkin/status'] });
        queryClient.invalidateQueries({ queryKey: ['/api/auth/user'] });
        queryClient.invalidateQueries({ queryKey: ['/api/missions/status'] });
      }}
    />
  );
}
