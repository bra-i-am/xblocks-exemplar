import { describe, expect, it } from 'vitest';
import {
  StudioSaveError,
  classifySaveFailure,
  codeForType,
  fieldLabel,
  firstErrorSection,
  messageFor,
  parseServerErrors,
} from './validation';

describe('messageFor', () => {
  it.each([
    ['scenarioData.introduction.heading', 'Add a heading'],
    ['scenarioData.introduction.description', 'Add some text'],
    ['scenarioData.scenarios[0].heading', 'Add a heading'],
    ['scenarioData.scenarios[1].description', 'Add some text'],
    ['scenarioData.scenarios[0].instructionTitle', 'Add a heading'],
    ['scenarioData.scenarios[0].instructionDescription', 'Add some text'],
    ['scenarioData.scenarios[2].prompt', 'Add a prompt'],
    ['scenarioData.scenarios[0].options[1].value', 'Add text for this option'],
    ['scenarioData.outcome.heading', 'Add a heading'],
    ['scenarioData.outcome.description', 'Add some text'],
  ])('gives the inline message for a required %s', (path, message) => {
    expect(messageFor('required', path)).toBe(message);
  });

  it('gives copy for the scenario count rules', () => {
    expect(messageFor('min_items', 'scenarioData.scenarios')).toBe(
      'Add at least one scenario',
    );
    expect(messageFor('max_items', 'scenarioData.scenarios')).toBe(
      'Remove scenarios until 5 remain',
    );
  });

  it('gives copy for a scenario with no options', () => {
    expect(messageFor('min_items', 'scenarioData.scenarios[1].options')).toBe(
      'Add at least one option to scenario 2',
    );
  });

  it('gives copy for an unknown background colour', () => {
    expect(messageFor('invalid_choice', 'scenarioData.colorVariant')).toBe(
      'Choose one of the available background colours',
    );
  });

  it('returns null when there is no copy for the path', () => {
    expect(messageFor('required', 'scenarioData.unknownField')).toBeNull();
    expect(messageFor('some_new_code', 'scenarioData.outcome.heading')).toBe(
      null,
    );
  });
});

describe('fieldLabel', () => {
  it.each([
    ['scenarioData.introduction.heading', 'Heading'],
    ['scenarioData.outcome.description', 'Paragraph'],
    ['scenarioData.scenarios[0].heading', 'Heading'],
    ['scenarioData.scenarios[0].description', 'Paragraph'],
    ['scenarioData.scenarios[0].instructionTitle', 'Instructions heading'],
    [
      'scenarioData.scenarios[0].instructionDescription',
      'Instructions paragraph',
    ],
    ['scenarioData.scenarios[0].prompt', 'Prompt text'],
    ['scenarioData.scenarios[0].options[27].value', 'Option AB'],
  ])('labels %s as %s', (path, label) => {
    expect(fieldLabel(path)).toBe(label);
  });

  it('is empty for a path that is not a required field', () => {
    expect(fieldLabel('scenarioData.colorVariant')).toBe('');
    expect(fieldLabel('scenarioData.scenarios[0].options')).toBe('');
  });
});

describe('codeForType', () => {
  it.each([
    ['string_too_short', 'required'],
    ['blank_html', 'required'],
    ['literal_error', 'invalid_choice'],
    ['min_items', 'min_items'],
    ['some_new_type', 'some_new_type'],
  ])('maps %s to %s', (type, code) => {
    expect(codeForType(type)).toBe(code);
  });
});

