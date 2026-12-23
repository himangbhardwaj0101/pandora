// electron-builder afterAllArtifactBuild hook, on a Mac: packs the disk image again, as tightly as macOS can (lzma, read by
// macOS 10.15 and newer; Pandora needs 13). electron-builder has no name for that kind.
const { execFileSync } = require('child_process');
const fs = require('fs');

exports.default = async function macDmg({ artifactPaths }) {
  for (const file of artifactPaths.filter((f) => f.endsWith('.dmg'))) {
    const tight = file.replace(/\.dmg$/, '.tight.dmg'), was = fs.statSync(file).size;
    execFileSync('hdiutil', ['convert', file, '-format', 'ULMO', '-o', tight, '-quiet']);
    fs.renameSync(tight, file); fs.rmSync(`${file}.blockmap`, { force: true }); // the map was of the old one, and only signed apps update by it
    console.log(`  \u2022 disk image packed tighter  ${Math.round(was / 1e6)} -> ${Math.round(fs.statSync(file).size / 1e6)} MB`);
  }
  return [];
};
