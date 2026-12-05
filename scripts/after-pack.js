// electron-builder afterPack hook: puts Pandora's icon and version details on
// Pandora.exe with a pure-JavaScript resource editor, so the build works the
// same on Windows, macOS and Linux (no rcedit / Wine needed).
const fs = require('fs');
const path = require('path');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const { NtExecutable, NtExecutableResource, Data, Resource } = await import('resedit');
  const info = context.packager.appInfo;
  const exe = path.join(context.appOutDir, `${info.productFilename}.exe`);
  const icoPath = path.join(context.packager.projectDir, 'assets', 'icon.ico');

  const pe = NtExecutable.from(fs.readFileSync(exe), { ignoreCert: true });
  const res = NtExecutableResource.from(pe);
  const ico = Data.IconFile.from(fs.readFileSync(icoPath));
  // Electron's own icon group is ID 1; replace it so Explorer, the taskbar and shortcuts show the P logo.
  const groups = Resource.IconGroupEntry.fromEntries(res.entries);
  const groupId = groups.length ? groups[0].id : 1;
  const lang = groups.length ? groups[0].lang : 1033;
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, ico.icons.map((i) => i.data));

  const [vi] = Resource.VersionInfo.fromEntries(res.entries);
  if (vi) {
    const v = String(info.version).split('.').map((n) => parseInt(n, 10) || 0);
    while (v.length < 4) v.push(0);
    vi.setFileVersion(...v);
    vi.setProductVersion(...v);
    vi.setStringValues({ lang: 1033, codepage: 1200 }, {
      FileDescription: 'Pandora',
      ProductName: info.productName,
      CompanyName: 'Himang',
      LegalCopyright: `Copyright © ${new Date().getFullYear()} Himang`,
      InternalName: 'Pandora',
      OriginalFilename: `${info.productFilename}.exe`,
      FileVersion: info.version,
      ProductVersion: info.version,
    });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
  console.log('  • afterPack: set Pandora icon and version on', path.basename(exe));
};
