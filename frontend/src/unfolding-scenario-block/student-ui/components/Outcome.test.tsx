import { describe, expect, it, vi } from 'vitest';
import { render } from '@opencraft/xblock-react-utils/testing';
import { OutcomeComponent } from './Outcome';
import type { InteractionType, Outcome, Scenario } from '../../apiTypes';

const scenario = (): Scenario => ({
  heading: 'Scenario one',
  description: '<p>Context</p>',
  instructionTitle: 'What you need to do',
  instructionDescription: '<p>Choose one</p>',
  prompt: 'Which one?',
  options: [{ value: 'First answer', feedback: 'Fine', type: 'Correct' }],
});

const outcome = (displaySelectedOptions: boolean): Outcome => ({
  heading: 'Outcome',
  description: '<p>You have finished.</p>',
  displaySelectedOptions,
});

const renderOutcome = (
  interactionType: InteractionType,
  displaySelectedOptions: boolean,
) =>
  render(
    <OutcomeComponent
      outcome={outcome(displaySelectedOptions)}
      interactionType={interactionType}
      scenarios={[scenario()]}
      selectedOptions={new Map([[0, 0]])}
      onRestart={vi.fn()}
      onExit={vi.fn()}
      imageURL=""
    />,
  );

describe('OutcomeComponent', () => {
  it('shows the record of selected options for Select One', () => {
    const screen = renderOutcome('SelectOne', true);

    expect(screen.getByText('Step 1')).toBeInTheDocument();
    expect(screen.getByText('First answer')).toBeInTheDocument();
  });

  it('omits the record when the author chose the summary template', () => {
    const screen = renderOutcome('SelectOne', false);

    expect(screen.queryByText('Step 1')).not.toBeInTheDocument();
  });

  it('omits the record for Explore even when the saved flag is set', () => {
    // Explore never locks in answers, so a stored flag cannot be honoured.
    const screen = renderOutcome('Explore', true);

    expect(screen.queryByText('Step 1')).not.toBeInTheDocument();
    expect(screen.queryByText('First answer')).not.toBeInTheDocument();
    expect(screen.getByText('You have finished.')).toBeInTheDocument();
  });
});
