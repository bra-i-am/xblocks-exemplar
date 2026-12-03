import { describe, expect, it } from 'vitest';
import { render } from '@opencraft/xblock-react-utils/testing';
import { App } from './App.tsx';
import type { Data } from '../apiTypes.ts';

const makeData = (
  colorVariant?: Data['scenarioData']['colorVariant'],
): Data => ({
  displayName: '',
  scenarioData: {
    name: '',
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
    colorVariant,
  },
});

/** Stored data can hold ids the current theme no longer ships. */
const storedVariant = (id: string) =>
  id as Data['scenarioData']['colorVariant'];

const wrapperFor = (colorVariant?: Data['scenarioData']['colorVariant']) => {
  const { container } = render(
    <App usageId="example-usage-id" data={makeData(colorVariant)} />,
  );
  return container.querySelector<HTMLElement>(
    '.xblock-unfolding-scenario-wrapper',
  );
};

describe('App.tsx', () => {
  it('applies the stored palette as a class on the wrapper', () => {
    // Colour values live in palettes.scss; the markup only names the palette.
    expect(wrapperFor('primary-lake')).toHaveClass('us-palette-primary-lake');
  });

  // Data from an older backend can still hold no palette, or one the theme
  // has dropped; the block is never left without one.
  it.each([undefined, storedVariant(''), storedVariant('primary-retired')])(
    'falls back to the default palette for colorVariant=%s',
    (colorVariant) => {
      const wrapper = wrapperFor(colorVariant);

      expect(wrapper).toHaveClass(
        'xblock-unfolding-scenario-wrapper',
        'us-palette-primary-navy',
      );
    },
  );

  it('renders with minimal default data', () => {
    const screen = render(<App usageId="example-usage-id" data={makeData()} />);
    screen.getByText(/introduction to this unfolding scenario/);
    screen.getByText(/Launch/);

    // TODO more tests when the components are more stable
  });
});
