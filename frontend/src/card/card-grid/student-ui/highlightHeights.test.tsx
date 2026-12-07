import { act, render } from '@opencraft/xblock-react-utils/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardData } from '@/card/common/types';
import StudentUI from './StudentUI';

const cards: CardData[] = Array.from({ length: 4 }, (_, i) => ({
  id: i,
  name: `Card ${i}`,
  title: `Card ${i}`,
  secondaryContent: {
    kind: 'CONTENT_HIGHLIGHT',
    title: `Highlight ${i}`,
    subtitle: '',
    description: '',
  },
}));
const runtime = { handlerUrl: vi.fn(), notify: vi.fn() };
const data = {
  backgroundColor: '#d8e7ef',
  cards,
  orientation: 'VERTICAL' as const,
  displayName: '',
  description: '',
  footerDescription: '',
};
const property = '--card-grid-highlight-height';
let tops: number[];
let heights: number[];
let resized: () => void;
let disconnect: ReturnType<typeof vi.fn>;

beforeEach(() => {
  tops = [0, 0, 0, 400];
  heights = [100, 160, 120, 80];
  vi.useFakeTimers();
  disconnect = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe = vi.fn();
      disconnect = disconnect;
    },
  );
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) =>
    setTimeout(() => callback(0), 0),
  );
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      const index = Number(
        this.textContent?.match(/(?:Card|Highlight) (\d)/)?.[1] ?? 0,
      );
      const height = this.classList.contains('content-highlight')
        ? Math.max(
            heights[index],
            parseFloat(this.style.getPropertyValue(property)) || 0,
          )
        : 300;
      return {
        top: tops[index],
        left: 0,
        bottom: tops[index] + height,
        right: 300,
        width: 300,
        height,
        x: 0,
        y: tops[index],
        toJSON: () => ({}),
      };
    },
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderGrid = (overrides = {}) =>
  render(<StudentUI runtime={runtime} initData={{ ...data, ...overrides }} />);
const sizes = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>('.content-highlight')).map(
    (h) => h.style.getPropertyValue(property),
  );

describe('Grid highlight heights', () => {
  it('matches the tallest highlight in each actual row, leaving a single-card row natural', () => {
    const { container } = renderGrid();
    expect(sizes(container)).toEqual(['160px', '160px', '160px', '']);
  });

  it('recomputes from natural heights when rows wrap or text shrinks', () => {
    const { container } = renderGrid();
    tops = [0, 0, 400, 400];
    heights = [90, 110, 70, 80];
    act(() => {
      resized();
      vi.runOnlyPendingTimers();
    });
    expect(sizes(container)).toEqual(['110px', '110px', '80px', '80px']);
    tops = [0, 400, 800, 1200];
    act(() => {
      resized();
      vi.runOnlyPendingTimers();
    });
    expect(sizes(container)).toEqual(['', '', '', '']);
  });

  it('equalizes only highlights in a mixed row', () => {
    const mixed = [...cards];
    mixed[1] = {
      ...cards[1],
      secondaryContent: { kind: 'IMAGE', location: '', altText: '' },
    };
    const { container } = renderGrid({ cards: mixed });
    expect(sizes(container)).toEqual(['120px', '120px', '']);
    expect(
      container
        .querySelector('.pgn__card-wrapper-image-cap')
        ?.getAttribute('style'),
    ).toBeNull();
  });

  it('recalculates when cards change and cleans up when orientation changes', () => {
    const { container, rerender } = renderGrid();
    heights[0] = 200;
    rerender(
      <StudentUI runtime={runtime} initData={{ ...data, cards: [...cards] }} />,
    );
    expect(sizes(container)).toEqual(['200px', '200px', '200px', '']);
    rerender(
      <StudentUI
        runtime={runtime}
        initData={{ ...data, orientation: 'HORIZONTAL' }}
      />,
    );
    expect(sizes(container)).toEqual(['', '', '', '']);
    expect(disconnect).toHaveBeenCalled();
  });

  it('does not synchronize horizontal cards', () => {
    const { container } = renderGrid({ orientation: 'HORIZONTAL' });
    expect(sizes(container)).toEqual(['', '', '', '']);
  });

  it('cancels pending measurements on unmount', () => {
    const { unmount } = renderGrid();
    act(() => resized());
    unmount();
    expect(disconnect).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
