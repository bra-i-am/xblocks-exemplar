import { useEffect, useId, useRef, useState } from 'react';
import { FieldArray, useFormikContext } from 'formik';
import {
  Button,
  Icon,
  IconButton,
  MenuItem,
  SelectMenu,
} from '@openedx/paragon';
import Form from '@openedx/paragon/dist/Form';
import {
  Add,
  Cancel,
  CheckCircleOutline,
  ChatBubbleOutline,
  DeleteOutline,
  Warning,
} from '@openedx/paragon/icons';
import { SimpleRichTextEditor } from '@/shared/components/TinyMCE';
import { BODY_PLUGINS, BODY_TOOLBAR } from '../richText';
import type { Data, FeedbackType, Option } from '../../apiTypes';
import { emptyOption } from '../utils';
import { useFieldError } from '../ValidationContext';

const FEEDBACK_ICONS = {
  Correct: CheckCircleOutline,
  Incorrect: Cancel,
  Warning,
} satisfies Record<FeedbackType, typeof CheckCircleOutline>;

const FEEDBACK_TYPES = Object.keys(FEEDBACK_ICONS) as FeedbackType[];

interface FeedbackTypeMenuProps {
  value: FeedbackType;
  onChange: (type: FeedbackType) => void;
  labelId: string;
}

function FeedbackTypeMenu({ value, onChange, labelId }: FeedbackTypeMenuProps) {
  const [shownValue, setShownValue] = useState(value);
  const [menuKey, setMenuKey] = useState(0);
  if (value !== shownValue) {
    setShownValue(value);
    setMenuKey((key) => key + 1);
  }

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      onMouseDown={(event) => {
        if ((event.target as Element).closest('.pgn__menu-select-popup')) {
          event.preventDefault();
        }
      }}
    >
      <SelectMenu key={menuKey} className="us-feedback-type-menu">
        {FEEDBACK_TYPES.map((type) => (
          <MenuItem
            key={type}
            type="button"
            defaultSelected={type === value}
            onClick={() => {
              setShownValue(type);
              onChange(type);
            }}
          >
            <span className="us-feedback-type">
              <Icon src={FEEDBACK_ICONS[type]} aria-hidden="true" />
              {type}
            </span>
          </MenuItem>
        ))}
      </SelectMenu>
    </div>
  );
}

/** Positional labels without imposing an artificial option limit (A … Z, AA …). */
function optionLabel(index: number): string {
  let label = '';
  for (
    let position = index + 1;
    position > 0;
    position = Math.floor((position - 1) / 26)
  ) {
    label = String.fromCharCode(65 + ((position - 1) % 26)) + label;
  }
  return label;
}

interface OptionEditorProps {
  option: Option;
  index: number;
  /** Formik path of the option, e.g. `scenarioData.scenarios[0].options[1]`. */
  path: string;
  /** Prefix for element ids, unique to the scenario editor. */
  idPrefix: string;
  expanded: boolean;
  canDelete: boolean;
  onToggleFeedback: () => void;
  onDelete: () => void;
  /** Ref for the option's text input, used to focus a newly added option. */
  inputRef: (node: HTMLInputElement | null) => void;
}

