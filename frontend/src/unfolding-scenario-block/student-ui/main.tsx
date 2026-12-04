import {
  createXBlockRoot,
  getRoot,
  type XBlockConfig,
  type XBlockRuntime,
} from '@opencraft/xblock-react-utils';
import type { Data } from '../apiTypes.ts';
import { App } from './App.tsx';
import styles from './main.scss?inline';

export const renderBlock = (
  runtime: XBlockRuntime,
  element: Element | JQuery<Element>,
  context: { data: Data; config: XBlockConfig },
) => {
  const root = getRoot(element);
  const usageId = root.getAttribute('data-usage-id') ?? '';

  createXBlockRoot({ runtime, element: root, config: context.config, styles })(
    <App usageId={usageId} data={context.data} />,
  );
};
