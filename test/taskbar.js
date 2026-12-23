// The taskbar button and the shortcuts follow the theme, in the installed app: node test/taskbar.js <Pandora.exe> <Setup.exe>   (a throwaway Windows only)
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
  // The bottom strip of the screen, and how much of it is the jade logo or the purple one.
  const bar = async (name) => {
    await wait(2500); const f = path.join(home, `${name}.png`);
    ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $s=[Windows.Forms.Screen]::PrimaryScreen.Bounds; $b=New-Object Drawing.Bitmap $s.Width,60; [Drawing.Graphics]::FromImage($b).CopyFromScreen(0,$s.Height-60,0,0,$b.Size); $b.Save('${f}')`);
    const n = await app.evaluate(({ nativeImage }, at) => { const b = nativeImage.createFromPath(at).toBitmap(); let jade = 0, purple = 0; for (let i = 0; i < b.length; i += 4) { const [B, G, R] = [b[i], b[i + 1], b[i + 2]]; if (G > R + 50 && G > B + 15) jade++; if (B > G + 60 && R > G + 25) purple++; } return { jade, purple }; }, f);
    console.log(`     ${name}`, JSON.stringify(n)); if (process.env.PD_FRAMES) console.log(`FRAME ${name} ${fs.readFileSync(f, 'base64')}`);
    return n;
  };
  const theme = (v) => app.evaluate(async ({ BrowserWindow }, x) => { const w = BrowserWindow.getAllWindows().find((k) => k.isVisible()) || BrowserWindow.getAllWindows()[0]; await w.webContents.executeJavaScript(`window.pandora.setSetting('theme', '${x}')`); }, v);
  // What it did before: only the window's own icon.
  const windowOnly = (v) => app.evaluate(({ BrowserWindow }, [r, x]) => { for (const w of BrowserWindow.getAllWindows()) w.setIcon(`${r}/app.asar.unpacked/assets/icon-${x}.ico`); }, [path.join(dir, 'resources'), v]);
  const open = () => app.evaluate(({ app: a }) => { a.emit('second-instance', {}, [], ''); });

  console.log('     to begin with', JSON.stringify(show()));
  await start(); await open(); await wait(3000);

  const koffi = require('koffi'), sh = koffi.load('shell32.dll'), chg = sh.func('void __stdcall SHChangeNotify(int32_t what, uint32_t how, str16 a, void *b)');
  const res = path.join(dir, 'resources', 'app.asar.unpacked', 'assets'), ico = (x) => path.join(res, x ? `icon-${x}.ico` : 'icon.ico');
  const lnk = (x, id) => app.evaluate(({ shell }, [fs_, icon, aumid]) => fs_.map((f) => shell.writeShortcutLink(f, 'update', { icon, iconIndex: 0, ...(aumid ? { appUserModelId: aumid } : {}) })), [links(), ico(x), id]);
  const win = (x, id) => app.evaluate(({ BrowserWindow }, [icon, aumid]) => { for (const w of BrowserWindow.getAllWindows()) { if (aumid) w.setAppDetails({ appId: aumid }); w.setIcon(icon); } }, [ico(x), id]);
  const toggle = () => app.evaluate(async ({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows().find((k) => k.isVisible()); w.setSkipTaskbar(true); await new Promise((r) => setTimeout(r, 400)); w.setSkipTaskbar(false); });
  const assoc = () => chg(0x08000000, 0x1000, null, null), upd = () => { for (const f of links()) chg(0x2000, 0x1005, f, null); };
  const run = async (n, f) => { try { console.log('   ', n, JSON.stringify(await f()) || ''); } catch (e) { console.log('   ', n, 'ERR', e.message); } await bar(n); };
  const ID = 'com.himang.pandora';
  await bar('u0');
  await run('u1-jade-assoc', async () => { await lnk('jade'); await win('jade'); upd(); assoc(); });
  await run('u2-magma-toggle', async () => { await lnk('magma'); await win('magma'); upd(); await toggle(); });
  await run('u3-pink-own-id', async () => { await win('pink', ID + '.pink'); });
  await run('u4-jade-same-own-id', async () => { await win('jade'); });
  await run('u5-magma-next-id', async () => { await win('magma', ID + '.magma'); });
  await run('u6-back', async () => { await lnk(''); await win('', ID); upd(); });
  await app.close();
  // Pin it, the way a company's setup does (nothing else may pin), and let the taskbar start again.
  const xml = path.join(home, 'pins.xml'), menu = links().find((f) => /Start Menu/.test(f));
  fs.writeFileSync(xml, `<?xml version="1.0" encoding="utf-8"?><LayoutModificationTemplate xmlns="http://schemas.microsoft.com/Start/2014/LayoutModification" xmlns:defaultlayout="http://schemas.microsoft.com/Start/2014/FullDefaultLayout" xmlns:start="http://schemas.microsoft.com/Start/2014/StartLayout" xmlns:taskbar="http://schemas.microsoft.com/Start/2014/TaskbarLayout" Version="1"><CustomTaskbarLayoutCollection PinListPlacement="Replace"><defaultlayout:TaskbarLayout><taskbar:TaskbarPinList><taskbar:DesktopApp DesktopApplicationLinkPath="${menu}"/></taskbar:TaskbarPinList></defaultlayout:TaskbarLayout></CustomTaskbarLayoutCollection></LayoutModificationTemplate>`);
  ps(`$k='HKCU:\\Software\\Policies\\Microsoft\\Windows\\Explorer'; New-Item $k -Force | Out-Null; Set-ItemProperty $k StartLayoutFile '${xml}' -Type ExpandString; Set-ItemProperty $k LockedStartLayout 1 -Type DWord; Stop-Process -Name explorer -Force; Start-Sleep 3; if (-not (Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer }; Start-Sleep 8`);
  console.log('     pinned?', fs.existsSync(pinned) ? fs.readdirSync(pinned) : 'no folder');

  await start(); await open(); await wait(3000);
  await bar('p0');
  await run('p1-jade-assoc', async () => { await lnk('jade'); await win('jade'); upd(); assoc(); });
  await run('p2-magma-toggle', async () => { await lnk('magma'); await win('magma'); upd(); await toggle(); });
  await run('p3-pink-id-both', async () => { const r = await lnk('pink', ID + '.pink'); upd(); await win('pink', ID + '.pink'); return r; });
  await run('p4-jade-id-both', async () => { const r = await lnk('jade', ID + '.jade'); upd(); await win('jade', ID + '.jade'); return r; });
  await run('p5-id-window-only-magma', async () => { await win('magma', ID + '.magma'); });
  await run('p6-restart', async () => { await lnk('pink', ID); await win('pink', ID); ps('Stop-Process -Name explorer -Force; Start-Sleep 3; if (-not (Get-Process explorer -ErrorAction SilentlyContinue)) { Start-Process explorer }; Start-Sleep 6'); });
  await app.close();
  process.exit(0);
})().catch((e) => { console.log(e); process.exit(1); });
