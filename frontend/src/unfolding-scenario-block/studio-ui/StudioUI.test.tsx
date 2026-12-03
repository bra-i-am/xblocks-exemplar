import { describe, it, expect, vi } from 'vitest';
import { render } from '@opencraft/xblock-react-utils/testing';
import { within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import StudioUI from './StudioUI';
import type { Data, Scenario } from '../apiTypes.ts';
import { newScenario } from './utils';
import { StudioSaveError, parseServerErrors } from './validation.ts';

const completeScenario = (overrides: Partial<Scenario> = {}): Scenario => ({
  ...newScenario(),
  heading: 'Scenario heading',
  description: '<p>Scenario context</p>',
  instructionTitle: 'What you need to do',
  instructionDescription: '<p>Choose one option</p>',
  prompt: 'Which option?',
  options: [{ value: 'An answer', feedback: 'Some feedback', type: 'Correct' }],
  ...overrides,
});

const defaultData: Data = {
  displayName: 'Unfolding Scenario',
  scenarioData: {
    name: 'Unfolding Scenario',
    introduction: {
      heading: 'Intro',
      description: 'The introduction to this unfolding scenario',
      imageURL: 'https://picsum.photos/id/82/300',
    },
    scenarios: [],
    outcome: {
      heading: 'The outcome',
      description: 'Just an example outcome.',
      displaySelectedOptions: false,
    },
    interactionType: 'Explore',
  },
};

const validData = (overrides: Partial<Data['scenarioData']> = {}): Data => ({
  ...defaultData,
  scenarioData: {
    ...defaultData.scenarioData,
    scenarios: [completeScenario()],
    ...overrides,
  },
});

const specRender = (
  initialData: Data = defaultData,
  onSaveImpl?: (data: Data) => void | Promise<void>,
) => {
  const mockOnSave = vi.fn(onSaveImpl);
  const mockOnCancel = vi.fn();

  return {
    mockOnSave,
    mockOnCancel,
    initialData,
    user: userEvent.setup(),
    screen: render(
      <StudioUI
        initialData={initialData}
        onSave={mockOnSave}
        onCancel={mockOnCancel}
      />,
    ),
  };
};

const sidebarButton = (
  screen: ReturnType<typeof render>,
  name: string | RegExp,
) =>
  within(screen.getByRole('navigation', { name: 'Editor sections' })).getByRole(
    'button',
    { name },
  );

/** The sidebar row of the scenario at `index`; labels repeat, so go by position. */
const scenarioButton = (
  screen: ReturnType<typeof render>,
  index: number,
  name: string = '<untitled>',
) =>
  within(
    screen.getByRole('navigation', { name: 'Editor sections' }),
  ).getAllByRole('button', { name })[index];

describe('Studio editor shell', () => {
  it('renders the header, sidebar, Setup panel and footer actions', () => {
    const { screen: rendered, mockOnCancel } = specRender();

    expect(
      rendered.getByRole('heading', { name: 'Unfolding Scenario' }),
    ).toBeInTheDocument();

    const sidebar = rendered.getByRole('navigation', {
      name: 'Editor sections',
    });
    expect(
      within(sidebar).getByRole('button', { name: 'Setup' }),
    ).toHaveAttribute('aria-current', 'true');
    expect(
      within(sidebar).getByRole('button', { name: 'Introduction' }),
    ).toBeInTheDocument();
    expect(
      within(sidebar).getByRole('button', { name: 'Add scenario (max 5)' }),
    ).toBeInTheDocument();
    expect(
      within(sidebar).getByRole('button', { name: 'Outcome' }),
    ).toBeInTheDocument();

    expect(
      rendered.getByRole('heading', { name: 'Setup' }),
    ).toBeInTheDocument();
    expect(
      rendered.getByRole('button', { name: 'Cancel' }),
    ).toBeInTheDocument();
    expect(rendered.getByRole('button', { name: 'Save' })).toBeInTheDocument();
    expect(mockOnCancel).not.toHaveBeenCalled();
  });

  it('switches the panel from the sidebar', async () => {
    const { screen: rendered, user } = specRender();

    await user.click(sidebarButton(rendered, 'Introduction'));
    expect(
      rendered.getByRole('heading', { name: 'Introduction' }),
    ).toBeInTheDocument();
    expect(sidebarButton(rendered, 'Introduction')).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(sidebarButton(rendered, 'Setup')).toHaveAttribute(
      'aria-current',
      'false',
    );

    await user.click(sidebarButton(rendered, 'Outcome'));
    expect(
      rendered.getByRole('heading', { name: 'Outcome' }),
    ).toBeInTheDocument();
  });

  it('adds scenarios up to the cap and hides the add button at 5', async () => {
    const { screen: rendered, user } = specRender();
    const addButton = () =>
      rendered.getByRole('button', { name: 'Add scenario (max 5)' });

    await user.click(addButton());
    await user.click(addButton());
    expect(
      rendered.getAllByRole('button', { name: '<untitled>' }),
    ).toHaveLength(2);

    await user.click(scenarioButton(rendered, 0));
    expect(
      rendered.getByRole('heading', { name: 'Scenario 1' }),
    ).toBeInTheDocument();

    await user.click(addButton());
    await user.click(addButton());
    await user.click(addButton());
    expect(
      rendered.getAllByRole('button', { name: '<untitled>' }),
    ).toHaveLength(5);
    expect(
      rendered.queryByRole('button', { name: 'Add scenario (max 5)' }),
    ).not.toBeInTheDocument();
  });

  it('opens a new scenario and focuses its heading', async () => {
    const { screen: rendered, user } = specRender(validData());

    await user.click(
      rendered.getByRole('button', { name: 'Add scenario (max 5)' }),
    );

    expect(
      rendered.getByRole('heading', { name: 'Scenario 2' }),
    ).toBeInTheDocument();
    expect(sidebarButton(rendered, '<untitled>')).toHaveAttribute(
      'aria-current',
      'true',
    );
    // The introduction heading: the first of the scenario's two headings.
    const introHeading = () =>
      rendered.getAllByRole('textbox', { name: 'Heading' })[0];
    expect(introHeading()).toHaveFocus();

    // Only adding moves focus: reopening the scenario later leaves it alone.
    await user.click(sidebarButton(rendered, 'Setup'));
    await user.click(sidebarButton(rendered, '<untitled>'));
    expect(introHeading()).not.toHaveFocus();
  });

  it('shows delete buttons only with more than one scenario, and renumbers', async () => {
    const { screen: rendered, user } = specRender();

    await user.click(
      rendered.getByRole('button', { name: 'Add scenario (max 5)' }),
    );
    expect(
      rendered.queryByRole('button', { name: 'Delete scenario 1' }),
    ).not.toBeInTheDocument();

    await user.click(
      rendered.getByRole('button', { name: 'Add scenario (max 5)' }),
    );
    expect(
      rendered.getByRole('button', { name: 'Delete scenario 1' }),
    ).toBeInTheDocument();
    expect(
      rendered.getByRole('button', { name: 'Delete scenario 2' }),
    ).toBeInTheDocument();

    await user.click(
      rendered.getByRole('button', { name: 'Delete scenario 1' }),
    );
    // One scenario remains, renumbered as scenario 1, and delete is hidden again.
    expect(
      rendered.getAllByRole('button', { name: '<untitled>' }),
    ).toHaveLength(1);
    expect(
      rendered.getByRole('button', { name: 'Reorder scenario 1' }),
    ).toBeInTheDocument();
    expect(
      rendered.queryByRole('button', { name: 'Reorder scenario 2' }),
    ).not.toBeInTheDocument();
    expect(
      rendered.queryByRole('button', { name: 'Delete scenario 1' }),
    ).not.toBeInTheDocument();
  });

  it('saves scenarios without the editor-only ids', async () => {
    const {
      screen: rendered,
      user,
      mockOnSave,
    } = specRender(validData({ scenarios: [completeScenario()] }));

    // Exercise every id-carrying mutation before saving.
    await user.click(
      rendered.getByRole('button', { name: 'Add scenario (max 5)' }),
    );
    await user.click(
      rendered.getByRole('button', { name: 'Delete scenario 1' }),
    );
    await user.click(rendered.getByRole('button', { name: 'Save' }));

    const payload = mockOnSave.mock.calls[0][0];

    expect(Object.keys(payload)).toEqual(['displayName', 'scenarioData']);
    expect(Object.keys(payload.scenarioData)).not.toContain('ids');
    expect(JSON.stringify(payload)).not.toContain('scenario-slot-');
    expect(payload.scenarioData.scenarios).toHaveLength(1);
  });

  it('keeps scenario edits separate across sidebar navigation', async () => {
    const {
      screen: rendered,
      user,
      mockOnSave,
    } = specRender(
      validData({
        scenarios: [
          completeScenario({
            options: [
              { value: 'First answer', feedback: '', type: 'Incorrect' },
            ],
          }),
          completeScenario({
            options: [
              { value: 'Second answer', feedback: '', type: 'Incorrect' },
            ],
          }),
        ],
      }),
    );
    const sidebar = rendered.getByRole('navigation', {
      name: 'Editor sections',
    });

    await user.click(scenarioButton(rendered, 0, 'Scenario heading'));
    expect(rendered.getByLabelText('Option A')).toHaveValue('First answer');
    await user.click(scenarioButton(rendered, 1, 'Scenario heading'));
    expect(rendered.getByLabelText('Option A')).toHaveValue('Second answer');
    await user.click(scenarioButton(rendered, 0, 'Scenario heading'));
    expect(rendered.getByLabelText('Option A')).toHaveValue('First answer');

    // The content must remain outside the navigation, in Paragon's sibling panel.
    const panel = rendered
      .getByRole('heading', { name: 'Scenario 1' })
      .closest('.us-editor-panel');
    expect(sidebar).not.toContainElement(panel as HTMLElement);
    expect(panel?.parentElement).toBe(sidebar.parentElement);
    expect(panel?.parentElement).toHaveClass('pgn__modal-body-content');

    await user.click(rendered.getByRole('button', { name: 'Save' }));
    const scenarios = mockOnSave.mock.calls[0][0].scenarioData.scenarios;
    expect(scenarios[0].options[0].value).toBe('First answer');
    expect(scenarios[1].options[0].value).toBe('Second answer');
  });

  it('keeps the open feedback panel when a neighbouring scenario is deleted', async () => {
    const twoOptions = () =>
      completeScenario({
        options: [
          { value: 'First', feedback: '', type: 'Incorrect' },
          { value: 'Second', feedback: '', type: 'Incorrect' },
        ],
      });
    const { screen: rendered, user } = specRender(
      validData({ scenarios: [twoOptions(), twoOptions()] }),
    );

    // Work in the second scenario, with option B's feedback open.
    await user.click(scenarioButton(rendered, 1, 'Scenario heading'));
    await user.click(
      rendered.getByRole('button', { name: 'Show feedback for option B' }),
    );
    expect(
      rendered.getByRole('button', { name: 'Hide feedback for option B' }),
    ).toBeInTheDocument();

    // Delete the scenario *before* it: the active scenario moves to index 0 but
    // keeps its identity, so its editor must not be remounted.
    await user.click(
      rendered.getByRole('button', { name: 'Delete scenario 1' }),
    );

    expect(
      rendered.getByRole('button', { name: 'Hide feedback for option B' }),
    ).toBeInTheDocument();
  });

  it('does not reseed existing options or clear feedback when changing interaction mode', async () => {
    const scenario = completeScenario({
      options: [
        { value: 'Saved answer', feedback: 'Saved feedback', type: 'Warning' },
      ],
    });
    const {
      screen: rendered,
      user,
      mockOnSave,
    } = specRender(validData({ scenarios: [scenario] }));
    for (const interaction of [/Select an Answer/, /Explore/]) {
      await user.click(rendered.getByRole('radio', { name: interaction }));
      await user.click(scenarioButton(rendered, 0, 'Scenario heading'));
      expect(
        rendered.getAllByRole('textbox', { name: /^Option / }),
      ).toHaveLength(1);
      expect(
        rendered.getByRole('textbox', { name: 'Feedback message' }),
      ).toHaveValue('Saved feedback');
      expect(
        within(
          rendered.getByRole('group', { name: 'Select an icon' }),
        ).getByRole('button'),
      ).toHaveTextContent('Warning');
      await user.click(sidebarButton(rendered, 'Setup'));
    }
    await user.click(rendered.getByRole('button', { name: 'Save' }));
    expect(mockOnSave.mock.calls[0][0].scenarioData.scenarios).toEqual([
      scenario,
    ]);
  });

  it('calls onCancel from the footer', async () => {
    const { screen: rendered, user, mockOnCancel } = specRender();

    await user.click(rendered.getByRole('button', { name: 'Cancel' }));
    expect(mockOnCancel).toHaveBeenCalledTimes(1);
  });

  it('saves the edited title', async () => {
    const { screen: rendered, user, mockOnSave } = specRender(validData());

    await user.click(
      rendered.getByRole('button', { name: 'Edit display name' }),
    );
    const titleInput = rendered.getByRole('textbox', { name: 'Display name' });
    await user.clear(titleInput);
    await user.type(titleInput, 'Renamed Scenario{Enter}');
    expect(
      rendered.getByRole('heading', { name: 'Renamed Scenario' }),
    ).toBeInTheDocument();

    await user.click(rendered.getByRole('button', { name: 'Save' }));
    expect(mockOnSave).toHaveBeenCalledWith(
      expect.objectContaining({ displayName: 'Renamed Scenario' }),
    );
  });

  it.each([
    ['no stored palette', undefined],
    ['a palette the theme dropped', 'primary-retired'],
  ])('saves the default palette in place of %s', async (_case, stored) => {
    const {
      screen: rendered,
      user,
      mockOnSave,
    } = specRender(
      validData({
        colorVariant: stored as Data['scenarioData']['colorVariant'],
      }),
    );

    await user.click(rendered.getByRole('button', { name: 'Save' }));
    expect(mockOnSave).toHaveBeenCalledWith(
      expect.objectContaining({
        scenarioData: expect.objectContaining({
          colorVariant: 'primary-navy',
        }),
      }),
    );
  });

  it('saves the palette the author picked', async () => {
    const { screen: rendered, user, mockOnSave } = specRender(validData());

    await user.click(rendered.getByRole('radio', { name: /Lake/ }));
    await user.click(rendered.getByRole('button', { name: 'Save' }));
    expect(mockOnSave).toHaveBeenCalledWith(
      expect.objectContaining({
        scenarioData: expect.objectContaining({
          colorVariant: 'primary-lake',
        }),
      }),
    );
  });
});

describe('Studio editor validation', () => {
  /** Reject the save the way `studio_save` would, with codes and paths. */
  const rejectingSave = (payload: Record<string, string[]>) => () =>
    Promise.reject(new StudioSaveError(parseServerErrors(payload)));

  it('surfaces a rejected save with an alert, sidebar badge and inline error', async () => {
    const {
      screen: rendered,
      user,
      mockOnSave,
    } = specRender(
      validData({
        introduction: { heading: '', description: '', imageURL: '' },
      }),
      rejectingSave({
        string_too_short: ['scenarioData.introduction.heading'],
      }),
    );

    await user.click(rendered.getByRole('button', { name: 'Save' }));

    // The backend is the authority now, so the save is attempted before the
    // editor knows anything is wrong.
    expect(mockOnSave).toHaveBeenCalledTimes(1);
    const alert = rendered.getByRole('alert');
    expect(alert).toHaveTextContent("We couldn't save your exercise");
    // The summary lists what is missing by section, then by field.
    expect(alert).toHaveTextContent('The following items are required:');
    expect(within(alert).getByText('Introduction:')).toBeInTheDocument();
    expect(within(alert).getByText('Heading')).toBeInTheDocument();
    // The field is on screen, so its message does not repeat where it is.
    const panel = rendered.getByRole('heading', {
      name: 'Introduction',
    }).parentElement as HTMLElement;
    expect(within(panel).getByText('Add a heading')).toBeInTheDocument();
    expect(
      sidebarButton(rendered, 'Introduction')
        .closest('.us-editor-nav-item')
        ?.querySelector('.us-editor-error-badge'),
    ).not.toBeNull();
    // The editor switches to the first invalid section.
    expect(sidebarButton(rendered, 'Introduction')).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('lists missing fields by section, then the other errors', async () => {
    const { screen: rendered, user } = specRender(
      validData(),
      rejectingSave({
        string_too_short: [
          'scenarioData.outcome.heading',
          'scenarioData.scenarios[0].prompt',
          'scenarioData.scenarios[0].heading',
        ],
        literal_error: ['scenarioData.colorVariant'],
      }),
    );

    await user.click(rendered.getByRole('button', { name: 'Save' }));

    const [groups, others] = within(rendered.getByRole('alert'))
      .getAllByRole('list')
      .filter((list) => list.parentElement?.tagName !== 'LI');
    expect(
      within(groups)
        .getAllByRole('listitem')
        .filter((item) => item.parentElement === groups)
        .map((item) => item.textContent),
    ).toEqual(['Scenario 1:HeadingPrompt text', 'Outcome:Heading']);
    expect(others).toHaveTextContent(
      'Choose one of the available background colours',
    );
  });

  it('clears the alert and inline error once the field is fixed', async () => {
    const { screen: rendered, user } = specRender(
      validData({
        introduction: { heading: '', description: '<p>Text</p>', imageURL: '' },
      }),
      rejectingSave({
        string_too_short: ['scenarioData.introduction.heading'],
      }),
    );

    await user.click(rendered.getByRole('button', { name: 'Save' }));
    expect(
      rendered.getByText("We couldn't save your exercise"),
    ).toBeInTheDocument();

    await user.type(rendered.getByLabelText('Heading'), 'A new heading');

    expect(
      rendered.queryByText("We couldn't save your exercise"),
    ).not.toBeInTheDocument();
    expect(
      sidebarButton(rendered, 'Introduction')
        .closest('.us-editor-nav-item')
        ?.querySelector('.us-editor-error-badge'),
    ).toBeNull();
  });

  it('reports the scenario count rule returned by the server', async () => {
    const { screen: rendered, user } = specRender(
      validData(),
      rejectingSave({ min_items: ['scenarioData.scenarios'] }),
    );

    await user.click(rendered.getByRole('button', { name: 'Save' }));

    expect(rendered.getByText('Add at least one scenario')).toBeInTheDocument();
    // Count rules belong to no section, so nothing is highlighted.
    expect(
      rendered
        .getByRole('navigation', { name: 'Editor sections' })
        .querySelector('.us-editor-error-badge'),
    ).toBeNull();
  });

  it('maps a rejected rich text body to its section', async () => {
    const { screen: rendered, user } = specRender(
      validData({
        outcome: {
          heading: 'Outcome',
          description: '<p>&nbsp;</p>',
          displaySelectedOptions: false,
        },
      }),
      rejectingSave({ string_too_short: ['scenarioData.outcome.description'] }),
    );

    await user.click(rendered.getByRole('button', { name: 'Save' }));

    expect(rendered.getAllByText('Add some text').length).toBeGreaterThan(0);
    expect(sidebarButton(rendered, 'Outcome')).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('shows server field errors inline', async () => {
    const serverRejection = new StudioSaveError(
      parseServerErrors({ string_too_short: ['scenarioData.outcome.heading'] }),
    );
    const {
      screen: rendered,
      user,
      mockOnSave,
    } = specRender(validData(), () => Promise.reject(serverRejection));

    await user.click(rendered.getByRole('button', { name: 'Save' }));

    expect(mockOnSave).toHaveBeenCalledTimes(1);
    expect(rendered.getAllByText('Add a heading').length).toBeGreaterThan(0);
    expect(sidebarButton(rendered, 'Outcome')).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(
      sidebarButton(rendered, 'Outcome')
        .closest('.us-editor-nav-item')
        ?.querySelector('.us-editor-error-badge'),
    ).not.toBeNull();
  });

  it('drops stale server errors once the author edits the value', async () => {
    const { screen: rendered, user } = specRender(validData(), () =>
      Promise.reject(
        new StudioSaveError(
          parseServerErrors({
            string_too_short: ['scenarioData.outcome.heading'],
          }),
        ),
      ),
    );

    await user.click(rendered.getByRole('button', { name: 'Save' }));
    expect(rendered.getAllByText('Add a heading').length).toBeGreaterThan(0);

    await user.type(rendered.getByLabelText('Heading'), '!');

    expect(rendered.queryByText('Add a heading')).not.toBeInTheDocument();
  });

  it('shows unattributable server messages without a section badge', async () => {
    const {
      screen: rendered,
      user,
      mockOnSave,
    } = specRender(validData(), () =>
      Promise.reject(
        new StudioSaveError(parseServerErrors('Something went wrong')),
      ),
    );

    await user.click(rendered.getByRole('button', { name: 'Save' }));

    expect(mockOnSave).toHaveBeenCalledTimes(1);
    expect(rendered.getByText('Something went wrong')).toBeInTheDocument();
    expect(
      rendered
        .queryAllByRole('navigation', { name: 'Editor sections' })[0]
        .querySelectorAll('.us-editor-error-badge').length,
    ).toBe(0);
    // A failed save must leave the editor usable again.
    expect(rendered.getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it("preserves the author's edits when the save is rejected", async () => {
    const {
      screen: rendered,
      user,
      mockOnSave,
    } = specRender(
      validData({
        introduction: { heading: '', description: '', imageURL: '' },
        outcome: {
          heading: '',
          description: '<p>Summary</p>',
          displaySelectedOptions: false,
        },
      }),
      rejectingSave({
        string_too_short: [
          'scenarioData.introduction.heading',
          'scenarioData.outcome.heading',
        ],
      }),
    );

    await user.click(rendered.getByRole('button', { name: 'Save' }));
    expect(sidebarButton(rendered, 'Introduction')).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(rendered.getByRole('alert')).toHaveTextContent('Outcome:Heading');

    const heading = rendered.getByLabelText('Heading');
    await user.type(heading, 'Kept value');

    expect(mockOnSave).toHaveBeenCalledTimes(1);
    expect(heading).toHaveValue('Kept value');
    // Editing invalidates the whole server response: the errors describe the
    // values that were rejected, so they are cleared until the next attempt.
    expect(rendered.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('disables Save while the request is in flight', async () => {
    let resolveSave: () => void = () => {};
    const { screen: rendered, user } = specRender(
      validData(),
      () =>
        new Promise<void>((resolve) => {
          resolveSave = resolve;
        }),
    );

    await user.click(rendered.getByRole('button', { name: 'Save' }));
    const saving = rendered.getByRole('button', { name: 'Saving…' });
    expect(saving).toBeDisabled();

    resolveSave();
    expect(await rendered.findByRole('button', { name: 'Save' })).toBeEnabled();
  });
});
