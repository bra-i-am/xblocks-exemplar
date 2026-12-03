import { useFormikContext } from 'formik';
import { useState } from 'react';
import type { Data, Scenario } from '../apiTypes';
import {
  addSlot,
  moveSlot,
  removeSlot,
  slotsFor,
  type ScenarioSlots,
} from './utils';

/**
 * Editor-only scenario identities, kept in lockstep with the Formik values.
 *
 * Lives here (rather than in the sidebar) because two places need the same ids:
 * the sidebar sorts and keys its rows by them, and the panel keys a scenario's
 * editor by them so its state survives re-ordering. Ids are never written to the
 * values, so the saved payload is exactly the backend's shape.
 */
export interface ScenarioSlotsApi extends ScenarioSlots {
  /**
   * Appends a scenario. The mutators return the resulting slots so a caller can
   * update a selection from the new ids in the same tick.
   */
  add: (scenario: Scenario) => ScenarioSlots;
  /** Removes the scenario at `index`, if it exists. */
  remove: (index: number) => ScenarioSlots;
  /** Moves a scenario by slot id, to the index the drag ended at. */
  move: (sourceId: string, toIndex: number) => ScenarioSlots;
}

export const useScenarioSlots = (): ScenarioSlotsApi => {
  const { values, setFieldValue } = useFormikContext<Data>();
  const scenarios = values.scenarioData.scenarios;
  const [ids, setIds] = useState(() => slotsFor(scenarios).ids);

  // Ids and values are replaced in the same call, so the two can never drift.
  const apply = (next: ScenarioSlots): ScenarioSlots => {
    if (next.ids !== ids) {
      setIds(next.ids);
      setFieldValue('scenarioData.scenarios', next.scenarios);
    }
    return next;
  };

  return {
    ids,
    scenarios,
    add: (scenario) => apply(addSlot({ ids, scenarios }, scenario)),
    remove: (index) => apply(removeSlot({ ids, scenarios }, index)),
    move: (sourceId, toIndex) =>
      apply(moveSlot({ ids, scenarios }, sourceId, toIndex)),
  };
};
