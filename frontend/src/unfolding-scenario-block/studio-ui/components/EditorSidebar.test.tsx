import { describe, it, expect, vi } from 'vitest';
import { render } from '@opencraft/xblock-react-utils/testing';
import { within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Formik } from 'formik';
import EditorSidebar from './EditorSidebar';
import { useScenarioSlots } from '../useScenarioSlots';
import type { SectionKey } from './EditorSidebar';
import type { Data } from '../../apiTypes';
import { newScenario } from '../utils';

const makeData = (scenarioCount: number): Data => ({
  displayName: 'Unfolding Scenario',
  scenarioData: {
    name: 'Unfolding Scenario',
    introduction: {
      heading: 'Intro',
      description: 'The introduction.',
      imageURL: '',
    },
    scenarios: Array.from({ length: scenarioCount }, newScenario),
    outcome: {
      heading: 'Outcome',
      description: 'The outcome.',
      displaySelectedOptions: false,
    },
    interactionType: 'Explore',
  },
});

function Harness(props: {
  activeSection: SectionKey;
  onSelect: (section: SectionKey) => void;
  onScenarioAdded?: (id: string) => void;
  errorSections?: SectionKey[];
}) {
  const slots = useScenarioSlots();
  return <EditorSidebar slots={slots} {...props} />;
}

const renderSidebar = ({
  data = makeData(1),
  activeSection = 'setup' as SectionKey,
  errorSections,
  onSelect = vi.fn(),
  onScenarioAdded,
}: {
  data?: Data;
  activeSection?: SectionKey;
  errorSections?: SectionKey[];
  onSelect?: (section: SectionKey) => void;
  onScenarioAdded?: (id: string) => void;
} = {}) =>
  render(
    <Formik initialValues={data} onSubmit={() => {}}>
      <Harness
        activeSection={activeSection}
        onSelect={onSelect}
        onScenarioAdded={onScenarioAdded}
        errorSections={errorSections}
      />
    </Formik>,
  );

const withHeadings = (...headings: string[]): Data => {
  const data = makeData(headings.length);
  headings.forEach((heading, index) => {
    data.scenarioData.scenarios[index].heading = heading;
  });
  return data;
};

describe('EditorSidebar', () => {
  it('shows error badges only for the sections marked with errors', () => {
    const { container } = renderSidebar({
      errorSections: ['introduction', 'outcome'],
    });

    expect(container.querySelectorAll('.us-editor-error-badge')).toHaveLength(
      2,
    );
  });

  it('shows an error badge on a scenario item when its section has errors', () => {
    const { container } = renderSidebar({
      errorSections: ['scenario:0'],
    });

    expect(container.querySelectorAll('.us-editor-error-badge')).toHaveLength(
      1,
    );
  });

  it('hides the add button once the scenario cap is reached', () => {
    const screen = renderSidebar({ data: makeData(5) });

    expect(
      screen.queryByRole('button', { name: 'Add scenario (max 5)' }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: '<untitled>' })).toHaveLength(
      5,
    );
  });

  it('adds a scenario via the add button', async () => {
    const user = userEvent.setup();
    const screen = renderSidebar({ data: makeData(1) });

    await user.click(
      screen.getByRole('button', { name: 'Add scenario (max 5)' }),
    );
    expect(screen.getAllByRole('button', { name: '<untitled>' })).toHaveLength(
      2,
    );
  });

  it('hides delete buttons when only one scenario remains', () => {
    const screen = renderSidebar({ data: makeData(1) });

    expect(
      screen.queryByRole('button', { name: 'Delete scenario 1' }),
    ).not.toBeInTheDocument();
  });

  it('calls onSelect with the scenario section key', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const screen = renderSidebar({ data: makeData(2), onSelect });

    await user.click(screen.getAllByRole('button', { name: '<untitled>' })[1]);
    expect(onSelect).toHaveBeenCalledWith('scenario:1');
  });

  it('marks the active section with aria-current', () => {
    const screen = renderSidebar({ activeSection: 'outcome' });

    expect(screen.getByRole('button', { name: 'Outcome' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Setup' })).toHaveAttribute(
      'aria-current',
      'false',
    );
  });

  it('labels the navigation for assistive technology', () => {
    const screen = renderSidebar();
    const sidebar = screen.getByRole('navigation', { name: 'Editor sections' });

    expect(
      within(sidebar).getByRole('button', { name: 'Setup' }),
    ).toBeInTheDocument();
  });
  it('labels each scenario with its heading alone', () => {
    const screen = renderSidebar({
      data: withHeadings('First choice', 'Second choice'),
    });

    expect(
      screen.getByRole('button', { name: 'First choice' }),
    ).not.toHaveClass('us-editor-nav-link--untitled');
    expect(
      screen.getByRole('button', { name: 'Second choice' }),
    ).toBeInTheDocument();
  });

  it('shows a styled "<untitled>" placeholder for a blank heading', () => {
    const screen = renderSidebar({ data: withHeadings('', '   ') });

    const rows = screen.getAllByRole('button', { name: '<untitled>' });
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row).toHaveClass('us-editor-nav-link--untitled');
    }
  });

  it('keeps the full heading available when the label is truncated', () => {
    const heading = 'A scenario heading long enough to overflow the sidebar';
    const screen = renderSidebar({ data: withHeadings(heading) });

    expect(screen.getByRole('button', { name: heading })).toHaveAttribute(
      'title',
      heading,
    );
  });

  it('keeps the position in the reorder and delete controls', () => {
    const screen = renderSidebar({ data: withHeadings('Same', 'Same') });

    // The labels match, so the row controls carry the position instead.
    expect(screen.getAllByRole('button', { name: 'Same' })).toHaveLength(2);
    expect(
      screen.getByRole('button', { name: 'Reorder scenario 2' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Delete scenario 2' }),
    ).toBeInTheDocument();
  });

  it('keeps the selection on the same scenario when a neighbour is deleted', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const screen = renderSidebar({
      data: withHeadings('One', 'Two', 'Three'),
      activeSection: 'scenario:1',
      onSelect,
    });

    await user.click(screen.getByRole('button', { name: 'Delete scenario 1' }));

    // "Two" was selected and is still selected, now at position 1.
    expect(onSelect).toHaveBeenCalledWith('scenario:0');
  });

  it('selects the neighbour when the deleted scenario was the selected one', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const screen = renderSidebar({
      data: withHeadings('One', 'Two', 'Three'),
      activeSection: 'scenario:0',
      onSelect,
    });

    await user.click(screen.getByRole('button', { name: 'Delete scenario 1' }));

    expect(onSelect).toHaveBeenCalledWith('scenario:0');
  });

  it('selects a newly added scenario and reports its id', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onScenarioAdded = vi.fn();
    const screen = renderSidebar({
      data: withHeadings('One'),
      activeSection: 'scenario:0',
      onSelect,
      onScenarioAdded,
    });

    await user.click(
      screen.getByRole('button', { name: 'Add scenario (max 5)' }),
    );

    expect(onSelect).toHaveBeenCalledExactlyOnceWith('scenario:1');
    expect(onScenarioAdded).toHaveBeenCalledExactlyOnceWith(expect.any(String));
    expect(
      screen.getByRole('button', { name: '<untitled>' }),
    ).toBeInTheDocument();
  });
});
