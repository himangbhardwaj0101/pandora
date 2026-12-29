// Every screen at the window sizes between the photographed ones, checked by
// the layout detector (detect.js) for text or boxes that spill, clip, overlap
// or run off screen. No pictures are compared, so it is quick.
//
//   npm run test:layout
//   SIZES=760x540 PD_ONLY="^settings" npm run test:layout     only some sizes or screens
//
// Sizes are Windows "logical" pixels. A 1920x1080 screen at 125% scaling is
// 1536x864, at 150% it is 1280x720.
const { GROUPS, eachState, checkLayout, want } = require('../visual/groups');

const SIZES = (process.env.SIZES || '760x540,1280x720,1536x824').split(',').map((s) => s.split('x').map(Number));

for (const [width, height] of SIZES) for (const group of GROUPS) {
  if (!group.resize) continue; // Bubble and the Shelf size their own windows
  const shots = group.states.map((st) => ({ st, size: { width, height }, name: `${st.name}-${width}x${height}` })).filter((x) => want(x.name));
  eachState(`${group.name} ${width}x${height}`, group, { shots }, (page, name, testInfo) => checkLayout(page, testInfo, name));
}
