// Updates: looks for a newer Pandora on GitHub Releases, shows its patch
// notes, and (in the installed app) downloads and installs it with
// electron-updater. One state lives here and every window is told when it
// changes, so Settings, the banner and the tray always agree.
//
// The check reads the GitHub releases list itself, so the notes are the
// release's own Markdown and the portable exe / a dev run can still say
// "there's a newer box" (they just get a link instead of Update now).
const { app, net, shell } = require('electron');

const OWNER = 'himangbhardwaj0101';
const REPO = 'pandora';
const PAGE = `https://github.com/${OWNER}/${REPO}/releases`;
// PANDORA_UPDATE_FEED points a dev run at a test list of releases.
const API = process.env.PANDORA_UPDATE_FEED || `https://api.github.com/repos/${OWNER}/${REPO}/releases?per_page=30`;

// "1.3.0", "v1.3.0" -> [1, 3, 0]; anything else -> null (skipped).
function parseVersion(tag) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(String(tag || '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}
function newer(a, b) {
  const x = parseVersion(a); const y = parseVersion(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

// Every published release newer than `current`, newest first, so someone who
// skipped a few versions sees all of what's coming.
function pickReleases(list, current) {
  return (Array.isArray(list) ? list : [])
    .filter((r) => r && !r.draft && !r.prerelease && parseVersion(r.tag_name) && newer(r.tag_name, current))
    .sort((a, b) => (newer(a.tag_name, b.tag_name) ? -1 : newer(b.tag_name, a.tag_name) ? 1 : 0))
    .map((r) => ({
      version: String(r.tag_name).replace(/^v/, ''),
      name: r.name || '',
      date: r.published_at || r.created_at || null,
      notes: String(r.body || '').slice(0, 20000),
      url: r.html_url || PAGE,
      installable: (r.assets || []).some((a) => a && a.name === 'latest.yml'),
    }));
}

function createUpdater({ broadcast, log = console }) {
  // The portable exe and a dev run can't replace themselves: they get a link.
  const canInstall = app.isPackaged && process.platform === 'win32' && !process.env.PORTABLE_EXECUTABLE_DIR;
  let state = { phase: 'idle', current: app.getVersion(), canInstall, page: PAGE, lastChecked: null };
  let checking = null;
  let au = null;

  const set = (patch) => { state = { ...state, ...patch }; broadcast(state); return state; };

  function updater() {
    if (au) return au;
    au = require('electron-updater').autoUpdater;
    au.autoDownload = false;            // only when someone presses Update now
    au.autoInstallOnAppQuit = true;     // a downloaded update also goes in at the next quit
    au.logger = null;
    au.on('download-progress', (p) => set({ phase: 'downloading', percent: Math.max(0, Math.min(100, Math.round(p.percent || 0))) }));
    au.on('update-downloaded', () => set({ phase: 'ready', percent: 100 }));
    au.on('error', (e) => { if (state.phase === 'downloading') set({ phase: 'error', error: friendly(e), during: 'download' }); });
    return au;
  }

  function friendly(e) {
    const m = String((e && e.message) || e || '');
    if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ERR_INTERNET|net::/i.test(m)) return 'Couldn’t reach GitHub. Check the connection and try again.';
    if (/rate limit|403/i.test(m)) return 'GitHub asked us to wait a little. Try again in a few minutes.';
    if (/404/i.test(m)) return 'No releases to look at yet.';
    return m.split('\n')[0].slice(0, 160) || 'Something went wrong.';
  }

  async function fetchReleases() {
    const res = await net.fetch(API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': `Pandora/${state.current}` } });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    return res.json();
  }

  // quiet: a background check. It never shows "checking" or errors, only news.
  function check({ quiet = false } = {}) {
    if (['downloading', 'ready'].includes(state.phase)) return Promise.resolve(state);
    if (checking) return checking;
    if (!quiet) set({ phase: 'checking', error: null });
    checking = (async () => {
      try {
        const releases = pickReleases(await fetchReleases(), state.current);
        const lastChecked = new Date().toISOString();
        if (!releases.length) return quiet && state.phase !== 'available' ? (state = { ...state, lastChecked }) : set({ phase: 'none', lastChecked, releases: [], version: null });
        const top = releases[0];
        return set({ phase: 'available', lastChecked, releases, version: top.version, date: top.date, installable: canInstall && top.installable, url: top.url, error: null });
      } catch (e) {
        log.error && log.error('update check failed', e && e.message);
        return quiet ? state : set({ phase: 'error', error: friendly(e), during: 'check' });
      } finally { checking = null; }
    })();
    return checking;
  }

  async function download() {
    if (state.phase === 'ready') return state;
    if (!state.installable) { shell.openExternal(state.url || PAGE); return state; }
    set({ phase: 'downloading', percent: 0, error: null });
    try {
      const u = updater();
      const r = await u.checkForUpdates();
      if (!r || !r.updateInfo || !newer(r.updateInfo.version, state.current)) return set({ phase: 'none', releases: [] });
      await u.downloadUpdate();
      return set({ phase: 'ready', percent: 100 });
    } catch (e) {
      log.error && log.error('update download failed', e && e.message);
      return set({ phase: 'error', error: friendly(e), during: 'download' });
    }
  }

  function install() {
    if (state.phase !== 'ready') return;
    app.isQuitting = true;
    // Silent install over the top, then Pandora opens again. The library
    // lives in its own folder, so the saves aren't touched.
    setImmediate(() => updater().quitAndInstall(true, true));
  }

  return { get: () => state, check, download, install };
}

module.exports = { createUpdater, pickReleases, parseVersion, newer, RELEASES_PAGE: PAGE };
