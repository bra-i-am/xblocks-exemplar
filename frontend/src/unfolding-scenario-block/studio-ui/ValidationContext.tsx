// The provider and the hooks that read it belong together, and this module
// sits next to the components that consume it. Fast Refresh's component-only
// export advice doesn't apply to a context module, so the rule is off here
// rather than splitting the hooks into their own file.
/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext } from 'react';
import type { FieldErrors } from './validation';

interface ValidationContextValue {
  /**
   * Field path → message, from the server's rejection of the last save. Empty
   * until a save is rejected, and cleared when the next save starts.
   */
  errors: FieldErrors;
}

const ValidationContext = createContext<ValidationContextValue>({
  errors: {},
});

export const ValidationProvider = ValidationContext.Provider;

/** Message for a field, or `undefined` when it has none. */
export const useFieldError = (path: string): string | undefined =>
  useContext(ValidationContext).errors[path];
