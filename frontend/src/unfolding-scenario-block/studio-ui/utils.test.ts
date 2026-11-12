import { describe, expect, it } from 'vitest';
import type { Scenario } from '../apiTypes';
import {
  addSlot,
  newScenario,
  removeSlot,
  scenarioLabel,
  slotsFor,
  draggedSlotMove,
  moveSlot,
  type ScenarioSlots,
} from './utils';

const scenario = (heading: string): Scenario => ({ ...newScenario(), heading });

const slots = (...headings: string[]): ScenarioSlots =>
  slotsFor(headings.map(scenario));

/** Headings in their current order: the thing the user actually sees. */
const order = (value: ScenarioSlots) =>
  value.scenarios.map((item) => item.heading);

describe('slotsFor', () => {
  it('gives every scenario an id', () => {
    const value = slots('One', 'Two', 'Three');

    expect(value.ids).toHaveLength(3);
    expect(new Set(value.ids).size).toBe(3);
    expect(order(value)).toEqual(['One', 'Two', 'Three']);
  });

  it('never reuses an id', () => {
    expect(slots('One').ids[0]).not.toBe(slots('One').ids[0]);
  });
});

describe('addSlot / removeSlot', () => {
  it('adds a scenario with a fresh id', () => {
    const next = addSlot(slots('One'), scenario('Two'));

    expect(order(next)).toEqual(['One', 'Two']);
    expect(next.ids).toHaveLength(2);
    expect(next.ids[1]).not.toBe(next.ids[0]);
  });

  it('removes the scenario and its id together', () => {
    const start = slots('One', 'Two', 'Three');
    const next = removeSlot(start, 1);

    expect(order(next)).toEqual(['One', 'Three']);
    expect(next.ids).toEqual([start.ids[0], start.ids[2]]);
  });

  it('returns the input for an out-of-range index', () => {
    const start = slots('One');
    expect(removeSlot(start, 3)).toBe(start);
    expect(removeSlot(start, -1)).toBe(start);
  });
});

describe('moveSlot', () => {
  it('moves the scenario and its id together', () => {
    const start = slots('One', 'Two', 'Three');
    const next = moveSlot(start, start.ids[2], 0);

    expect(order(next)).toEqual(['Three', 'One', 'Two']);
    expect(next.ids).toEqual([start.ids[2], start.ids[0], start.ids[1]]);
  });

  it('keeps scenario contents attached to their scenario', () => {
    const start = slots('One', 'Two', 'Three');
    const next = moveSlot(start, start.ids[0], 2);

    expect(next.scenarios[2]).toBe(start.scenarios[0]);
  });

  it.each([
    ['an unknown source', 'not-a-slot', 0],
    ['a destination past the end', null, 9],
    ['a negative destination', null, -1],
    ['a non-integer destination', null, 1.5],
  ])('ignores %s', (_label, sourceId, toIndex) => {
    const start = slots('One', 'Two');
    const source = sourceId ?? start.ids[0];

    expect(moveSlot(start, source, toIndex as number)).toBe(start);
  });

  it('ignores a drop on itself', () => {
    const start = slots('One', 'Two');
    expect(moveSlot(start, start.ids[0], 0)).toBe(start);
  });

  it('does not mutate the input', () => {
    const start = slots('One', 'Two', 'Three');
    moveSlot(start, start.ids[0], 2);

    expect(order(start)).toEqual(['One', 'Two', 'Three']);
  });
});

/**
 * The reported bug: add a scenario, drag it up one, delete it, and the remaining
 * scenarios could no longer be re-ordered. Positions were used as identity, so
 * the indices in later drag events no longer described the array.
 */
describe('add → move up → delete → reorder', () => {
  it('still re-orders the remaining scenarios, contents included', () => {
    const start = slots('One', 'Two');

    const added = addSlot(start, scenario('New'));
    expect(order(added)).toEqual(['One', 'Two', 'New']);

    const addedId = added.ids[2];
    const moved = moveSlot(added, addedId, 1);
    expect(order(moved)).toEqual(['One', 'New', 'Two']);

    const deleted = removeSlot(moved, moved.ids.indexOf(addedId));
    expect(order(deleted)).toEqual(['One', 'Two']);
    expect(deleted.ids).toEqual([start.ids[0], start.ids[1]]);

    // The drag that used to silently do nothing:
    const reordered = moveSlot(deleted, deleted.ids[1], 0);
    expect(order(reordered)).toEqual(['Two', 'One']);
    expect(reordered.scenarios[0]).toBe(start.scenarios[1]);
  });
});

describe('draggedSlotMove', () => {
  // Deliberately loose: these tests feed malformed events as well as valid ones.
  const drag = (
    source?: { id?: unknown; index?: unknown } | null,
    canceled?: boolean,
  ) => ({ operation: { source, canceled } });

  it('reads the slot id and the index the drag ended at', () => {
    expect(draggedSlotMove(drag({ id: 'a', index: 2 }))).toEqual({
      sourceId: 'a',
      toIndex: 2,
    });
  });

  it('uses the sortable index, not the drop target', () => {
    // dnd-kit points the target back at the dragged item once the drop
    // completes, so trusting it made every drag look like "from === to".
    const event = {
      operation: {
        source: { id: 'a', index: 1 },
        target: { id: 'a' },
        canceled: false,
      },
    };

    expect(draggedSlotMove(event)).toEqual({ sourceId: 'a', toIndex: 1 });
  });

  it.each([
    ['a cancelled drag', drag({ id: 'a', index: 1 }, true)],
    ['no source', drag(undefined)],
    ['a non-string id', drag({ id: 0, index: 1 })],
    ['a missing index', drag({ id: 'a' })],
    ['a non-numeric index', drag({ id: 'a', index: '1' })],
  ])('returns null for %s', (_label, event) => {
    expect(draggedSlotMove(event)).toBeNull();
  });
});

describe('scenarioLabel', () => {
  it.each(['', '   '])(
    'is "<untitled>" for the blank heading %j',
    (heading) => {
      expect(scenarioLabel(scenario(heading))).toBe('<untitled>');
    },
  );

  it('collapses whitespace so a pasted heading stays on one line', () => {
    expect(scenarioLabel(scenario('  Two\n\nwords '))).toBe('Two words');
  });
});
