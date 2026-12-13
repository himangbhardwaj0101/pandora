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

// steps that swap inside a shape that stays put (the widget card's drop area)
export const inner: Variants = {
  initial: { opacity: 0, scale: 0.98 },
  animate: { opacity: 1, scale: 1, transition: base },
  exit: { opacity: 0, scale: 1.01, transition: quick },
};

// details stepping: the next save slides in from the side you asked for
export const slide: Variants = {
  initial: (d: number) => ({ opacity: 0, x: d * 48 }),
  animate: { opacity: 1, x: 0, transition: soft },
  exit: (d: number) => ({ opacity: 0, x: d * -48, transition: quick }),
};

// Menus (transitions.dev "Menu with nested items"): open 250 ms from .97,
// close 150 ms to .99, same ease-out-quint. CSS twin: .pd-menu-pop.
export const menu: Variants = {
  initial: { opacity: 0, scale: 0.97 },
  animate: { opacity: 1, scale: 1, transition: { duration: 0.25, ease } },
  exit: { opacity: 0, scale: 0.99, transition: { duration: 0.15, ease } },
};
// Pointer can leave the "Move to" row for this long on its way into the submenu.
export const SUBMENU_GRACE = 300;

// Pyxis P → quick-save card (transitions.dev plus-to-menu morph timings):
// open 350 ms with a little overshoot, close 250 ms ease-out-quint.
export const morphOpen: Transition = { duration: 0.35, ease: [0.34, 1.25, 0.64, 1] };
export const morphClose: Transition = { duration: 0.25, ease };
// What's inside the morphing Pyxis shape: fade 200 ms with a 2 px blur from .97.
export const morphSwap: Variants = {
  initial: { opacity: 0, scale: 0.97, filter: 'blur(2px)' },
  animate: { opacity: 1, scale: 1, filter: 'blur(0px)', transition: { duration: 0.2, ease, delay: 0.06 } },
  exit: { opacity: 0, scale: 0.97, filter: 'blur(2px)', transition: { duration: 0.15, ease } },
};
