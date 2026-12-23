// Visual regression + layout check for every Pandora screen.
//
//   npm run test:visual            compare against the approved pictures
//   npm run test:visual:approve    accept what's on screen now as the new approved pictures
//   PD_SCALES=1.25 npm run test:visual   one display scale only
//   PD_ONLY="^shelf-.*@1x$"        only the pictures whose name matches
//   PD_LOOKS=all                   every state in all 8 looks (4 themes, dark and light), not only the ones in THEMED
//   PD_LOOKS=none                  no looks at all, only dark Pithos
//   PD_PART=2/4                    every fourth picture, so four can run side by side (give each its own display and TMPDIR)
//
// Each state is photographed at 3 window sizes (minimum, snapped to half a
// 1920×1080 screen, full screen) × 3 display scales (100%, 125%, 150%), and
// the layout detector (test/layout/detect.js) checks the same screen for text
// or boxes that spill, clip, overlap or run off screen. The looks are
// photographed once each, at the middle size and 100%.
//
// The states themselves are in states.js, the windows they start from in groups.js. Every one starts from the same
// library: after a state that changes it (`dirty`), Pandora is started afresh.
const { expect } = require('@playwright/test');
const { SCALES, SIZE_NAMES } = require('./app');
const S = require('./states');
const { GROUPS, eachState, checkLayout, want } = require('./groups');

const scales = (process.env.PD_SCALES ? process.env.PD_SCALES.split(',').map(Number) : SCALES);

// Device pixels, so 125%/150% rendering (half-pixel borders, blurry text) is what gets compared.
// The P logo and the Metal button honour reduced motion (one still frame), so nothing needs masking.
const shotOpts = { animations: 'disabled', caret: 'hide', scale: 'device', timeout: 15000 };
const photograph = (title, group, opts) => eachState(title, group, opts, async (page, name, testInfo) => {
  await checkLayout(page, testInfo, name);
  await expect(page).toHaveScreenshot(`${name}.png`, shotOpts);
});

for (const scale of scales) {
  const tag = `@${scale}x`;
  for (const group of GROUPS) {
    const shots = group.states.flatMap((st) => (!group.resize ? [null] : st.sizes === 'all' ? SIZE_NAMES : [st.sizes || 'half'])
      .map((size) => ({ st, size, name: `${st.name}${size ? `-${size}` : ''}${tag}` }))).filter((x) => want(x.name));
    photograph(`${group.name} ${tag}`, group, { scale, shots });
  }
}

// ---- every look: the four themes, dark and light ----
const every = process.env.PD_LOOKS === 'all';
if (scales.includes(1) && process.env.PD_LOOKS !== 'none') for (const look of S.LOOKS) {
  if (look.name === 'default-dark') continue; // everything above
  for (const group of GROUPS) {
    const shots = group.states.filter((st) => every || S.THEMED.includes(st.name)).map((st) => ({ st, size: 'half', name: `look-${look.name}-${st.name}@1x` })).filter((x) => want(x.name));
    photograph(`look ${look.name}, ${group.name}`, group, { fixture: { theme: look.theme, mode: look.mode }, shots });
  }
}

// ---- More contrast (the themes' third input), every look ----
if (scales.includes(1) && process.env.PD_LOOKS !== 'none') for (const look of S.LOOKS) {
  const shots = S.GALLERY.filter((st) => ['gallery', 'details'].includes(st.name)).map((st) => ({ st, size: 'half', name: `contrast-${look.name}-${st.name}@1x` })).filter((x) => want(x.name));
  photograph(`contrast ${look.name}`, GROUPS[0], { fixture: { theme: look.theme, mode: look.mode, settings: { highContrast: true } }, shots });
}
