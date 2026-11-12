import { useId } from 'react';
import { Check, HelpOutline, Visibility } from '@openedx/paragon/icons';
import { Icon } from '@openedx/paragon';
import Form from '@openedx/paragon/dist/Form';
import { useFormikContext } from 'formik';
import type { Data, InteractionType } from '../../apiTypes';
import {
  COLOR_PALETTES,
  resolveColourPalette,
  paletteClass,
  type ColourPalette,
} from '../../palettes';

interface InteractionCardProps {
  value: InteractionType;
  label: string;
  description: string;
  icon: typeof Visibility;
  selected: boolean;
}

function InteractionCard({
  value,
  label,
  description,
  icon,
  selected,
}: InteractionCardProps) {
  return (
    <Form.Radio
      value={value}
      className={`us-interaction-card${selected ? ' us-interaction-card--selected' : ''}`}
      labelClassName="us-interaction-card-label"
      description={description}
    >
      <Icon
        src={icon}
        className="us-interaction-card-icon"
        aria-hidden="true"
      />
      {label}
    </Form.Radio>
  );
}

interface ColourSwatchProps {
  palette: ColourPalette;
  selected: boolean;
}

function ColourSwatch({ palette, selected }: ColourSwatchProps) {
  // The tiles carry the palette class, so the swatch is painted by the same CSS
  // the block itself uses; no colour values here.
  const paletteClassName = paletteClass(palette.id);
  // Built rather than joined from a list with empties: `paletteClass` answers `''`
  // when an id is unknown, so appending it unconditionally would emit a trailing
  // space and an empty class name.
  const tileClass = (emphasis = false) =>
    paletteClassName
      ? `us-swatch-tile${emphasis ? ' us-swatch-tile--emphasis' : ''} ${paletteClassName}`
      : `us-swatch-tile${emphasis ? ' us-swatch-tile--emphasis' : ''}`;
  return (
    <Form.Radio
      value={palette.id}
      className={`us-swatch${selected ? ' us-swatch--selected' : ''}`}
      labelClassName="us-swatch-body"
    >
      <span className="us-swatch-preview">
        <span className={tileClass()}>
          <span className="us-swatch-sample">Aa</span>
          <span className="us-swatch-rule" />
        </span>
        <span className={tileClass(true)}>
          <span className="us-swatch-sample">Aa</span>
          <span className="us-swatch-rule" />
        </span>
      </span>
      <span className="us-swatch-name">{palette.label}</span>
      {selected && (
        <Icon src={Check} className="us-swatch-check" aria-hidden="true" />
      )}
    </Form.Radio>
  );
}

export default function SetupSection() {
  const { values, handleChange } = useFormikContext<Data>();
  const { interactionType, colorVariant } = values.scenarioData;
  // A block always has a palette: a missing or dropped one shows (and saves,
  // see `StudioUI`) as the default.
  const selectedPalette = resolveColourPalette(colorVariant);
  const id = useId();

  return (
    <section className="us-panel" aria-labelledby={`${id}-title`}>
      <h4 id={`${id}-title`}>Setup</h4>
      <section className="us-section">
        <h5>How Learners Interact</h5>
        <p className="us-section-help">
          Choose how learners interact with each scenario.
        </p>
        <Form.RadioSet
          name="scenarioData.interactionType"
          value={interactionType}
          aria-label="How learners interact"
          className="us-interaction-grid"
          onChange={handleChange}
        >
          <InteractionCard
            value="Explore"
            label="Explore"
            icon={Visibility}
            selected={interactionType === 'Explore'}
            description="Learners must read every option's feedback before they can continue. A general outcome is shown at the end."
          />
          <InteractionCard
            value="SelectOne"
            label="Select an Answer"
            icon={HelpOutline}
            selected={interactionType === 'SelectOne'}
            description="Learners choose one option per scenario and see feedback on their choice before continuing."
          />
        </Form.RadioSet>
      </section>
      <section className="us-section">
        <h5>Colour Palette</h5>
        <p className="us-section-help">
          Choose a colour palette. These colour combinations are set by your
          site operator.
        </p>
        <Form.RadioSet
          name="scenarioData.colorVariant"
          value={selectedPalette.id}
          aria-label="Colour Palette"
          className="us-swatch-grid"
          onChange={handleChange}
        >
          {COLOR_PALETTES.map((palette) => (
            <ColourSwatch
              key={palette.id}
              palette={palette}
              selected={selectedPalette.id === palette.id}
            />
          ))}
        </Form.RadioSet>
      </section>
    </section>
  );
}