/** One answer option: its text, and the feedback shown when it is selected. */
function OptionEditor({
  option,
  index,
  path,
  idPrefix,
  expanded,
  canDelete,
  onToggleFeedback,
  onDelete,
  inputRef,
}: OptionEditorProps) {
  const { handleChange, setFieldValue } = useFormikContext<Data>();
  const label = optionLabel(index);
  const feedbackId = `${idPrefix}-feedback-${index}`;
  const valueError = useFieldError(`${path}.value`);

  return (
    <div className="us-option">
      <div className="us-option-row">
        <span className="us-option-label" aria-hidden="true">
          {label}
        </span>
        <div className="us-option-input">
          <Form.Control
            ref={inputRef}
            aria-label={`Option ${label}`}
            name={`${path}.value`}
            placeholder="Enter an option"
            value={option.value}
            isInvalid={Boolean(valueError)}
            onChange={handleChange}
          />
          {valueError && (
            <Form.Control.Feedback type="invalid">
              {valueError}
            </Form.Control.Feedback>
          )}
        </div>
        <IconButton
          type="button"
          src={ChatBubbleOutline}
          alt={`${expanded ? 'Hide' : 'Show'} feedback for option ${label}`}
          aria-expanded={expanded}
          aria-controls={feedbackId}
          onClick={onToggleFeedback}
        />
        <IconButton
          type="button"
          src={DeleteOutline}
          alt={`Delete option ${label}`}
          disabled={!canDelete}
          onClick={onDelete}
        />
      </div>
      <div className="us-option-feedback" id={feedbackId} hidden={!expanded}>
        <p>Show following feedback when {label} is selected:</p>
        <Form.Group>
          <span id={`${feedbackId}-type`} className="pgn__form-label">
            Select an icon
          </span>
          <FeedbackTypeMenu
            labelId={`${feedbackId}-type`}
            value={option.type}
            onChange={(type) => setFieldValue(`${path}.type`, type)}
          />
        </Form.Group>
        <Form.Group controlId={`${feedbackId}-message`}>
          <Form.Label>Feedback message</Form.Label>
          <Form.Control
            as="textarea"
            rows={3}
            name={`${path}.feedback`}
            value={option.feedback}
            onChange={handleChange}
          />
        </Form.Group>
      </div>
    </div>
  );
}

interface ScenarioSectionProps {
  index: number;
  /** Focus the heading on mount: set for a scenario that was just added. */
  autoFocus?: boolean;
}

