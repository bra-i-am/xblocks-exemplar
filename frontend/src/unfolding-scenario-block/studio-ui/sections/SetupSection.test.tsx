import { describe, it, expect } from 'vitest';
import { render } from '@opencraft/xblock-react-utils/testing';
import { within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Formik } from 'formik';
import SetupSection from './SetupSection';
import type { Data, ScenarioData } from '../../apiTypes';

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

const renderSection = (data: Data = defaultData) =>
  render(
    <Formik initialValues={data} onSubmit={() => {}}>
      <SetupSection />
    </Formik>,
  );

describe('SetupSection', () => {
  it('renders the interaction radiogroup with Explore selected by default', () => {
    const screen = renderSection();
    const group = screen.getByRole('radiogroup', {
      name: 'How learners interact',
    });

    const explore = within(group).getByRole('radio', { name: /Explore/ });
    const selectOne = within(group).getByRole('radio', {
      name: /Select an Answer/,
    });
    expect(explore).toBeChecked();
    expect(selectOne).not.toBeChecked();
  });

  it('selects the other interaction type on click', async () => {
    const user = userEvent.setup();
    const screen = renderSection();

    const selectOne = screen.getByRole('radio', { name: /Select an Answer/ });
    await user.click(selectOne);

    expect(selectOne).toBeChecked();
    expect(screen.getByRole('radio', { name: /Explore/ })).not.toBeChecked();
  });

  it('exposes real radio inputs that are all keyboard reachable', () => {
    const screen = renderSection();
    const group = screen.getByRole('radiogroup', {
      name: 'How learners interact',
    });

    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(2);
    for (const radio of radios) {
      // Native radios are focusable without roving tabindex bookkeeping, and
      // the browser handles arrow-key selection.
      expect(radio).toBeEnabled();
      expect(radio.tagName).toBe('INPUT');
      expect(radio).not.toHaveAttribute('tabindex', '-1');
    }
  });

  it('renders the three colour palettes, with the default selected', () => {
    // `defaultData` stores no palette, as blocks saved before palettes did.
    const screen = renderSection();
    const group = screen.getByRole('radiogroup', { name: 'Colour Palette' });

    const swatches = within(group).getAllByRole('radio');
    expect(swatches).toHaveLength(3);
    expect(within(group).getByRole('radio', { name: /Navy/ })).toBeChecked();
    expect(
      within(group).getByRole('radio', { name: /Blue/ }),
    ).not.toBeChecked();
    expect(
      within(group).getByRole('radio', { name: /Lake/ }),
    ).not.toBeChecked();
    expect(
      within(group).getByRole('radio', { name: /Navy/ }),
    ).toBeInTheDocument();
    expect(
      within(group).getByRole('radio', { name: /Blue/ }),
    ).toBeInTheDocument();
    expect(
      within(group).getByRole('radio', { name: /Lake/ }),
    ).toBeInTheDocument();
  });

  it('paints each palette swatch from its CSS class, as in the design', async () => {
    const user = userEvent.setup();
    const screen = renderSection();
    const navy = screen.getByRole('radio', { name: /Navy/ });
    // The card wrapper owns the input and the label content.
    const card = navy.closest('.us-swatch') as HTMLElement;

    const tiles = () => [
      ...card.querySelectorAll<HTMLElement>('.us-swatch-tile'),
    ];
    expect(tiles()).toHaveLength(2);
    // Colour values live in palettes.scss; the markup only carries the class,
    // so the preview and the block share one definition. An inline
    // `style.background` here would mean the tokens had crept back into TS.
    for (const tile of tiles()) {
      expect(tile).toHaveClass('us-palette-primary-navy');
      expect(tile.style.background).toBe('');
    }
    // The design shows the palette twice: the plain tile is the activity
    // background (`--unfolding-scenario-color-bg-main`) and the emphasised tile
    // is its darker tone (`…-bg-emphasis`). Both take the palette's text colour,
    // and `us-swatch-tile--emphasis` is the only thing telling them apart, so a
    // swapped or duplicated modifier would make the two tiles render identically.
    expect(tiles()[0]).not.toHaveClass('us-swatch-tile--emphasis');
    expect(tiles()[1]).toHaveClass('us-swatch-tile--emphasis');

    // The check badge follows the selection: Navy (the default) has it until
    // another palette is picked.
    const lakeCard = screen
      .getByRole('radio', { name: /Lake/ })
      .closest('.us-swatch') as HTMLElement;
    expect(card.querySelector('.us-swatch-check')).not.toBeNull();
    expect(lakeCard.querySelector('.us-swatch-check')).toBeNull();
    await user.click(screen.getByRole('radio', { name: /Lake/ }));
    expect(lakeCard.querySelector('.us-swatch-check')).not.toBeNull();
    expect(card.querySelector('.us-swatch-check')).toBeNull();
  });

  it('selects the default in place of an unavailable saved palette', () => {
    const screen = renderSection({
      ...defaultData,
      scenarioData: {
        ...defaultData.scenarioData,
        // Stored data predates the type: an id the current theme dropped.
        colorVariant: 'primary-retired' as ScenarioData['colorVariant'],
      },
    });

    expect(screen.getByRole('radio', { name: /Navy/ })).toBeChecked();
    // Replaced silently: the author just sees the default selected.
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('selects a colour palette and shows the existing selection', async () => {
    const user = userEvent.setup();
    const screen = renderSection();

    const lake = screen.getByRole('radio', { name: /Lake/ });
    await user.click(lake);
    expect(lake).toBeChecked();

    const navy = screen.getByRole('radio', { name: /Navy/ });
    await user.click(navy);
    expect(navy).toBeChecked();
    expect(lake).not.toBeChecked();
  });
});
