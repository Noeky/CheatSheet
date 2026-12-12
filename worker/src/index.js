const ALLOWED_TYPES = new Set(['大作业', '考试', '平时作业', '实验', '其他']);
const MAX_ITEMS = 500;
const RATE_LIMIT_MAX = 15;

function getCorsHeaders(request, env) {
  const origin = request.headers.get('Origin') || '';
  const allowedList = [
    env.ALLOWED_ORIGIN || 'https://noeky.github.io',
    'http://localhost:5173',
    'http://127.0.0.1:5173'
  ]
    .map((s) => s.trim())
    .filter(Boolean);

  const allowOrigin = allowedList.includes(origin) ? origin : allowedList[0];
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Passcode',
    Vary: 'Origin'
  };
}

function jsonResponse(data, status, corsHeaders) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders
    }
  });
}

function parseDueBeijing(rawDue) {
  const dueText = String(rawDue || '').trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueText);
  if (dateOnly) {
    const iso = `${dueText}T23:59:59+08:00`;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return { due: dueText, dueIso: d.toISOString(), timestamp: d.getTime() };
  }

  const dateTime = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/.exec(dueText);
  if (dateTime) {
    const [, y, m, day, hh, mm] = dateTime;
    const normalized = `${y}-${m}-${day} ${hh}:${mm}`;
    const iso = `${y}-${m}-${day}T${hh}:${mm}:00+08:00`;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    return { due: normalized, dueIso: d.toISOString(), timestamp: d.getTime() };
  }

  return null;
}

function containsDisallowedContent(fields, env) {
  const combined = fields.filter(Boolean).join('\n');

  if (/<\s*(script|iframe|object|embed)|javascript:/i.test(combined)) {
    return '内容包含不允许的脚本或 HTML 标签';
  }
  if (/(?<!\d)\d{17}[\dXx](?!\d)/.test(combined)) {
    return '请勿填写身份证号等敏感数字';
  }
  if (/(?<!\d)1[3-9]\d{9}(?!\d)/.test(combined)) {
    return '请勿在公开看板填写个人手机号';
  }

  const blockedWords = String(env.BLOCKED_WORDS || '')
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);

  for (const word of blockedWords) {
    if (combined.toLowerCase().includes(word.toLowerCase())) {
      return '内容包含违规关键词，请修改后重试';
    }
  }

  return '';
}

function cleanText(val, maxLen) {
  return String(val || '')
    .replace(/\r?\n/g, ' ')
    .trim()
    .slice(0, maxLen);
}

async function checkRateLimit(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const hourBucket = Math.floor(Date.now() / (60 * 60 * 1000));
  const key = `rl:${ip}:${hourBucket}`;
  const current = Number((await env.DDL_KV.get(key)) || '0');
  if (current >= RATE_LIMIT_MAX) {
    return false;
  }
  await env.DDL_KV.put(key, String(current + 1), { expirationTtl: 3600 });
  return true;
}

