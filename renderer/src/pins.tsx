// Pinned saves, notes and collections stay at the top of their list, the newest pin first,
// whatever the list is sorted by. A pin is the moment it was made, kept with the save or collection.
import { api, infoOf, labelOf, type Item } from './api';
import { PinIcon } from './icons';

type Toast = (t: { kind: 'ok'; icon: 'pin'; text: string; sub?: string; action?: string; act?: () => void; ms?: number }) => void;

/** Pinned ones first; the rest keep the order they came in. */
export const pinnedFirst = (list: Item[]) => {
  const top = list.filter((i) => i.pinned);
  return top.length ? [...top.sort((a, b) => (a.pinned! < b.pinned! ? 1 : -1)), ...list.filter((i) => !i.pinned)] : list;
};

export async function pinSaves(its: Item[], on: boolean, toast: Toast) {
  const was = its.map((i) => [i.id, i.pinned || false] as const);
  for (const i of its) await api.updateItem(i.id, { pinned: on });
  const what = its.length > 1 ? `${its.length} ${its.every((i) => i.kind === 'note') ? 'notes' : 'saves'}` : its[0].kind === 'note' ? 'Note' : 'Save';
  toast({ kind: 'ok', icon: 'pin', text: `${what} ${on ? 'pinned' : 'unpinned'}`, sub: on ? 'Stays at the top of its list' : undefined, action: 'Undo', act: () => { was.forEach(([id, p]) => api.updateItem(id, { pinned: p })); }, ms: 4000 });
}

export async function pinCollection(name: string, on: boolean, toast: Toast) {
  const was = infoOf(name).pinned || false;
  await api.setCollectionInfo(name, { pinned: on });
  toast({ kind: 'ok', icon: 'pin', text: `“${labelOf(name)}” ${on ? 'pinned' : 'unpinned'}`, sub: on ? 'First in the sidebar and wherever you pick a collection' : undefined, action: 'Undo', act: () => { api.setCollectionInfo(name, { pinned: was }); }, ms: 4000 });
}

/** The small mark that says why this one is first. */
export const PinMark = ({ className = '' }: { className?: string }) => <><PinIcon className={`size-3.5 flex-none text-highlight ${className}`} /><span className='sr-only'>Pinned</span></>;
