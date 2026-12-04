const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pandora', {
  getLibrary: () => ipcRenderer.invoke('library:get'),
  onLibrary: (fn) => ipcRenderer.on('library:changed', (_e, snap) => fn(snap)),
  onFocusItem: (fn) => ipcRenderer.on('gallery:focus', (_e, id) => fn(id)),
  onTopChanged: (fn) => ipcRenderer.on('widget:ontop', (_e, v) => fn(v)),

  pasteLink: (text) => ipcRenderer.invoke('paste:link', text),
  pasteImage: (bytes, ext, name) => ipcRenderer.invoke('paste:image', bytes, ext, name),
  pasteClipboard: () => ipcRenderer.invoke('paste:clipboard'),
  save: (token, collection, title) => ipcRenderer.invoke('save', token, collection, title),
  discard: (token) => ipcRenderer.invoke('discard', token),
  quickSaveImage: (bytes, ext, collection) => ipcRenderer.invoke('quicksave:image', bytes, ext, collection),
  quickSaveLink: (text, collection) => ipcRenderer.invoke('quicksave:link', text, collection),

  updateItem: (id, patch) => ipcRenderer.invoke('item:update', id, patch),
  deleteItem: (id) => ipcRenderer.invoke('item:delete', id),
  copyItem: (id) => ipcRenderer.invoke('item:copy', id),
  revealItem: (id) => ipcRenderer.invoke('item:reveal', id),
  openExternal: (url) => ipcRenderer.invoke('open:external', url),

  addCollection: (name) => ipcRenderer.invoke('collection:add', name),
  renameCollection: (from, to) => ipcRenderer.invoke('collection:rename', from, to),
  deleteCollection: (name) => ipcRenderer.invoke('collection:delete', name),

  hideWidget: () => ipcRenderer.send('widget:hide'),
  resizeWidget: (h) => ipcRenderer.send('widget:resize', h),
  getOnTop: () => ipcRenderer.invoke('widget:ontop:get'),
  setOnTop: (v) => ipcRenderer.send('widget:ontop:set', v),
  openGallery: (focusId) => ipcRenderer.send('gallery:open', focusId),
  info: () => ipcRenderer.invoke('app:info')
});
