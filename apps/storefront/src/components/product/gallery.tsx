'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { Dialog } from '@/components/ui/dialog';
import { ChevronLeft, ChevronRight, CloseIcon, ExpandIcon, SnowflakeIcon } from '@/components/ui/icons';
import { cx } from '@/lib/format';

export interface GalleryImage { id: string; url: string; alt: string }

/** Galerie : miniatures, zoom au survol (desktop), plein écran, flèches clavier et balayage tactile. */
export function Gallery({ images, activeId }: { images: GalleryImage[]; activeId?: string }) {
  const t = useTranslations('product');
  const [i, setI] = useState(0);
  const [full, setFull] = useState(false);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const touch = useRef<number | null>(null);
  useEffect(() => {
    if (!activeId) return;
    const idx = images.findIndex((im) => im.id === activeId);
    if (idx >= 0) setI(idx);
  }, [activeId, images]);
  if (!images.length)
    return (
      <div className="flex aspect-square items-center justify-center rounded-lg bg-frost text-line-strong">
        <SnowflakeIcon size={64} />
      </div>
    );
  const go = (d: number) => setI((x) => (x + d + images.length) % images.length);
  const img = images[i]!;
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
  };
  return (
    <section aria-label={t('gallery')} aria-roledescription="carousel" onKeyDown={onKey} className="min-w-0 lg:sticky lg:top-36 lg:self-start short:static">
      {/* Au-delà de 768 px, l'image carrée ne dépasse jamais la hauteur de l'écran (miniatures : 5,75 rem). */}
      <div className="mx-auto flex flex-col-reverse gap-3 md:max-w-[max(26rem,calc(100dvh-5rem))] md:flex-row">
        {images.length > 1 ? (
          <ul className="flex shrink-0 gap-2 overflow-x-auto p-0.5 md:max-h-[560px] md:flex-col md:overflow-y-auto" aria-label={t('gallery')}>
            {images.map((im, idx) => (
              <li key={im.id}>
                <button type="button" onClick={() => setI(idx)} aria-current={idx === i} aria-label={t('image', { index: idx + 1, total: images.length })} className={cx('relative block size-16 shrink-0 overflow-hidden rounded-md bg-frost ring-2 transition md:size-20', idx === i ? 'ring-navy' : 'ring-transparent hover:ring-line-strong')}>
                  <Image src={im.url} alt="" fill sizes="80px" className="object-cover" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <div
          className="relative aspect-square w-full min-w-0 cursor-zoom-in self-start overflow-hidden rounded-lg bg-frost md:w-auto md:flex-1"
          onPointerMove={(e) => {
            if (e.pointerType !== 'mouse') return;
            const r = e.currentTarget.getBoundingClientRect();
            setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
          }}
          onPointerLeave={() => setZoom(null)}
          onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
          onTouchEnd={(e) => {
            if (touch.current == null) return;
            const dx = (e.changedTouches[0]?.clientX ?? 0) - touch.current;
            if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1);
            touch.current = null;
          }}
        >
          <Image
            src={img.url}
            alt={img.alt}
            fill
            priority
            sizes="(min-width:980px) 50vw, 100vw"
            className="object-cover transition-transform duration-200"
            style={zoom ? { transform: 'scale(1.8)', transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
          />
          <p className="sr-only" aria-live="polite">{t('image', { index: i + 1, total: images.length })}</p>
          <button type="button" onClick={() => setFull(true)} className="absolute right-3 top-3 inline-flex size-11 items-center justify-center rounded-full bg-white/90 text-navy shadow-sm ring-1 ring-line hover:bg-white" aria-label={t('fullscreen')}>
            <ExpandIcon size={18} />
          </button>
          {images.length > 1 ? (
            <>
              <button type="button" onClick={() => go(-1)} className="absolute left-3 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy shadow-sm ring-1 ring-line" aria-label={t('prevImage')}><ChevronLeft size={18} /></button>
              <button type="button" onClick={() => go(1)} className="absolute right-3 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-navy shadow-sm ring-1 ring-line" aria-label={t('nextImage')}><ChevronRight size={18} /></button>
            </>
          ) : null}
        </div>
      </div>
      <Dialog open={full} onClose={() => setFull(false)} label={t('gallery')} className="!max-w-5xl !bg-navy">
        <div className="relative h-[min(90dvh,calc(100vw-2rem))] w-full sm:h-[min(88dvh,calc((100vw-2rem)*0.75),48rem)]" onKeyDown={onKey}>
          <Image src={img.url} alt={img.alt} fill sizes="100vw" className="object-contain" />
          <button type="button" onClick={() => setFull(false)} className="absolute right-3 top-3 inline-flex size-11 items-center justify-center rounded-full bg-white text-navy" aria-label={t('closeFullscreen')}><CloseIcon /></button>
          {images.length > 1 ? (
            <>
              <button type="button" onClick={() => go(-1)} className="absolute left-3 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-navy" aria-label={t('prevImage')}><ChevronLeft /></button>
              <button type="button" onClick={() => go(1)} className="absolute right-3 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-white text-navy" aria-label={t('nextImage')}><ChevronRight /></button>
            </>
          ) : null}
        </div>
      </Dialog>
    </section>
  );
}
