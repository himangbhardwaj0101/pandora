// The Boards tab of a collection. The board part of the app fills this in; while it is null the tab isn't there.
import type * as React from 'react';
import type { BoardItem, Library } from './api';
import type { Toast } from './pieces';

export const BoardsTab: null | React.ComponentType<{ collection: string; boards: BoardItem[]; lib: Library; showToast: (t: Toast) => void }> = null;
