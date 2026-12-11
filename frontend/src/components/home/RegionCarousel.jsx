import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SmartImage } from '@/components/ui/SmartImage';
import { cn } from '@/lib/formatters';

export function RegionCarousel({ regions = [], title = 'Find Products By Region', subtitle }) {
  const track = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return undefined;
    const update = () => setEdges({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
    update();
    el.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      el.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [regions.length]);

  const go = (dir) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' });
  };
  if (!regions.length) return null;

  const arrow = 'grid size-10 place-items-center rounded-full border border-line bg-white text-navy-800 shadow-sm transition hover:border-navy-800 hover:bg-navy-800 hover:text-white disabled:pointer-events-none disabled:opacity-35';
  return (
    <section className="container-page py-10 sm:py-12" aria-labelledby="regions-heading">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h2 id="regions-heading" className="text-2xl font-extrabold tracking-tight text-navy-800 sm:text-[28px]">{title}</h2>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" className={arrow} onClick={() => go(-1)} disabled={edges.start} aria-label="Previous regions"><ChevronLeft className="size-5" /></button>
          <button type="button" className={arrow} onClick={() => go(1)} disabled={edges.end} aria-label="Next regions"><ChevronRight className="size-5" /></button>
        </div>
      </div>
      <ul ref={track} className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto scroll-smooth px-4 pb-2 sm:scroll-px-6 lg:scroll-px-0 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        {regions.map((r) => (
          <li key={r.slug} className="w-[150px] shrink-0 snap-start sm:w-[180px] lg:w-[calc((100%-6*16px)/7)]">
            <Link to={`/regions/${r.slug}`} className="group relative block aspect-[4/5] overflow-hidden rounded-xl">
              <SmartImage src={r.image} alt="" className="size-full object-cover transition duration-500 group-hover:scale-110" />
              <span className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/25 to-transparent" aria-hidden />
              <span className="absolute inset-x-0 bottom-0 p-3">
                <span className="block text-[15px] leading-tight font-bold text-white">{r.name}</span>
                <span className={cn('mt-0.5 block text-xs text-white/75')}>{r.productCount} products</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
