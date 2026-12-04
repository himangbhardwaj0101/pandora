const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pandora', {
  getLibrary: () => ipcRenderer.invoke('library:get'),
  onLibrary: (fn) => ipcRenderer.on('library:changed', (_e, snap) => fn(snap)),
  onFocusItem: (fn) => ipcRenderer.on('gallery:focus', (_e, id) => fn(id)),
  onTopChanged: (fn) => ipcRenderer.on('widget:ontop', (_e, v) => fn(v)),
  onWidgetOpen: (fn) => ipcRenderer.on('widget:open', () => fn()),
  onWidgetBlur: (fn) => ipcRenderer.on('widget:blur', () => fn()),

  pasteLink: (text) => ipcRenderer.invoke('paste:link', text),
  pasteImage: (bytes, ext, name) => ipcRenderer.invoke('paste:image', bytes, ext, name),
  pasteClipboard: () => ipcRenderer.invoke('paste:clipboard'),
  save: (token, collections, title) => ipcRenderer.invoke('save', token, collections, title),
  discard: (token) => ipcRenderer.invoke('discard', token),
  quickSaveImage: (bytes, ext, collection) => ipcRenderer.invoke('quicksave:image', bytes, ext, collection),
  quickSaveLink: (text, collection) => ipcRenderer.invoke('quicksave:link', text, collection),

  updateItem: (id, patch) => ipcRenderer.invoke('item:update', id, patch),
  setInCollection: (id, name, on) => ipcRenderer.invoke('item:collection', id, name, on),
  addComment: (id, text) => ipcRenderer.invoke('item:comment', id, text),
  deleteItem: (id) => ipcRenderer.invoke('item:delete', id),
  copyItem: (id) => ipcRenderer.invoke('item:copy', id),
  downloadItem: (id) => ipcRenderer.invoke('item:download', id),
  revealItem: (id) => ipcRenderer.invoke('item:reveal', id),
  openExternal: (url) => ipcRenderer.invoke('open:external', url),

  addCollection: (name, inWidget) => ipcRenderer.invoke('collection:add', name, inWidget),
  renameCollection: (from, to) => ipcRenderer.invoke('collection:rename', from, to),
  deleteCollection: (name) => ipcRenderer.invoke('collection:delete', name),
  restoreCollection: (name, ids, index, inWidget) => ipcRenderer.invoke('collection:restore', name, ids, index, inWidget),
  setCollectionInWidget: (name, show) => ipcRenderer.invoke('collection:widget', name, show),

  hideWidget: () => ipcRenderer.send('widget:hide'),
  showWidget: () => ipcRenderer.send('widget:show'),
  sizeWidget: (w, h) => ipcRenderer.send('widget:size', w, h),
  moveStart: () => ipcRenderer.send('widget:moveStart'),
  moveBy: (dx, dy) => ipcRenderer.send('widget:moveBy', dx, dy),
  moveEnd: () => ipcRenderer.send('widget:moveEnd'),
  widgetMenu: () => ipcRenderer.send('widget:menu'),
  quit: () => ipcRenderer.send('app:quit'),
  getOnTop: () => ipcRenderer.invoke('widget:ontop:get'),
  setOnTop: (v) => ipcRenderer.send('widget:ontop:set', v),
  openGallery: (focusId) => ipcRenderer.send('gallery:open', focusId),
  info: () => ipcRenderer.invoke('app:info')
});
