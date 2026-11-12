import type { SectionKey } from './components/EditorSidebar';
import { MAX_SCENARIOS } from './utils';

/** Field path → single message, keyed like the Formik field names. */
export type FieldErrors = Record<string, string>;

/** A required field the save was missing, as listed in the error summary. */
export interface MissingField {
  path: string;
  label: string;
}

/** The missing fields of one section, in form order. */
export interface MissingGroup {
  section: SectionKey;
  title: string;
  fields: MissingField[];
}

export interface ValidationResult {
  errors: FieldErrors;
  /** Required fields that were empty, grouped by section in sidebar order. */
  missing: MissingGroup[];
  /** Error messages that cannot be attributed to a field (count rules, server faults). */
  unmapped: string[];
  /** Sections that should show a sidebar badge, in panel order. */
  sections: SectionKey[];
}

const SECTION_ORDER: SectionKey[] = ['setup', 'introduction', 'outcome'];

const OPTION_LABEL = (index: number) => {
  let label = '';
  for (
    let position = index + 1;
    position > 0;
    position = Math.floor((position - 1) / 26)
  ) {
    label = String.fromCharCode(65 + ((position - 1) % 26)) + label;
  }
  return label;
};

/**
 * Pydantic error types, as `studio_save` reports them, mapped to the codes the
 * copy below is keyed on. Several types can mean the same thing to an author
 * (an empty string and blank rich text are both "required"). Types not listed
 * here are used as-is, so the count rules (`min_items`, `max_items`) and any
 * type without copy still come through.
 */
const ERROR_CODES: Record<string, string> = {
  string_too_short: 'required',
  blank_html: 'required',
  literal_error: 'invalid_choice',
};

export const codeForType = (type: string): string => ERROR_CODES[type] ?? type;

const SCENARIO_PATH = /^scenarioData\.scenarios\[(\d+)\]\.(.+)$/;
const OPTION_VALUE_PATH = /^options\[(\d+)\]\.value$/;

/**
 * The required fields of each kind of section, in form order: the label the
 * error summary lists them by, and the message shown under the field. The
 * field is already on screen, so the message does not say where it is.
 */
const PAGE_FIELDS: [string, string, string][] = [
  ['heading', 'Heading', 'Add a heading'],
  ['description', 'Paragraph', 'Add some text'],
];
const SCENARIO_FIELDS: [string, string, string][] = [
  ...PAGE_FIELDS,
  ['instructionTitle', 'Instructions heading', 'Add a heading'],
  ['instructionDescription', 'Instructions paragraph', 'Add some text'],
  ['prompt', 'Prompt text', 'Add a prompt'],
];
const OPTION_MESSAGE = 'Add text for this option';

interface RequiredField {
  label: string;
  message: string;
  /** Position in the form, so the summary lists fields in the order shown. */
  rank: number;
}

/** Not a required field: empty, so it has no label and no message. */
const NOT_REQUIRED: RequiredField = { label: '', message: '', rank: -1 };

const PAGE_PATH = /^scenarioData\.(?:introduction|outcome)\.(\w+)$/;

/** The required field at `path`; empty if `path` is not one. */
const requiredField = (path: string): RequiredField => {
  const scenario = path.match(SCENARIO_PATH);
  const field = scenario?.[2] ?? path.match(PAGE_PATH)?.[1] ?? '';
  const fields = scenario ? SCENARIO_FIELDS : PAGE_FIELDS;
  const rank = fields.findIndex(([key]) => key === field);
  if (rank >= 0) {
    const [, label, message] = fields[rank];
    return { label, message, rank };
  }
  const option = scenario ? field.match(OPTION_VALUE_PATH) : null;
  if (option) {
    const index = Number(option[1]);
    return {
      label: `Option ${OPTION_LABEL(index)}`,
      message: OPTION_MESSAGE,
      rank: SCENARIO_FIELDS.length + index,
    };
  }
  return NOT_REQUIRED;
};

/** Summary label for a required field, e.g. "Instructions heading"; empty if not one. */
export const fieldLabel = (path: string): string => requiredField(path).label;

/**
 * The validity rules live in the backend (`unfolding_scenario/types.py`), which
 * answers with Pydantic error types and the dotted paths that failed;
 * `codeForType` turns those types into the codes taken here. Messages for
 * fields are shown under the field, so they leave out where it is; messages
 * with no field to sit under ("Add at least one option to scenario 2") keep
 * their context.
 */
export const messageFor = (code: string, path: string): string | null => {
  if (code === 'required') {
    return requiredField(path).message || null;
  }

  if (path === 'scenarioData.scenarios') {
    if (code === 'min_items') {
      return 'Add at least one scenario';
    }
    if (code === 'max_items') {
      return `Remove scenarios until ${MAX_SCENARIOS} remain`;
    }
    return null;
  }

  if (code === 'min_items' && SCENARIO_PATH.test(path)) {
    return `Add at least one option to scenario ${
      Number(path.match(SCENARIO_PATH)?.[1]) + 1
    }`;
  }

  if (code === 'invalid_choice' && path === 'scenarioData.colorVariant') {
    return 'Choose one of the available background colours';
  }

  return null;
};

