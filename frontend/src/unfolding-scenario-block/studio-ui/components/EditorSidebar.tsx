import {
  Add as AddIcon,
  DeleteOutline,
  DragIndicator,
  ErrorOutline,
} from '@openedx/paragon/icons';
import { Icon, IconButton } from '@openedx/paragon';
import { DragDropProvider } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import {
  MAX_SCENARIOS,
  draggedSlotMove,
  newScenario,
  scenarioHeading,
  scenarioLabel,
} from '../utils';
import type { ScenarioSlotsApi } from '../useScenarioSlots';

/** The scenario a section key points at, if it points at one. */
const scenarioIdAt = (ids: string[], section: SectionKey): string | undefined =>
  section.startsWith('scenario:')
    ? ids[Number(section.slice('scenario:'.length))]
    : undefined;

/** Section key for a scenario id, falling back when the id is gone. */
const sectionForId = (
  ids: string[],
  id: string,
  fallback: number,
): SectionKey => {
  const index = ids.indexOf(id);
  return `scenario:${index >= 0 ? index : fallback}`;
};

/** Section keys used across the editor for nav + validation error mapping. */
export type SectionKey =
  | 'setup'
  | 'introduction'
  | 'outcome'
  | `scenario:${number}`;

interface EditorSidebarProps {
  /** Scenario ids and mutators, shared with the panel so both agree on identity. */
  slots: ScenarioSlotsApi;
  activeSection: SectionKey;
  onSelect: (section: SectionKey) => void;
  onScenarioAdded?: (id: string) => void;
  /** Sections to mark with an error badge. */
  errorSections?: readonly SectionKey[];
}

const ErrorBadge = () => (
  <Icon
    className="us-editor-error-badge text-danger"
    src={ErrorOutline}
    aria-hidden="true"
  />
);

interface NavItemProps {
  section: SectionKey;
  label: string;
  active: boolean;
  hasError: boolean;
  onSelect: (section: SectionKey) => void;
}

function NavItem({ section, label, active, hasError, onSelect }: NavItemProps) {
  return (
    <div
      className={`us-editor-nav-item${active ? ' us-editor-nav-item--active' : ''}`}
    >
      <button
        type="button"
        className="us-editor-nav-link"
        aria-current={active ? 'true' : 'false'}
        onClick={() => onSelect(section)}
      >
        {label}
      </button>
      {hasError && <ErrorBadge />}
    </div>
  );
}

interface ScenarioItemProps {
  id: string;
  index: number;
  label: string;
  /** No heading yet: the label is a placeholder, styled as one. */
  untitled: boolean;
  active: boolean;
  hasError: boolean;
  canDelete: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

function ScenarioItem({
  id,
  index,
  label,
  untitled,
  active,
  hasError,
  canDelete,
  onSelect,
  onDelete,
}: ScenarioItemProps) {
  // The row is the draggable element (so the whole row moves and is the drop
  // target), while the handle is the only activation surface. That keeps
  // pointer dragging off the nav/delete buttons and gives the keyboard sensor
  // a focusable handle. `ref` must stay off the handle: dnd-kit transforms
  // whichever element carries it.
  const { ref, handleRef, isDragging } = useSortable({ id, index });

  return (
    <div
      ref={ref}
      className={`us-editor-nav-item${active ? ' us-editor-nav-item--active' : ''}${isDragging ? ' us-editor-nav-item--dragging' : ''}`}
    >
      <button
        type="button"
        ref={handleRef}
        className="us-editor-drag-handle"
        aria-label={`Reorder scenario ${index + 1}`}
      >
        <Icon src={DragIndicator} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={`us-editor-nav-link${untitled ? ' us-editor-nav-link--untitled' : ''}`}
        aria-current={active ? 'true' : 'false'}
        title={label}
        onClick={onSelect}
      >
        {label}
      </button>
      {canDelete && (
        <IconButton
          alt={`Delete scenario ${index + 1}`}
          className="us-editor-nav-delete"
          size="sm"
          src={DeleteOutline}
          onClick={onDelete}
        />
      )}
      {hasError && <ErrorBadge />}
    </div>
  );
}

export default function EditorSidebar({
  slots,
  activeSection,
  onSelect,
  onScenarioAdded,
  errorSections = [],
}: EditorSidebarProps) {
  // Ids are what React keys and dnd-kit sort on, so a row keeps meaning the same
  // scenario after adding, moving or deleting one of its neighbours.
  const { ids, scenarios, add, remove, move } = slots;
  const withErrors = new Set(errorSections);

  const navItem = (section: SectionKey, label: string) => (
    <NavItem
      section={section}
      label={label}
      active={activeSection === section}
      hasError={withErrors.has(section)}
      onSelect={onSelect}
    />
  );

  return (
    <nav className="us-editor-sidebar" aria-label="Editor sections">
      {navItem('setup', 'Setup')}
      {navItem('introduction', 'Introduction')}
      {/* Reorder on drag end rather than on drag over: reordering mid-drag would
          remount the dragged row and cancel the interaction. */}
      <DragDropProvider
        onDragEnd={(event) => {
          const dragged = draggedSlotMove(event);
          if (!dragged) {
            return;
          }
          const activeId = scenarioIdAt(ids, activeSection);
          const next = move(dragged.sourceId, dragged.toIndex);
          if (next.ids === ids) {
            return;
          }
          // Selection follows the scenario, not the row position.
          if (activeId) {
            onSelect(sectionForId(next.ids, activeId, next.ids.length - 1));
          }
        }}
      >
        {scenarios.map((scenario, index) => (
          <ScenarioItem
            key={ids[index]}
            id={ids[index]}
            index={index}
            label={scenarioLabel(scenario)}
            untitled={!scenarioHeading(scenario)}
            active={activeSection === `scenario:${index}`}
            hasError={withErrors.has(`scenario:${index}`)}
            canDelete={scenarios.length > 1}
            onSelect={() => onSelect(`scenario:${index}`)}
            onDelete={() => {
              const activeId = scenarioIdAt(ids, activeSection);
              const next = remove(index);
              if (next.ids === ids) {
                return;
              }
              if (activeId) {
                // The deleted scenario may have been the selected one;
                // `fallback` then lands on its neighbour.
                onSelect(
                  sectionForId(
                    next.ids,
                    activeId,
                    Math.min(index, next.ids.length - 1),
                  ),
                );
              }
            }}
          />
        ))}
        {scenarios.length < MAX_SCENARIOS && (
          <button
            type="button"
            className="us-editor-add-scenario"
            onClick={() => {
              const next = add(newScenario());
              if (next.ids === ids) {
                return;
              }
              // Open the new scenario, so the author can fill it in straight away.
              const index = next.ids.length - 1;
              onSelect(`scenario:${index}`);
              onScenarioAdded?.(next.ids[index]);
            }}
          >
            <Icon src={AddIcon} aria-hidden="true" />
            Add scenario (max {MAX_SCENARIOS})
          </button>
        )}
      </DragDropProvider>
      {navItem('outcome', 'Outcome')}
    </nav>
  );
}