describe('parseServerErrors', () => {
  it('maps error types and paths to fields and sections', () => {
    const result = parseServerErrors({
      string_too_short: [
        'scenarioData.introduction.heading',
        'scenarioData.scenarios[1].prompt',
      ],
    });

    expect(result.errors).toEqual({
      'scenarioData.introduction.heading': 'Add a heading',
      'scenarioData.scenarios[1].prompt': 'Add a prompt',
    });
    expect(result.sections).toEqual(['introduction', 'scenario:1']);
    expect(result.unmapped).toEqual([]);
  });

  it('groups missing fields by section, both in the order shown', () => {
    const result = parseServerErrors({
      blank_html: [
        'scenarioData.outcome.description',
        'scenarioData.scenarios[1].instructionDescription',
      ],
      string_too_short: [
        'scenarioData.scenarios[1].options[1].value',
        'scenarioData.outcome.heading',
        'scenarioData.scenarios[1].heading',
        'scenarioData.scenarios[0].prompt',
        'scenarioData.introduction.description',
      ],
    });

    expect(
      result.missing.map(({ title, fields }) => [
        title,
        fields.map(({ label }) => label),
      ]),
    ).toEqual([
      ['Introduction', ['Paragraph']],
      ['Scenario 1', ['Prompt text']],
      ['Scenario 2', ['Heading', 'Instructions paragraph', 'Option B']],
      ['Outcome', ['Heading', 'Paragraph']],
    ]);
  });

  it('keeps errors other than missing fields out of the groups', () => {
    const result = parseServerErrors({
      literal_error: ['scenarioData.colorVariant'],
      min_items: ['scenarioData.scenarios[0].options'],
    });

    expect(result.missing).toEqual([]);
    expect(result.errors).toEqual({
      'scenarioData.colorVariant':
        'Choose one of the available background colours',
      'scenarioData.scenarios[0].options':
        'Add at least one option to scenario 1',
    });
  });

  it('keeps the count rules unattributed, with their own copy', () => {
    const result = parseServerErrors({
      max_items: ['scenarioData.scenarios'],
    });

    expect(result.errors).toEqual({});
    expect(result.unmapped).toEqual(['Remove scenarios until 5 remain']);
    expect(result.sections).toEqual([]);
  });

  it('falls back to the raw type for paths it cannot attribute', () => {
    const result = parseServerErrors({
      string_too_short: ['scenarioData.unknownField'],
      some_new_code: ['scenarioData.otherField'],
    });

    expect(result.errors).toEqual({});
    expect(result.unmapped).toEqual([
      'string_too_short (scenarioData.unknownField)',
      'some_new_code (scenarioData.otherField)',
    ]);
  });

  it('maps blank rich text and unknown choices to their copy', () => {
    const result = parseServerErrors({
      blank_html: ['scenarioData.outcome.description'],
      literal_error: ['scenarioData.colorVariant'],
    });

    expect(result.errors).toEqual({
      'scenarioData.outcome.description': 'Add some text',
      'scenarioData.colorVariant':
        'Choose one of the available background colours',
    });
  });

  it('still accepts the codes older backends sent', () => {
    const result = parseServerErrors({
      required: ['scenarioData.introduction.heading'],
      invalid_choice: ['scenarioData.colorVariant'],
    });

    expect(result.errors).toEqual({
      'scenarioData.introduction.heading': 'Add a heading',
      'scenarioData.colorVariant':
        'Choose one of the available background colours',
    });
  });

  it('shows the raw code for a known path with no copy', () => {
    const result = parseServerErrors({
      some_new_code: ['scenarioData.outcome.heading'],
    });

    expect(result.errors).toEqual({
      'scenarioData.outcome.heading': 'some_new_code',
    });
    expect(result.sections).toEqual(['outcome']);
  });

  it('accepts legacy string payloads', () => {
    expect(parseServerErrors('Field: x Error: y').unmapped).toEqual([
      'Field: x Error: y',
    ]);
  });

  it.each([null, undefined, 42, ['a']])(
    'returns no errors for an unexpected payload (%s)',
    (payload) => {
      expect(parseServerErrors(payload)).toEqual({
        errors: {},
        missing: [],
        unmapped: [],
        sections: [],
      });
    },
  );
});

describe('firstErrorSection', () => {
  it('falls back when nothing is attributable', () => {
    expect(firstErrorSection({ sections: [] })).toBe('introduction');
    expect(firstErrorSection({ sections: [] }, 'setup')).toBe('setup');
  });
});

describe('StudioSaveError', () => {
  it('carries the parsed result for the editor', () => {
    const error = new StudioSaveError({
      errors: { 'scenarioData.outcome.heading': 'Required' },
      missing: [
        {
          section: 'outcome',
          title: 'Outcome',
          fields: [{ path: 'scenarioData.outcome.heading', label: 'Heading' }],
        },
      ],
      unmapped: [],
      sections: ['outcome'],
    });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('StudioSaveError');
    expect(error.fieldErrors).toEqual({
      'scenarioData.outcome.heading': 'Required',
    });
    expect(error.missing).toHaveLength(1);
    expect(error.sections).toEqual(['outcome']);
  });
});

describe('classifySaveFailure', () => {
  it('treats a structured payload as a validation rejection', () => {
    const failure = classifySaveFailure({
      string_too_short: ['scenarioData.introduction.heading'],
    });

    expect('rejection' in failure).toBe(true);
    expect('rejection' in failure && failure.rejection.errors).toEqual({
      'scenarioData.introduction.heading': 'Add a heading',
    });
  });

  it('still rejects when only count rules failed', () => {
    const failure = classifySaveFailure({
      min_items: ['scenarioData.scenarios'],
    });

    expect('rejection' in failure).toBe(true);
    expect('rejection' in failure && failure.rejection.unmapped).toEqual([
      'Add at least one scenario',
    ]);
  });

  it.each([
    ['Something went wrong', 'Something went wrong'],
    [undefined, ''],
    [['a'], ''],
  ])('reports %s as a notification', (payload, message) => {
    expect(classifySaveFailure(payload)).toEqual({ message });
  });
});