/** Title of a section in the error summary. */
const sectionTitle = (section: SectionKey): string => {
  if (section.startsWith('scenario:')) {
    return `Scenario ${Number(section.slice('scenario:'.length)) + 1}`;
  }
  return section.charAt(0).toUpperCase() + section.slice(1);
};

/** Missing required fields grouped by section, both in the order shown. */
const groupMissing = (paths: string[]): MissingGroup[] => {
  const bySection = new Map<SectionKey, string[]>();
  paths.forEach((path) => {
    const section = sectionForPath(path);
    if (section) {
      bySection.set(section, [...(bySection.get(section) ?? []), path]);
    }
  });
  return orderSections(bySection.keys()).map((section) => ({
    section,
    title: sectionTitle(section),
    fields: (bySection.get(section) ?? [])
      .map((path) => ({ path, field: requiredField(path) }))
      .sort((a, b) => a.field.rank - b.field.rank)
      .map(({ path, field }) => ({ path, label: field.label })),
  }));
};

export const sectionForPath = (path: string): SectionKey | null => {
  const scenario = path.match(/^scenarioData\.scenarios\[(\d+)\]/);
  if (scenario) {
    return `scenario:${Number(scenario[1])}`;
  }
  if (path.startsWith('scenarioData.introduction')) {
    return 'introduction';
  }
  if (path.startsWith('scenarioData.outcome')) {
    return 'outcome';
  }
  if (
    path.startsWith('scenarioData.interactionType') ||
    path.startsWith('scenarioData.colorVariant')
  ) {
    return 'setup';
  }
  return null;
};

export const orderSections = (sections: Iterable<SectionKey>): SectionKey[] =>
  [...sections].sort((a, b) => {
    const indexOf = (section: SectionKey) => {
      if (section.startsWith('scenario:')) {
        return 2 + Number(section.slice('scenario:'.length));
      }
      if (section === 'outcome') {
        return Number.MAX_SAFE_INTEGER;
      }
      return SECTION_ORDER.indexOf(section);
    };
    return indexOf(a) - indexOf(b);
  });

/** The section to open after a failed save: the first one with an error. */
export const firstErrorSection = (
  result: Pick<ValidationResult, 'sections'>,
  fallback: SectionKey = 'introduction',
): SectionKey => result.sections[0] ?? fallback;

/**
 * Errors returned by `studio_save` look like
 * `{ "string_too_short": ["scenarioData.introduction.heading"] }`: a Pydantic
 * error type, and the paths that failed it.
 */
export const parseServerErrors = (payload: unknown): ValidationResult => {
  const errors: FieldErrors = {};
  const unmapped: string[] = [];
  const sections = new Set<SectionKey>();
  const missing: string[] = [];

  if (typeof payload === 'string') {
    unmapped.push(payload);
    return { errors, missing: [], unmapped, sections: [] };
  }
  if (Array.isArray(payload) || !payload || typeof payload !== 'object') {
    return { errors, missing: [], unmapped, sections: [] };
  }

  Object.entries(payload as Record<string, unknown>).forEach(
    // `code` stays the raw type, so a failure without copy shows what the
    // server actually reported.
    ([code, locations]) => {
      const paths = Array.isArray(locations)
        ? locations
        : [locations as unknown];
      paths.forEach((path) => {
        if (typeof path !== 'string') {
          unmapped.push(code);
          return;
        }
        const message = messageFor(codeForType(code), path) ?? code;
        const section = sectionForPath(path);
        if (section) {
          errors[path] = message;
          sections.add(section);
          if (codeForType(code) === 'required' && fieldLabel(path)) {
            missing.push(path);
          }
          return;
        }
        unmapped.push(message === code ? `${code} (${path})` : message);
      });
    },
  );

  return {
    errors,
    missing: groupMissing(missing),
    unmapped,
    sections: orderSections(sections),
  };
};

export const classifySaveFailure = (
  payload: unknown,
): { rejection: ValidationResult } | { message: string } => {
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    return { rejection: parseServerErrors(payload) };
  }
  return { message: parseServerErrors(payload).unmapped.join(' ') };
};

export class StudioSaveError extends Error {
  readonly fieldErrors: FieldErrors;

  readonly missing: MissingGroup[];

  readonly unmapped: string[];

  readonly sections: SectionKey[];

  constructor(result: ValidationResult) {
    super('The exercise could not be saved');
    this.name = 'StudioSaveError';
    this.fieldErrors = result.errors;
    this.missing = result.missing;
    this.unmapped = result.unmapped;
    this.sections = result.sections;
  }
}
