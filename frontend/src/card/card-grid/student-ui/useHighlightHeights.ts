import { useLayoutEffect, useRef } from 'react';
import type { CardData, Orientation } from '@/card/common/types';

const heightProperty = '--card-grid-highlight-height';

/** Synchronize highlights within actual wrapped rows, rather than across the grid. */
export function useHighlightHeights(
  cards: CardData[],
  orientation: Orientation,
) {
  const containerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || orientation !== 'VERTICAL') return;

    const highlights = Array.from(
      container.querySelectorAll<HTMLElement>('.content-highlight--vertical'),
    );
    if (!highlights.length) return;

    const reset = () => {
      highlights.forEach((highlight) =>
        highlight.style.removeProperty(heightProperty),
      );
    };

    const measure = () => {
      // Reset the previous minimums first, so shrinking text/width changes can shrink rows too.
      reset();
      const rows: {
        top: number;
        highlights: { element: HTMLElement; height: number }[];
      }[] = [];
      for (const highlight of highlights) {
        const column = highlight.closest('.card-grid-card-column');
        if (!column) continue;
        const { top, width } = column.getBoundingClientRect();
        if (!width) continue;
        let row = rows.find((row) => Math.abs(row.top - top) < 1);
        if (!row) rows.push((row = { top, highlights: [] }));
        row.highlights.push({
          element: highlight,
          height: highlight.getBoundingClientRect().height,
        });
      }
      // Read all natural sizes before applying minimums, which can move later rows.
      for (const row of rows) {
        if (row.highlights.length < 2) continue;
        const height = Math.max(
          ...row.highlights.map((highlight) => highlight.height),
        );
        row.highlights.forEach(({ element }) =>
          element.style.setProperty(heightProperty, `${height}px`),
        );
      }
    };

    let frame: number | undefined;
    const schedule = () => {
      if (frame !== undefined) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        measure();
      });
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(container);
    // Observe intrinsic text sizes, including late theme/font loading, not the minimums we set.
    highlights.forEach((highlight) => {
      Array.from(highlight.children).forEach((child) =>
        observer.observe(child),
      );
    });
    measure();

    return () => {
      observer.disconnect();
      if (frame !== undefined) cancelAnimationFrame(frame);
      reset();
    };
  }, [cards, orientation]);

  return containerRef;
}
