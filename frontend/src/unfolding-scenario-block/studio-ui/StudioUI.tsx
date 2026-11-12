import { useMemo, useState } from 'react';
import { Form, Formik, useFormikContext } from 'formik';
import { Alert, ModalDialog } from '@openedx/paragon';
import StudioHeader from '@/shared/components/StudioHeader';
import EditorSidebar from './components/EditorSidebar';
import type { SectionKey } from './components/EditorSidebar';
import StudioFooter from './components/StudioFooter';
import SetupSection from './sections/SetupSection';
import IntroductionSection from './sections/IntroductionSection';
import OutcomeSection from './sections/OutcomeSection';
import ScenarioSection from './sections/ScenarioSection';
import { ValidationProvider } from './ValidationContext';
import { useScenarioSlots } from './useScenarioSlots';
import {
  StudioSaveError,
  firstErrorSection,
  orderSections,
  type FieldErrors,
  type MissingGroup,
} from './validation';
import type { Data, ScenarioData } from '../apiTypes';
import { resolveColourPalette } from '../palettes';

interface StudioUIProps {
  initialData: Data;
  onSave: (data: Data) => void | Promise<void>;
  onCancel: () => void;
}

interface ServerErrors {
  errors: FieldErrors;
  missing: MissingGroup[];
  unmapped: string[];
  sections: SectionKey[];
  valuesJson: string;
}

interface EditorBodyProps {
  activeSection: SectionKey;
  onSelectSection: (section: SectionKey) => void;
  serverErrors: ServerErrors | null;
  saving: boolean;
  onCancel: () => void;
}

function EditorBody({
  activeSection,
  onSelectSection,
  serverErrors,
  saving,
  onCancel,
}: EditorBodyProps) {
  const { values, setFieldValue } = useFormikContext<Data>();
  const scenarios = values.scenarioData.scenarios;
  const slots = useScenarioSlots();

  const displayedSection: SectionKey =
    activeSection.startsWith('scenario:') &&
    Number(activeSection.slice('scenario:'.length)) >= scenarios.length
      ? scenarios.length > 0
        ? `scenario:${scenarios.length - 1}`
        : 'introduction'
      : activeSection;

  // The backend owns the validity rules; the editor only renders what it
  // reports. Server errors are dropped once the author edits, so stale
  // messages never outlive the value they described.
  const validation = useMemo(() => {
    const stale =
      serverErrors && serverErrors.valuesJson !== JSON.stringify(values)
        ? null
        : serverErrors;
    return {
      errors: stale?.errors ?? {},
      missing: stale?.missing ?? [],
      unmapped: stale?.unmapped ?? [],
      sections: orderSections(stale?.sections ?? []),
    };
  }, [values, serverErrors]);

  // Missing fields are listed by section; every other error is listed by its
  // message, since only it says what is wrong.
  const missingPaths = new Set(
    validation.missing.flatMap((group) => group.fields.map(({ path }) => path)),
  );
  const otherMessages = [
    ...new Set([
      ...Object.entries(validation.errors)
        .filter(([path]) => !missingPaths.has(path))
        .map(([, message]) => message),
      ...validation.unmapped,
    ]),
  ];
  // Errors exist only after a rejected save, and are cleared when the next save
  // starts, so having any is the signal to show them.
  const hasErrors = missingPaths.size > 0 || otherMessages.length > 0;

  // The scenario "Add scenario" just created, so its editor focuses its heading
  // on mount. Any later selection clears it, so reopening the scenario leaves
  // focus alone.
  const [addedScenarioId, setAddedScenarioId] = useState<string | null>(null);
  const selectSection = (section: SectionKey) => {
    setAddedScenarioId(null);
    onSelectSection(section);
  };

  const renderSection = (section: SectionKey) => {
    switch (section) {
      case 'setup':
        return <SetupSection />;
      case 'introduction':
        return <IntroductionSection />;
      case 'outcome':
        return <OutcomeSection />;
      default: {
        const index = Number(section.slice('scenario:'.length));
        return (
          // Keyed by scenario id, not position: moving or deleting a
          // neighbour changes the index but not the identity.
          <ScenarioSection
            key={slots.ids[index] ?? section}
            index={index}
            autoFocus={
              addedScenarioId !== null && slots.ids[index] === addedScenarioId
            }
          />
        );
      }
    }
  };

  return (
    <ValidationProvider value={{ errors: validation.errors }}>
      <Form className="us-editor">
        <StudioHeader
          title={values.displayName}
          onTitleChange={(title) => setFieldValue('displayName', title)}
        />
        <ModalDialog.Body className="us-editor-body">
          <EditorSidebar
            slots={slots}
            activeSection={displayedSection}
            onSelect={selectSection}
            onScenarioAdded={setAddedScenarioId}
            errorSections={validation.sections}
          />
          <div className="us-editor-panel">
            {hasErrors && (
              <Alert variant="danger" className="us-editor-alert">
                <Alert.Heading>We couldn't save your exercise</Alert.Heading>
                {validation.missing.length > 0 && (
                  <>
                    <p className="mb-1">The following items are required:</p>
                    <ul>
                      {validation.missing.map(({ section, title, fields }) => (
                        <li key={section}>
                          {title}:
                          <ul>
                            {fields.map(({ path, label }) => (
                              <li key={path}>{label}</li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {otherMessages.length > 0 && (
                  <ul>
                    {otherMessages.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                )}
              </Alert>
            )}
            {renderSection(displayedSection)}
          </div>
        </ModalDialog.Body>
        <StudioFooter onCancel={onCancel} saving={saving} />
      </Form>
    </ValidationProvider>
  );
}

/**
 * The values to save, with the palette the editor shows as selected: a missing
 * or dropped stored palette is saved as the default.
 */
const withResolvedPalette = (values: Data): Data => ({
  ...values,
  scenarioData: {
    ...values.scenarioData,
    colorVariant: resolveColourPalette(values.scenarioData.colorVariant)
      .id as ScenarioData['colorVariant'],
  },
});

function EditorForm({ initialData, onSave, onCancel }: StudioUIProps) {
  const [activeSection, setActiveSection] = useState<SectionKey>('setup');
  const [serverErrors, setServerErrors] = useState<ServerErrors | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (values: Data) => {
    // No client-side gate: the backend validates and reports field paths, so
    // the editor cannot disagree with what is actually accepted.
    setServerErrors(null);
    setSaving(true);
    try {
      await onSave(withResolvedPalette(values));
    } catch (error) {
      if (!(error instanceof StudioSaveError)) {
        throw error;
      }
      setServerErrors({
        errors: error.fieldErrors,
        missing: error.missing,
        unmapped: error.unmapped,
        sections: error.sections,
        valuesJson: JSON.stringify(values),
      });
      if (error.sections.length > 0) {
        setActiveSection(firstErrorSection(error));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Formik initialValues={initialData} onSubmit={handleSubmit}>
      <EditorBody
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        serverErrors={serverErrors}
        saving={saving}
        onCancel={onCancel}
      />
    </Formik>
  );
}

export default function StudioUI({
  initialData,
  onSave,
  onCancel,
}: StudioUIProps) {
  return (
    <EditorForm initialData={initialData} onSave={onSave} onCancel={onCancel} />
  );
}
