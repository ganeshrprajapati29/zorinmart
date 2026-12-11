import { useState } from 'react';
import { ZoomIn } from 'lucide-react';
import { SmartImage } from '@/components/ui/SmartImage';
import { cn } from '@/lib/formatters';

/** Main image with hover zoom (pointer devices) and a thumbnail rail. */
export function ProductGallery({ images = [], title, representative }) {
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(null);
  const current = images[active] || images[0];

  const onMove = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
  };

  return (
    <div className="flex flex-col-reverse gap-3 self-start sm:flex-row sm:items-start lg:sticky lg:top-16">
      {images.length > 1 && (
        <ul className="flex gap-2 sm:flex-col" aria-label="Product images">
          {images.map((img, i) => (
            <li key={img.url + i}>
              <button type="button" onClick={() => setActive(i)} aria-label={`Show image ${i + 1}`} aria-current={i === active} className={cn('size-16 overflow-hidden rounded-lg border-2 transition', i === active ? 'border-cta' : 'border-line hover:border-navy-800')}>
                <SmartImage src={img.url} alt="" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <figure className="m-0 w-full min-w-0 flex-1">
      <div
        className="group relative aspect-square w-full cursor-zoom-in overflow-hidden rounded-xl border border-line bg-gray-50"
        onMouseMove={onMove}
        onMouseLeave={() => setZoom(null)}
      >
        <SmartImage
          src={current?.url}
          alt={current?.alt || title}
          eager
          className="size-full object-contain transition-transform duration-200"
          style={zoom ? { transform: 'scale(1.9)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
        />
        <span className="pointer-events-none absolute right-3 bottom-3 hidden items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-muted shadow-sm group-hover:opacity-0 sm:flex">
          <ZoomIn className="size-3.5" aria-hidden /> Hover to zoom
        </span>
      </div>
      {(representative || current?.credit) && (
        <figcaption className="mt-1.5 text-[11px] leading-snug text-muted">
          {representative && <span className="font-medium">Representative image. </span>}
          {current?.credit && (
            <>
              Photo: {current.creditUrl ? <a href={current.creditUrl} target="_blank" rel="noopener noreferrer nofollow" className="underline hover:text-ink">{current.credit}</a> : current.credit}
            </>
          )}
        </figcaption>
      )}
      </figure>
    </div>
  );
}