export default function ScenarioSection({
  index,
  autoFocus = false,
}: ScenarioSectionProps) {
  const { values, handleChange, handleBlur, setFieldValue } =
    useFormikContext<Data>();
  const scenario = values.scenarioData.scenarios[index];
  const path = `scenarioData.scenarios[${index}]`;
  const id = useId();
  // Expansion is editor-only state, never included in the saved scenario.
  const [expanded, setExpanded] = useState<number[]>([0]);
  const focusNewOption = useRef<number | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const headingInput = useRef<HTMLInputElement>(null);
  const headingError = useFieldError(`${path}.heading`);
  const descriptionError = useFieldError(`${path}.description`);
  const instructionTitleError = useFieldError(`${path}.instructionTitle`);
  const instructionDescriptionError = useFieldError(
    `${path}.instructionDescription`,
  );
  const promptError = useFieldError(`${path}.prompt`);

  useEffect(() => {
    if (autoFocus) {
      headingInput.current?.focus();
    }
  }, [autoFocus]);

  if (!scenario) return null;

  return (
    <section
      className="us-panel us-scenario-panel"
      aria-labelledby={`${id}-title`}
    >
      <h4 id={`${id}-title`}>Scenario {index + 1}</h4>
      <p className="us-section-help us-section">
        Scenarios describe the situation or context in which a question takes
        place. Each scenario includes an introduction, instructions, and a
        multiple-choice question. You can add up to 5 scenarios.
      </p>
      <section className="us-section" aria-labelledby={`${id}-introduction`}>
        <h5 id={`${id}-introduction`}>Introduction</h5>
        <Form.Group className="us-field" controlId={`${id}-heading`}>
          <Form.Label>Heading</Form.Label>
          <Form.Control
            ref={headingInput}
            name={`${path}.heading`}
            value={scenario.heading}
            isInvalid={Boolean(headingError)}
            onChange={handleChange}
            onBlur={handleBlur}
          />
          {headingError && (
            <Form.Control.Feedback type="invalid">
              {headingError}
            </Form.Control.Feedback>
          )}
        </Form.Group>
        <div className="us-field">
          <p className="us-rich-text-label">Paragraph</p>
          <SimpleRichTextEditor
            value={scenario.description}
            onEditorChange={(content) =>
              setFieldValue(`${path}.description`, content)
            }
            ariaLabel="Scenario introduction paragraph"
            plugins={BODY_PLUGINS}
            toolbar={BODY_TOOLBAR}
            height="240px"
            placeholder="Describe the scenario or context for the question"
          />
          {descriptionError && (
            <Form.Control.Feedback type="invalid">
              {descriptionError}
            </Form.Control.Feedback>
          )}
        </div>
      </section>
      <section className="us-section" aria-labelledby={`${id}-instructions`}>
        <h5 id={`${id}-instructions`}>Instructions</h5>
        <Form.Group className="us-field" controlId={`${id}-instruction-title`}>
          <Form.Label>Heading</Form.Label>
          <Form.Control
            name={`${path}.instructionTitle`}
            value={scenario.instructionTitle}
            isInvalid={Boolean(instructionTitleError)}
            onChange={handleChange}
            onBlur={handleBlur}
          />
          {instructionTitleError && (
            <Form.Control.Feedback type="invalid">
              {instructionTitleError}
            </Form.Control.Feedback>
          )}
        </Form.Group>
        <div className="us-field">
          <p className="us-rich-text-label">Paragraph</p>
          <SimpleRichTextEditor
            value={scenario.instructionDescription}
            onEditorChange={(content) =>
              setFieldValue(`${path}.instructionDescription`, content)
            }
            ariaLabel="Scenario instructions paragraph"
            plugins={BODY_PLUGINS}
            toolbar={BODY_TOOLBAR}
            height="240px"
            placeholder={
              'Describe to the learner what they need to do e.g. "Choose the explanation that best matches your first reaction"'
            }
          />
          {instructionDescriptionError && (
            <Form.Control.Feedback type="invalid">
              {instructionDescriptionError}
            </Form.Control.Feedback>
          )}
        </div>
      </section>
      <section className="us-section" aria-labelledby={`${id}-prompt`}>
        <h5 id={`${id}-prompt`}>Prompt</h5>
        <Form.Group controlId={`${id}-prompt-text`}>
          <Form.Label>Prompt Text</Form.Label>
          <Form.Control
            name={`${path}.prompt`}
            value={scenario.prompt}
            isInvalid={Boolean(promptError)}
            onChange={handleChange}
            onBlur={handleBlur}
          />
          {promptError && (
            <Form.Control.Feedback type="invalid">
              {promptError}
            </Form.Control.Feedback>
          )}
        </Form.Group>
      </section>
      <section className="us-section" aria-labelledby={`${id}-options`}>
        <h5 id={`${id}-options`}>Options with feedback</h5>
        <p className="us-section-help">
          Enter the answer options and choose the feedback message and icon
          shown when each option is selected.
        </p>
        <FieldArray name={`${path}.options`}>
          {({ push, remove }) => (
            <div className="us-options-editor">
              {scenario.options.map((option, optionIndex) => (
                <OptionEditor
                  key={optionIndex}
                  option={option}
                  index={optionIndex}
                  path={`${path}.options[${optionIndex}]`}
                  idPrefix={id}
                  expanded={expanded.includes(optionIndex)}
                  canDelete={scenario.options.length > 1}
                  onToggleFeedback={() =>
                    setExpanded((current) =>
                      current.includes(optionIndex)
                        ? current.filter((item) => item !== optionIndex)
                        : [...current, optionIndex],
                    )
                  }
                  onDelete={() => {
                    if (scenario.options.length <= 1) return;
                    remove(optionIndex);
                    setExpanded((current) =>
                      current
                        .filter((item) => item !== optionIndex)
                        .map((item) => (item > optionIndex ? item - 1 : item)),
                    );
                    addButton.current?.focus();
                  }}
                  inputRef={(node) => {
                    if (node && focusNewOption.current === optionIndex) {
                      node.focus();
                      focusNewOption.current = null;
                    }
                  }}
                />
              ))}
              <Button
                type="button"
                variant="link"
                ref={addButton}
                iconBefore={Add}
                onClick={() => {
                  focusNewOption.current = scenario.options.length;
                  setExpanded((current) => [
                    ...current,
                    scenario.options.length,
                  ]);
                  push(emptyOption());
                }}
              >
                Add option
              </Button>
            </div>
          )}
        </FieldArray>
      </section>
    </section>
  );
}
