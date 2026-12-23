// The taskbar button (pinned or not) and the shortcuts follow the theme, in the installed app: node test/taskbar.js <Pandora.exe> <Setup.exe>   (a throwaway Windows only)
const path = require('path'), fs = require('fs'), os = require('os'), assert = require('assert');
const { execFileSync, spawnSync } = require('child_process');
const { _electron: electron } = require('@playwright/test');
const [exe, setup] = process.argv.slice(2), dir = path.dirname(exe);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (s) => execFileSync('powershell', ['-NoProfile', '-STA', '-Command', s], { encoding: 'utf8' }).trim();
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-bar-'));
fs.mkdirSync(path.join(home, 'userData'), { recursive: true }); fs.mkdirSync(path.join(home, 'Documents'));
fs.writeFileSync(path.join(home, 'userData', 'settings.json'), JSON.stringify({ welcomed: true, setupDone: true, tourDone: true, helper: 'none', theme: 'default' }));
const APPDATA = process.env.APPDATA, pinned = path.join(APPDATA, 'Microsoft', 'Internet Explorer', 'Quick Launch', 'User Pinned', 'TaskBar');
const folders = [path.join(APPDATA, 'Microsoft/Windows/Start Menu/Programs'), path.join(process.env.ProgramData, 'Microsoft/Windows/Start Menu/Programs'), path.join(os.homedir(), 'Desktop'), path.join(process.env.PUBLIC, 'Desktop'), pinned];
const links = () => folders.map((d) => path.join(d, 'Pandora.lnk')).filter((f) => fs.existsSync(f));
const read = (f) => JSON.parse(ps(`$l=(New-Object -ComObject WScript.Shell).CreateShortcut('${f}'); @{icon=$l.IconLocation;target=$l.TargetPath}|ConvertTo-Json -Compress`));
const show = () => links().map((f) => [f, read(f).icon]);
let failed = 0;
const t = async (name, f) => { try { await f(); console.log('  ✓', name); } catch (e) { failed++; console.log('  ✗', name, '\n     ', e.message); } };

(async () => {
  let app;
  const start = async () => {
    app = await electron.launch({ executablePath: exe, env: { ...process.env, PANDORA_TEST_HOME: home } });
    app.on('window', (p) => p.on('pageerror', () => {})); await wait(7000);
  };
  // The bottom strip of the screen, and how much of it is the pink logo's colour (the default one is too pale to count, jade too).
  const bar = async (name) => {
    await wait(2500); const f = path.join(home, `${name}.png`);
    ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object Drawing.Bitmap $s.Width,60; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,$s.Height-60,0,0,$b.Size); $b.Save('${f}')`);
    const n = await app.evaluate(({ nativeImage }, at) => { const b = nativeImage.createFromPath(at).toBitmap(); let purple = 0; for (let i = 0; i < b.length; i += 4) { const [B, G, R] = [b[i], b[i + 1], b[i + 2]]; if (B > G + 60 && R > G + 25) purple++; } return { purple }; }, f);
    console.log(`     ${name}`, JSON.stringify(n)); if (process.env.PD_FRAMES) console.log(`FRAME ${name} ${fs.readFileSync(f, 'base64')}`);
    return n;
  };
  const theme = (v) => app.evaluate(async ({ BrowserWindow }, x) => { const w = BrowserWindow.getAllWindows().find((k) => k.isVisible()) || BrowserWindow.getAllWindows()[0]; await w.webContents.executeJavaScript(`window.pandora.setSetting('theme', '${x}')`); }, v);
  const open = () => app.evaluate(({ app: a }) => { a.emit('second-instance', {}, [], ''); });

  console.log('     to begin with', JSON.stringify(show()));
  await start(); await open(); await wait(3000);
  const u = await bar('open');
  await t('a new theme reaches every shortcut', async () => { await theme('jade'); await wait(1500); console.log('     ', JSON.stringify(show())); assert.ok(links().length >= 2); for (const [f, i] of show()) assert.match(i, /icon-jade\.ico,0$/i, f); });
  await bar('open-jade'); await theme('pink'); const v = await bar('open-pink'); await t('the button turns pink while Pandora is not pinned', () => assert.ok(v.purple > u.purple + 60, JSON.stringify([u, v])));
  await t('and back to purple', async () => { await theme('default'); await wait(1500); for (const [f, i] of show()) assert.match(i, /Pandora\.exe,0$/i, f); });

  // Pin it, the way a company's setup does (nothing else may pin), and let the taskbar start again.
  const xml = path.join(home, 'pins.xml'), menu = links().find((f) => /Start Menu/.test(f));
  fs.writeFileSync(xml, `<?xml version="1.0" encoding="utf-8"?><LayoutModificationTemplate xmlns="http://schemas.microsoft.com/Start/2014/LayoutModification" xmlns:defaultlayout="http://schemas.microsoft.com/Start/2014/FullDefaultLayout" xmlns:start="http://schemas.microsoft.com/Start/2014/StartLayout" xmlns:taskbar="http://schemas.microsoft.com/Start/2014/TaskbarLayout" Version="1"><CustomTaskbarLayoutCollection PinListPlacement="Replace"><defaultlayout:TaskbarLayout><taskbar:TaskbarPinList><taskbar:DesktopApp DesktopApplicationLinkPath="${menu}"/></taskbar:TaskbarPinList></defaultlayout:TaskbarLayout></CustomTaskbarLayoutCollection></LayoutModificationTemplate>`);
  ps(`$k='HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer'; New-Item $k -Force | Out-Null; Set-ItemProperty $k StartLayoutFile '${xml}' -Type ExpandString; Set-ItemProperty $k LockedStartLayout 1 -Type DWord; Stop-Process -Name explorer -Force; Start-Sleep 3; if (-not (Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer }; Start-Sleep 8`);
  console.log('     pinned?', fs.existsSync(pinned) ? fs.readdirSync(pinned) : 'no folder');
  // As on a computer where it's installed for everyone: only the pin may be written.
  const others = links().filter((f) => !f.startsWith(pinned)); for (const f of others) fs.chmodSync(f, 0o444);
  await open(); const a = await bar('pinned'); await theme('jade'); await bar('pinned-jade'); console.log('     ', JSON.stringify(show())); await theme('pink'); const c = await bar('pinned-pink'); await theme('jade'); await wait(1500);
  for (const f of others) fs.chmodSync(f, 0o666);
  await t('the pinned button turns pink, still one button', () => assert.ok(c.purple > a.purple + 60 && c.purple < 220, JSON.stringify([a, c])));
  await app.close(); await wait(1500);

  // Setup over it, as an update does, then taken off the computer.
  await t('an update keeps the shortcuts and they turn jade again', async () => {
    spawnSync(setup, ['/S', '--updated', `/D=${dir}`]); await wait(1500); console.log('     ', JSON.stringify(show())); const n = links().length; assert.ok(n >= 2);
    for (const f of links()) assert.strictEqual(read(f).target.toLowerCase(), exe.toLowerCase());
    await start(); await open(); await bar('updated'); for (const [f, i] of show()) assert.match(i, /icon-jade\.ico,0$/i, f); await app.close(); await wait(1500);
  });
  await t('an uninstall takes them away', async () => { spawnSync(path.join(dir, 'Uninstall Pandora.exe'), ['/S', `_?=${dir}`]); await wait(4000); assert.deepStrictEqual(links().filter((f) => !f.startsWith(pinned)), []); console.log('      pins left', links()); });
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.log(e); process.exit(1); });
