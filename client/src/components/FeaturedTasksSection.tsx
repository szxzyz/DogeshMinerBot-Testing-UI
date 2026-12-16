import { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';
import CreatePanel from '@/components/CreatePanel';
import { useAdmin } from '@/hooks/useAdmin';

export default function FeaturedTasksSection() {
  const [createOpen, setCreateOpen] = useState(false);
  const { isAdmin } = useAdmin();

  return (
    <section className="featured-tasks-section" aria-labelledby="featured-tasks-title" style={{ marginBottom: 20 }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, margin: '0 2px 9px' }}>
        <h2 id="featured-tasks-title" style={{ margin: 0, color: '#fff', fontSize: 18, lineHeight: 1.1, fontWeight: 950, letterSpacing: '-0.025em' }}>Featured tasks</h2>
        {isAdmin && <button type="button" onClick={() => setCreateOpen(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '4px 0 4px 8px', border: 0, background: 'transparent', color: '#326B9C', fontSize: 12, fontWeight: 850, whiteSpace: 'nowrap', cursor: 'pointer' }}>Add task <ChevronRight size={15} /></button>}
      </header>
      <AdvertiserTaskFeed kind="all" title="Featured tasks" hideTitle featuredCarousel hideEmptyState />
      {isAdmin && <CreatePanel open={createOpen} onClose={() => setCreateOpen(false)} />}
    </section>
  );
}