export default {
  async fetch(request, env) {
    const corsHeaders = getCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (!env.DDL_KV) {
      return jsonResponse({ error: '服务端未绑定 DDL_KV 存储' }, 500, corsHeaders);
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'GET' && pathname === '/api/ddls') {
      const items = (await env.DDL_KV.get('ddls', 'json')) || [];
      return jsonResponse({ items }, 200, corsHeaders);
    }

    if (request.method === 'POST' && pathname === '/api/ddls') {
      const classPasscode = String(env.CLASS_PASSCODE || '');
      const adminPasscode = String(env.ADMIN_PASSCODE || '');
      if (!classPasscode && !adminPasscode) {
        return jsonResponse({ error: '服务端尚未配置班级口令' }, 503, corsHeaders);
      }

      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: '请求体格式无效' }, 400, corsHeaders);
      }

      const inputPasscode = String(body?.passcode || '');
      const passcodeOk =
        (classPasscode && inputPasscode === classPasscode) ||
        (adminPasscode && inputPasscode === adminPasscode);
      if (!passcodeOk) {
        return jsonResponse({ error: '班级口令不正确' }, 403, corsHeaders);
      }

      const withinLimit = await checkRateLimit(request, env);
      if (!withinLimit) {
        return jsonResponse({ error: '提交过于频繁，请稍后再试' }, 429, corsHeaders);
      }

      const course = cleanText(body?.course, 60);
      const title = cleanText(body?.title, 80);
      const className = cleanText(body?.className, 30);
      const teacher = cleanText(body?.teacher, 30);
      const typeRaw = cleanText(body?.type, 20);
      const type = ALLOWED_TYPES.has(typeRaw) ? typeRaw : '其他';
      const location = cleanText(body?.location, 80);
      const note = cleanText(body?.note, 200);
      const parsedDue = parseDueBeijing(body?.due);

      if (!course || !title || !parsedDue) {
        return jsonResponse(
          { error: '请填写完整的课程名称、事项名称与有效截止时间（YYYY-MM-DD 或 YYYY-MM-DD HH:mm）' },
          400,
          corsHeaders
        );
      }

      const violation = containsDisallowedContent(
        [course, title, className, teacher, location, note],
        env
      );
      if (violation) {
        return jsonResponse({ error: violation }, 400, corsHeaders);
      }

      const items = (await env.DDL_KV.get('ddls', 'json')) || [];
      const dup = items.some(
        (item) =>
          item.course === course &&
          (item.className || '') === className &&
          (item.teacher || '') === teacher &&
          item.title === title &&
          item.due === parsedDue.due
      );
      if (dup) {
        return jsonResponse({ error: '该教学班下已存在完全相同的 DDL' }, 409, corsHeaders);
      }

      const newItem = {
        id: crypto.randomUUID(),
        course,
        semester: '',
        className,
        teacher,
        schedule: '',
        title,
        type,
        due: parsedDue.due,
        dueIso: parsedDue.dueIso,
        timestamp: parsedDue.timestamp,
        location,
        note,
        link: '',
        createdAt: new Date().toISOString()
      };

      const nextItems = [...items, newItem].sort((a, b) => a.timestamp - b.timestamp);
      if (nextItems.length > MAX_ITEMS) {
        const now = Date.now();
        const upcoming = nextItems.filter((i) => i.timestamp >= now);
        const expired = nextItems.filter((i) => i.timestamp < now);
        const trimmed = [...expired.slice(-(MAX_ITEMS - Math.min(upcoming.length, MAX_ITEMS))), ...upcoming].slice(
          -MAX_ITEMS
        );
        await env.DDL_KV.put('ddls', JSON.stringify(trimmed));
      } else {
        await env.DDL_KV.put('ddls', JSON.stringify(nextItems));
      }

      return jsonResponse({ item: newItem }, 201, corsHeaders);
    }

    if (request.method === 'DELETE' && pathname.startsWith('/api/ddls/')) {
      const adminPasscode = String(env.ADMIN_PASSCODE || '');
      if (!adminPasscode) {
        return jsonResponse({ error: '服务端尚未配置管理员口令' }, 503, corsHeaders);
      }

      const headerPasscode = request.headers.get('X-Admin-Passcode') || '';
      if (headerPasscode !== adminPasscode) {
        return jsonResponse({ error: '管理员口令不正确' }, 403, corsHeaders);
      }

      const targetId = decodeURIComponent(pathname.slice('/api/ddls/'.length)).trim();
      if (!targetId) {
        return jsonResponse({ error: '缺少目标 ID' }, 400, corsHeaders);
      }

      const items = (await env.DDL_KV.get('ddls', 'json')) || [];
      const nextItems = items.filter((item) => item.id !== targetId);
      if (nextItems.length === items.length) {
        return jsonResponse({ error: '未找到对应 DDL' }, 404, corsHeaders);
      }

      await env.DDL_KV.put('ddls', JSON.stringify(nextItems));
      return jsonResponse({ deletedId: targetId }, 200, corsHeaders);
    }

    return jsonResponse({ error: 'Not Found' }, 404, corsHeaders);
  }
};
