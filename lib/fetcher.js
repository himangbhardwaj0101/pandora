// Turns a pasted link into { title, site, imageUrl } and downloads the image.
// Works for Pinterest pins (incl. pin.it short links), Dribbble, Behance,
// most blogs (Open Graph tags) and direct image URLs.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';
const MAX_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO = 80 * 1024 * 1024;
// A slow or silent website must never leave a save spinning forever.
const T = { page: 15000, image: 30000, video: 60000 };

function normalizeUrl(text) {
  let s = String(text || '').trim();
  if (!s || /\s/.test(s)) return null;
  if (/^www\./i.test(s) || /^(pin\.it|pinterest\.[a-z.]+)\//i.test(s)) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch { return null; }
}

function siteName(url) {
  try {
    const h = new URL(url).hostname.replace(/^www\./, '');
    if (/(^|\.)pinterest\./.test(h) || h === 'pin.it') return 'pinterest.com';
    return h;
  } catch { return null; }
}

function decodeEntities(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .trim();
}

function metaContent(html, keys) {
  for (const key of keys) {
    const k = key.replace(/[:]/g, '\\:');
    const a = new RegExp(`<meta[^>]+(?:property|name)=["']${k}["'][^>]*content=["']([^"']+)["']`, 'i').exec(html);
    if (a) return decodeEntities(a[1]);
    const b = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${k}["']`, 'i').exec(html);
    if (b) return decodeEntities(b[1]);
  }
  return null;
}

function parseHtml(html, baseUrl) {
  const title = metaContent(html, ['og:title', 'twitter:title']) ||
    decodeEntities((/<title[^>]*>([^<]*)<\/title>/i.exec(html) || [])[1] || '');
  let image = metaContent(html, ['og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src']);
  if (!image) {
    const link = /<link[^>]+rel=["']image_src["'][^>]*href=["']([^"']+)["']/i.exec(html);
    if (link) image = decodeEntities(link[1]);
  }
  if (image) { try { image = new URL(image, baseUrl).toString(); } catch { image = null; } }
  // Video: a playable file when the page offers one, else just "this is a video".
  let video = metaContent(html, ['og:video:secure_url', 'og:video:url', 'og:video', 'twitter:player:stream']);
  const pin = /https:\/\/v1\.pinimg\.com\/videos\/[^"'\s\\]+?\.mp4/i.exec(html);
  if (!isVideoFile(video) && pin) video = pin[0];
  if (video) { try { video = new URL(video, baseUrl).toString(); } catch { video = null; } }
  const isVideo = !!video || /<meta[^>]+(?:property|name)=["']og:type["'][^>]*content=["']video/i.test(html) || /"is_video"\s*:\s*true/.test(html);
  return { title: cleanTitle(title), imageUrl: image, videoUrl: isVideoFile(video) ? video : null, isVideo };
}

function isVideoFile(u) { return !!u && /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u); }

function cleanTitle(t) {
  return String(t || '')
    .replace(/\s*[|·–-]\s*(Pinterest|Dribbble|Behance)\s*$/i, '')
    .replace(/^Pin on\s+/i, '')
    .trim()
    .slice(0, 200);
}

// Pinterest serves several sizes; 736x is reliable, originals is the best when it exists.
function pinterestCandidates(imageUrl) {
  if (!/i\.pinimg\.com/.test(imageUrl)) return [imageUrl];
  const m = imageUrl.match(/i\.pinimg\.com\/[^/]+\//);
  if (!m) return [imageUrl];
  return [imageUrl.replace(m[0], 'i.pinimg.com/originals/'), imageUrl.replace(m[0], 'i.pinimg.com/736x/'), imageUrl];
}

// Every request gives up after `ms`, body included.
async function get(fetchImpl, url, accept, ms = T.page) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  const done = () => clearTimeout(timer);
  let res;
  try { res = await fetchImpl(url, { redirect: 'follow', signal: ctl.signal, headers: { 'User-Agent': UA, Accept: accept, 'Accept-Language': 'en-US,en;q=0.9' } }); }
  catch (e) { done(); throw ctl.signal.aborted ? new Error('The site took too long to answer') : e; }
  const race = (p) => Promise.race([p, new Promise((_, no) => ctl.signal.addEventListener('abort', () => no(new Error('The site took too long to answer')), { once: true }))]).finally(done);
  return {
    ok: res.ok, status: res.status, url: res.url, headers: res.headers,
    text: () => race(res.text()), json: () => race(res.json()), arrayBuffer: () => race(res.arrayBuffer()), release: done,
  };
}

async function downloadVideo(fetchImpl, url) {
  const res = await get(fetchImpl, url, 'video/*,*/*;q=0.5', T.video);
  if (!res.ok) { res.release(); throw new Error(`Video download failed (${res.status})`); }
  const len = Number(res.headers.get('content-length') || 0);
  if (len > MAX_VIDEO) { res.release(); throw new Error('Video is too big to keep'); }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_VIDEO) throw new Error('Video is too big to keep');
  const m = /\.(mp4|webm|mov|m4v)(\?|$)/i.exec(url);
  return { buffer: buf, ext: m ? m[1].toLowerCase() : 'mp4' };
}

async function downloadImage(fetchImpl, url) {
  const res = await get(fetchImpl, url, 'image/avif,image/webp,image/*,*/*;q=0.8', T.image);
  if (!res.ok) throw new Error(`Image download failed (${res.status})`);
  const type = (res.headers.get('content-type') || '').toLowerCase();
  if (!type.startsWith('image/')) { res.release(); throw new Error('Link did not return an image'); }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error('Image is larger than 25 MB');
  return { buffer: buf, ext: extFromType(type, url) };
}

function extFromType(type, url) {
  const map = { 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/avif': 'avif', 'image/svg+xml': 'svg' };
  if (map[type.split(';')[0]]) return map[type.split(';')[0]];
  const m = /\.(jpe?g|png|webp|gif|avif|svg)(\?|$)/i.exec(url || '');
  return m ? m[1].toLowerCase().replace('jpeg', 'jpg') : 'jpg';
}

// Main entry. Returns { url, site, title, image: {buffer, ext} | null, warning }
async function resolveLink(rawUrl, fetchImpl = globalThis.fetch) {
  const url = normalizeUrl(rawUrl);
  if (!url) throw new Error("That doesn't look like a link");
  const out = { url, site: siteName(url), title: '', image: null, video: null, videoUrl: null, isVideo: false, warning: null };

  let res;
  try {
    res = await get(fetchImpl, url, 'text/html,application/xhtml+xml,image/*;q=0.9,*/*;q=0.8');
  } catch (e) {
    out.warning = /too long/.test(e && e.message) ? 'The site took too long to answer, so only the link was saved.' : 'Could not reach the page, so only the link was saved.';
    return out;
  }
  const finalUrl = res.url || url;
  out.site = siteName(finalUrl) || out.site;
  const type = (res.headers.get('content-type') || '').toLowerCase();

  // Direct image link
  if (type.startsWith('image/')) {
    let buf;
    try { buf = Buffer.from(await res.arrayBuffer()); } catch { out.warning = 'The site took too long to answer, so only the link was saved.'; return out; }
    out.image = { buffer: buf, ext: extFromType(type, finalUrl) };
    out.title = decodeURIComponent((new URL(finalUrl).pathname.split('/').pop() || '').replace(/\.[a-z0-9]+$/i, '')).replace(/[-_]+/g, ' ').slice(0, 120);
    return out;
  }

  let html = '';
  try { html = res.ok ? (await res.text()).slice(0, 2_000_000) : ''; }
  catch { out.warning = 'The site took too long to answer, so only the link was saved.'; return out; }
  if (!res.ok) res.release();
  let { title, imageUrl, videoUrl, isVideo } = parseHtml(html, finalUrl);
  out.isVideo = isVideo; out.videoUrl = videoUrl;

  // Pinterest fallback: the oEmbed endpoint works even when the page HTML is a JS shell.
  if (!imageUrl && out.site === 'pinterest.com') {
    try {
      const o = await get(fetchImpl, `https://www.pinterest.com/oembed.json?url=${encodeURIComponent(finalUrl)}`, 'application/json');
      if (o.ok) {
        const j = await o.json();
        imageUrl = j.thumbnail_url || null;
        title = title || cleanTitle(j.title || '');
      }
    } catch {}
  }
  out.title = title || '';

  if (imageUrl) {
    const candidates = out.site === 'pinterest.com' ? pinterestCandidates(imageUrl) : [imageUrl];
    for (const c of candidates) {
      try { out.image = await downloadImage(fetchImpl, c); break; } catch {}
    }
  }
  if (videoUrl) { try { out.video = await downloadVideo(fetchImpl, videoUrl); } catch {} }
  if (!out.image) out.warning = 'No image found on that page, so only the link was saved.';
  return out;
}

module.exports = { timeouts: T, resolveLink, downloadImage, normalizeUrl, parseHtml, siteName, pinterestCandidates, cleanTitle };
