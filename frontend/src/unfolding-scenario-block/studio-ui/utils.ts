import type { Option, Scenario } from '../apiTypes';
import { arrayMove } from '@dnd-kit/helpers';

export const MAX_SCENARIOS = 5;

export const DEFAULT_OPTION_COUNT = 3;

/**
 * Scenarios carry no ids in the data model (`extra="forbid"` on the backend),
 * so the editor gives each one an id of its own. Ids live in editor state only:
 * they are never part of the saved payload.
 */
export interface ScenarioSlots {
  ids: string[];
  scenarios: Scenario[];
}

let slotCounter = 0;

/** New editor-only id. Unique for the lifetime of the page, never persisted. */
export const nextSlotId = (): string => {
  slotCounter += 1;
  return `scenario-slot-${slotCounter}`;
};

export const slotsFor = (scenarios: Scenario[]): ScenarioSlots => ({
  ids: scenarios.map(() => nextSlotId()),
  scenarios,
});

export const addSlot = (
  slots: ScenarioSlots,
  scenario: Scenario,
): ScenarioSlots => ({
  ids: [...slots.ids, nextSlotId()],
  scenarios: [...slots.scenarios, scenario],
});

export const removeSlot = (
  slots: ScenarioSlots,
  index: number,
): ScenarioSlots => {
  if (index < 0 || index >= slots.ids.length) {
    return slots;
  }
  return {
    ids: slots.ids.filter((_, position) => position !== index),
    scenarios: slots.scenarios.filter((_, position) => position !== index),
  };
};

/**
 * Moves a scenario by id, to the position the drag ended at.
 *
 * Identity comes from the id (positions are not identity: after adding and
 * deleting a scenario the indices baked into a drag event no longer describe the
 * current array), while the destination comes from dnd-kit's own sortable index.
 * Unresolvable input returns the slots untouched, so a stale event is a no-op
 * instead of a wrong move.
 */
export const moveSlot = (
  slots: ScenarioSlots,
  sourceId: string,
  toIndex: number,
): ScenarioSlots => {
  const from = slots.ids.indexOf(sourceId);
  const to = toIndex;
  if (
    from < 0 ||
    !Number.isInteger(to) ||
    to < 0 ||
    to >= slots.ids.length ||
    from === to
  ) {
    return slots;
  }
  return {
    ids: arrayMove(slots.ids, from, to),
    scenarios: arrayMove(slots.scenarios, from, to),
  };
};

export interface DragEventLike {
  operation: {
    source?: { id?: unknown; index?: unknown } | null;
    target?: unknown;
    canceled?: boolean;
  };
}

/**
 * Deliberately built from `source` only: dnd-kit's sortable plugin points the
 * drop target back at the dragged item when the drop completes
 * (`actions.setDropTarget(source.id)` in `@dnd-kit/dom/sortable.js`), so
 * `operation.target.id` equals the source id and says nothing about where the
 * item landed. The destination is the sortable's own index instead.
 */
export const draggedSlotMove = (
  event: DragEventLike,
): { sourceId: string; toIndex: number } | null => {
  const { source, canceled } = event.operation;
  if (canceled || !source) {
    return null;
  }
  if (typeof source.id !== 'string' || typeof source.index !== 'number') {
    return null;
  }
  return { sourceId: source.id, toIndex: source.index };
};

/** Sidebar label for a scenario without a heading. */
export const UNTITLED_SCENARIO = '<untitled>';

/** The scenario's heading on one line, or `''` when it has none. */
export const scenarioHeading = (scenario: Scenario): string =>
  scenario.heading.replace(/\s+/g, ' ').trim();

/** Sidebar label: the scenario's heading, or a placeholder when it has none. */
export const scenarioLabel = (scenario: Scenario): string =>
  scenarioHeading(scenario) || UNTITLED_SCENARIO;

export const emptyOption = (): Option => ({
  value: '',
  feedback: '',
  type: 'Incorrect',
});

export const newScenario = (): Scenario => ({
  heading: '',
  description: '',
  instructionTitle: 'What you need to do',
  instructionDescription: '',
  prompt: '',
  options: Array.from({ length: DEFAULT_OPTION_COUNT }, emptyOption),
});
