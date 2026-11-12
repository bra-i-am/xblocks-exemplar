import { describe, it, expect } from 'vitest';
import { render } from '@opencraft/xblock-react-utils/testing';
import userEvent from '@testing-library/user-event';
import { Formik } from 'formik';
import OutcomeSection from './OutcomeSection';
import type { Data } from '../../apiTypes';

const defaultData: Data = {
  displayName: 'Unfolding Scenario',
  scenarioData: {
    name: 'Unfolding Scenario',
    introduction: {
      heading: 'Intro',
      description: 'The introduction.',
      imageURL: '',
    },
    scenarios: [],
    outcome: {
      heading: 'Outcome',
      description: 'The outcome.',
      displaySelectedOptions: false,
    },
    interactionType: 'Explore',
  },
};

const withInteraction = (
  interactionType: Data['scenarioData']['interactionType'],
  displaySelectedOptions = false,
): Data => ({
  ...defaultData,
  scenarioData: {
    ...defaultData.scenarioData,
    interactionType,
    outcome: { ...defaultData.scenarioData.outcome, displaySelectedOptions },
  },
});

const renderSection = (data: Data = defaultData) =>
  render(
    <Formik initialValues={data} onSubmit={() => {}}>
      <OutcomeSection />
    </Formik>,
  );

describe('OutcomeSection', () => {
  it('defaults to the Summary template', () => {
    const screen = renderSection(withInteraction('SelectOne'));

    expect(screen.getByRole('radio', { name: 'Summary' })).toBeChecked();
    expect(
      screen.getByRole('radio', { name: 'Record of Selected Options' }),
    ).not.toBeChecked();
    expect(
      screen.getByText('Provide a summary for the exercise'),
    ).toBeInTheDocument();
  });

  it('switches to the Record of Selected Options template', async () => {
    const user = userEvent.setup();
    const screen = renderSection(withInteraction('SelectOne'));

    await user.click(
      screen.getByRole('radio', { name: 'Record of Selected Options' }),
    );

    expect(
      screen.getByRole('radio', { name: 'Record of Selected Options' }),
    ).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Summary' })).not.toBeChecked();
    expect(
      screen.getByText(
        'The summary appears above a list of the answer options that the learner selected.',
      ),
    ).toBeInTheDocument();
  });

  it('does not offer a record of selected options for Explore', () => {
    // Explore never locks in answers, so recording them is meaningless.
    const screen = renderSection(withInteraction('Explore', true));

    expect(
      screen.queryByRole('radio', { name: 'Record of Selected Options' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('radio', { name: 'Summary' }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Summary' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Provide a summary for the exercise'),
    ).toBeInTheDocument();
  });

  it('restores the stored choice when the interaction type allows it', () => {
    // The flag is not discarded for Explore: switching back must keep it.
    const screen = renderSection(withInteraction('SelectOne', true));

    expect(
      screen.getByRole('radio', { name: 'Record of Selected Options' }),
    ).toBeChecked();
  });
});
