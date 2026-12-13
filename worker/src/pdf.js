import { pdfId } from './pdf-source.js';

const INDEX = 'https://noeky.github.io/CheatSheet/pdf-index.json';
const MAX_BYTES = 25 * 1024 * 1024;

function error(message, status, extra = {}) {
  return new Response(message, { status, headers: {
    'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...extra
  } });
}

let catalog;
async function lookup(id) {
  if (!catalog || catalog.until < Date.now()) {
    const res = await fetch(INDEX, { redirect: 'manual', headers: { 'User-Agent': 'CheatSheet-PDF/1.0', Accept: 'application/json' } });
    if (!res.ok) throw new Error('Index unavailable');
    const entries = await res.json();
    catalog = { entries, until: Date.now() + 60000 };
  }
  const source = catalog.entries[id];
  return pdfId(source) === id ? source : null;
}

async function getFile(source, method, headers) {
  // Never forward cookies, client credentials or the site's referrer to GitHub.
  const init = { method, redirect: 'manual', headers };
  const response = await fetch(source, init);
  if (![301, 302, 303, 307, 308].includes(response.status)) return response;
  await response.body?.cancel();
  const next = new URL(response.headers.get('Location'));
  if (next.origin !== 'https://objects.githubusercontent.com' || next.username || next.password) {
    throw new Error('Unexpected redirect');
  }
  return fetch(next, init);
}

export async function previewPdf(request, env) {
  const url = new URL(request.url);
  const match = /^\/api\/pdf\/([0-9a-f-]{1,36})\.pdf$/.exec(url.pathname);
  if (!match || url.search) return error('无效的预览地址', 404);
  if (!['GET', 'HEAD'].includes(request.method)) return error('仅支持预览', 405, { Allow: 'GET, HEAD' });
  const referer = request.headers.get('Referer') || '';
  if (!referer.startsWith(env.ALLOWED_ORIGIN + '/') && !referer.startsWith(url.origin + '/api/pdf/')) {
    return error('请从班级资料库点击预览，或使用原下载链接。', 403);
  }
  const range = request.headers.get('Range');
  if (range !== null && !/^bytes=(?:\d{1,10}-\d{0,10}|-\d{1,10})$/.test(range)) {
    return error('仅支持单段读取', 416);
  }
  const key = request.headers.get('CF-Connecting-IP') || 'unknown';
  // A full GET or an open-ended range can transfer the entire file.
  const [start, end] = (range || '').slice(6).split('-');
  const length = !end ? Infinity : !start ? Number(end) : Number(end) - Number(start) + 1;
  if (length <= 0) return error('请求范围无效', 416);
  const large = length > 1024 * 1024;
  if (!(await env.PDF_LIMIT.limit({ key })).success ||
      (large && request.method === 'GET' && !(await env.PDF_LARGE.limit({ key })).success) ||
      !(await env.PDF_TOTAL.limit({ key: 'all' })).success) {
    return error('预览请求较多，请稍后重试或直接下载。', 429, { 'Retry-After': '60' });
  }
  try {
    const source = await lookup(match[1]);
    if (!source) return error('资料未收录或已下架', 404);
    const headers = new Headers({ 'Accept-Encoding': 'identity' });
    if (range) headers.set('Range', range);
    const res = await getFile(source, request.method, headers);
    const partial = res.status === 206;
    const span = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(res.headers.get('Content-Range') || '');
    const size = Number(partial ? span?.[3] : res.headers.get('Content-Length'));
    if (res.status !== (range ? 206 : 200) || !(size > 0 && size <= MAX_BYTES) ||
        !/^application\/pdf(?:;|$)/i.test(res.headers.get('Content-Type') || '')) {
      await res.body?.cancel();
      if (res.status === 416) return error('请求范围无效', 416);
      return error('该文件暂时无法预览，请返回课程页下载。', 502);
    }
    const out = new Headers({
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="material-' + match[1] + '.pdf"',
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'private, max-age=300',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN'
    });
    for (const name of ['Content-Length', 'Content-Range', 'ETag', 'Last-Modified']) {
      if (res.headers.has(name)) out.set(name, res.headers.get(name));
    }
    return new Response(res.body, { status: res.status, headers: out });
  } catch {
    return error('预览服务暂时不可用，请返回课程页下载。', 502);
  }
}
