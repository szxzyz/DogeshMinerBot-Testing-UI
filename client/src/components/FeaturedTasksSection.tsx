import { ChevronRight } from 'lucide-react';
import { useLocation } from 'wouter';
import AdvertiserTaskFeed from '@/components/AdvertiserTaskFeed';

export default function FeaturedTasksSection() {
  const [, setLocation] = useLocation();

  return (
    <section className="featured-tasks-section" aria-labelledby="featured-tasks-title" style={{ marginBottom: 20 }}>
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, margin: '0 2px 9px' }}>
        <h2 id="featured-tasks-title" style={{ margin: 0, color: '#EFEFEF', fontSize: 18, lineHeight: 1.1, fontWeight: 950, letterSpacing: '-0.025em' }}>Featured tasks</h2>
        <button type="button" onClick={() => setLocation('/?section=all-tasks')} style={{ display: 'inline-flex', alignItems: 'center', gap: 3, padding: '4px 0 4px 8px', border: 0, background: 'transparent', color: '#6B94FF', fontSize: 12, fontWeight: 850, whiteSpace: 'nowrap', cursor: 'pointer' }}>Add task <ChevronRight size={15} /></button>
      </header>
      <AdvertiserTaskFeed kind="all" title="Featured tasks" hideTitle featuredCarousel hideEmptyState />
    </section>
  );
}
