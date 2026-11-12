// Registered here (the bundle entry) rather than in the shared editor, so the
// lists plugin is only pulled into this block's bundle and never loaded in
// unit tests. TinyMCE core must be imported first: plugins reference the
// global `tinymce`, and side-effect imports evaluate in source order.
import 'tinymce/tinymce';
import 'tinymce/plugins/lists';
import type { XBlockConfig } from '../../types.ts';
import StudioUI from './StudioUI';
import {
  createXBlockRoot,
  getRoot,
  type XBlockRuntime,
} from '@opencraft/xblock-react-utils';

import type { Data } from '../apiTypes.ts';
import styles from './main.scss?inline';
import { XBlockConfigContext } from '../../lib/context.ts';
import { StudioSaveError, classifySaveFailure } from './validation.ts';

interface ServerErrorResponse {
  responseJSON?: { error?: unknown };
  statusText?: string;
}

export const renderBlock = (
  runtime: XBlockRuntime,
  element: Element,
  context: { data: Data; config: XBlockConfig },
) => {
  const container = getRoot(element);

  const studioSaveUrl = runtime.handlerUrl(container, 'studio_save');

  // notifyOnError: false opts out of Studio's global ajaxError toast
  const save = (data: Data) =>
    new Promise<void>((resolve, reject) => {
      const settings = {
        type: 'POST',
        url: studioSaveUrl,
        data: JSON.stringify(data),
        notifyOnError: false,
      };
      $.ajax(settings)
        .done(() => {
          runtime.notify('save', { state: 'start' });
          runtime.notify('save', { state: 'end' });
          resolve();
        })
        .fail((response: ServerErrorResponse) => {
          const failure = classifySaveFailure(response.responseJSON?.error);
          if ('rejection' in failure) {
            reject(new StudioSaveError(failure.rejection));
            return;
          }
          runtime.notify('error', {
            title: 'Save Error',
            message: `Failed to save unfolding scenario block: ${
              failure.message || response.statusText || 'unknown error'
            }`,
          });
          resolve();
        });
    });

  const cancel = () => runtime.notify('cancel', {});

  createXBlockRoot({ runtime, element, config: context.config, styles })(
    <XBlockConfigContext.Provider value={context.config}>
      <StudioUI initialData={context.data} onSave={save} onCancel={cancel} />
    </XBlockConfigContext.Provider>,
  );
};
