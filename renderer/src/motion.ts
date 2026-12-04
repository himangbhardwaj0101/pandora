// One set of timings for the whole app, so every transition feels related.
// quick: hovers and small toggles · base: menus, popovers, fades
// spring: anything that moves or changes size (widget morph, cards, panels)
import type { Transition, Variants } from 'motion/react';

export const ease = [0.22, 1, 0.36, 1] as const; // ease-out-quint
export const quick: Transition = { duration: 0.14, ease };
export const base: Transition = { duration: 0.22, ease };
export const spring: Transition = { type: 'spring', bounce: 0.16, visualDuration: 0.38 };
export const soft: Transition = { type: 'spring', bounce: 0.08, visualDuration: 0.3 };

// content swapping inside a shape that is morphing around it
export const swap: Variants = {
  initial: { opacity: 0, scale: 0.97, filter: 'blur(4px)' },
  animate: { opacity: 1, scale: 1, filter: 'blur(0px)', transition: { ...base, delay: 0.06 } },
  exit: { opacity: 0, scale: 0.98, filter: 'blur(4px)', transition: quick },
};

// popovers and menus grow out of whatever opened them
export const pop: Variants = {
  initial: { opacity: 0, scale: 0.96, y: -4 },
  animate: { opacity: 1, scale: 1, y: 0, transition: soft },
  exit: { opacity: 0, scale: 0.97, y: -2, transition: quick },
};
