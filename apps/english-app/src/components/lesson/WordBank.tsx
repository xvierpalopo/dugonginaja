'use client';

import { useLayoutEffect, useRef } from 'react';
import { TileText } from '@/components/TileText';
import type { CourseMeta, OrderQuizItem } from '@/lib/types';
import { t } from '@/lib/i18n';

const FLY_MS = 200;

/** Every tile that changed place flies there from where it was: straight line, 200 ms, ease-out. */
function useFlyingTiles(order: string) {
  const ref = useRef<HTMLDivElement>(null);
  const places = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next = new Map<string, DOMRect>();
    ref.current?.querySelectorAll<HTMLElement>('[data-tile]').forEach((el) => {
      el.getAnimations().forEach((a) => a.id === 'fly' && a.cancel());
      const to = el.getBoundingClientRect();
      const from = places.current.get(el.dataset.tile!);
      next.set(el.dataset.tile!, to);
      if (still || !from || (Math.abs(from.x - to.x) < 1 && Math.abs(from.y - to.y) < 1)) return;
      const fly = el.animate(
        [{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px)`, zIndex: 2 }, { transform: 'none', zIndex: 2 }],
        { duration: FLY_MS, easing: 'ease-out' }
      );
      fly.id = 'fly';
    });
    places.current = next;
  }, [order]);
  return ref;
}

export function WordBank({
  quiz,
  course,
  pool,
  picked,
  locked,
  onPick,
  onReturn,
}: {
  quiz: OrderQuizItem;
  course: CourseMeta;
  pool: string[];
  picked: number[];
  locked: boolean;
  onPick: (index: number) => void;
  onReturn: (index: number) => void;
}) {
  const ref = useFlyingTiles(picked.join());
  const tile = (index: number) => <TileText token={pool[index]} reading={quiz.tokenReadings?.[pool[index]]} />;

  return (
    <div ref={ref} lang={course.id} dir={course.dir} data-answer>
      {/* Two ruled lines, 60 px apart, where the sentence is put together. */}
      <div className="answer-lines flex min-h-[122px] flex-wrap content-start gap-x-2 gap-y-2 px-1 pt-1.5" role="group" aria-label={t('lesson.yourOrder')}>
        {picked.map((index) => (
          <button
            key={index}
            type="button"
            data-tile={index}
            disabled={locked}
            onClick={() => onReturn(index)}
            className="tactile-tile relative h-13 rounded-xl px-4 text-[18px]"
          >
            {tile(index)}
          </button>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap justify-center gap-2" role="group" aria-label={t('lesson.wordChoices')}>
        {pool.map((token, index) =>
          picked.includes(index) ? (
            <span key={index} aria-hidden="true" className="tactile-tile-slot h-13 rounded-xl px-4 text-[18px]">
              {tile(index)}
            </span>
          ) : (
            <button
              key={index}
              type="button"
              data-tile={index}
              data-token={token}
              disabled={locked}
              onClick={() => onPick(index)}
              className="tactile-tile relative h-13 rounded-xl px-4 text-[18px]"
            >
              {tile(index)}
            </button>
          )
        )}
      </div>
    </div>
  );
}
