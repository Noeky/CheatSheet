const ALLOWED_CATEGORIES = new Set(['课程', '班级事务', '学业/教务', '活动报名', '其他']);
const ALLOWED_TYPES = new Set(['大作业', '考试', '平时作业', '实验', '报名', '填报', '事务', '其他']);
const MAX_ITEMS = 500;
const RATE_LIMIT_MAX = 15;
const COURSE_CODE_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,23}$/;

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

function normalizeCourseCode(raw) {
  const cleaned = String(raw || '').trim().toUpperCase();
  if (!cleaned) return '';
  return COURSE_CODE_RE.test(cleaned) ? cleaned : '';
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

function verifyWritePasscode(inputPasscode, env, corsHeaders) {
  const classPasscode = String(env.CLASS_PASSCODE || '');
  const adminPasscode = String(env.ADMIN_PASSCODE || '');
  if (!classPasscode && !adminPasscode) {
    return jsonResponse({ error: '服务端尚未配置班级口令' }, 503, corsHeaders);
  }
  const ok =
    (classPasscode && inputPasscode === classPasscode) ||
    (adminPasscode && inputPasscode === adminPasscode);
  if (!ok) {
    return jsonResponse({ error: '班级口令不正确' }, 403, corsHeaders);
  }
  return null;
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

    if (request.method === 'GET' && pathname === '/api/courses') {
      const items = (await env.DDL_KV.get('courses', 'json')) || [];
      return jsonResponse({ items }, 200, corsHeaders);
    }

    if (request.method === 'POST' && pathname === '/api/courses') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: '请求体格式无效' }, 400, corsHeaders);
      }

      const authError = verifyWritePasscode(String(body?.passcode || ''), env, corsHeaders);
      if (authError) return authError;

      const withinLimit = await checkRateLimit(request, env);
      if (!withinLimit) {
        return jsonResponse({ error: '提交过于频繁，请稍后再试' }, 429, corsHeaders);
      }

      const courseCode = normalizeCourseCode(body?.courseCode);
      const course = cleanText(body?.course, 60);
      const department = cleanText(body?.department, 40);
      const note = cleanText(body?.note, 120);

      if (!courseCode) {
        return jsonResponse(
          { error: '课程编号格式无效（需 3-24 位字母、数字、下划线或连字符，例如 04830050）' },
          400,
          corsHeaders
        );
      }
      if (!course) {
        return jsonResponse({ error: '请填写课程名称' }, 400, corsHeaders);
      }

      const violation = containsDisallowedContent([courseCode, course, department, note], env);
      if (violation) {
        return jsonResponse({ error: violation }, 400, corsHeaders);
      }

      const items = (await env.DDL_KV.get('courses', 'json')) || [];
      if (items.some((item) => String(item.courseCode || '').toUpperCase() === courseCode)) {
        return jsonResponse({ error: '该课程编号已存在' }, 409, corsHeaders);
      }

      const newCourse = {
        courseCode,
        course,
        department,
        note,
        createdAt: new Date().toISOString()
      };

      const nextItems = [...items, newCourse]
        .sort((a, b) => String(a.courseCode).localeCompare(String(b.courseCode), 'en'))
        .slice(0, MAX_ITEMS);

      await env.DDL_KV.put('courses', JSON.stringify(nextItems));
      return jsonResponse({ item: newCourse }, 201, corsHeaders);
    }

    if (request.method === 'DELETE' && pathname.startsWith('/api/courses/')) {
      const adminPasscode = String(env.ADMIN_PASSCODE || '');
      if (!adminPasscode) {
        return jsonResponse({ error: '服务端尚未配置管理员口令' }, 503, corsHeaders);
      }

      const headerPasscode = request.headers.get('X-Admin-Passcode') || '';
      if (headerPasscode !== adminPasscode) {
        return jsonResponse({ error: '管理员口令不正确' }, 403, corsHeaders);
      }

      const targetCode = normalizeCourseCode(decodeURIComponent(pathname.slice('/api/courses/'.length)));
      if (!targetCode) {
        return jsonResponse({ error: '课程编号格式无效' }, 400, corsHeaders);
      }

      const items = (await env.DDL_KV.get('courses', 'json')) || [];
      const nextItems = items.filter((item) => String(item.courseCode || '').toUpperCase() !== targetCode);
      if (nextItems.length === items.length) {
        return jsonResponse({ error: '未找到对应课程编号' }, 404, corsHeaders);
      }

      await env.DDL_KV.put('courses', JSON.stringify(nextItems));
      return jsonResponse({ deletedCourseCode: targetCode }, 200, corsHeaders);
    }

    if (request.method === 'GET' && pathname === '/api/ddls') {
      const items = (await env.DDL_KV.get('ddls', 'json')) || [];
      return jsonResponse({ items }, 200, corsHeaders);
    }

    if (request.method === 'POST' && pathname === '/api/ddls') {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: '请求体格式无效' }, 400, corsHeaders);
      }

      const authError = verifyWritePasscode(String(body?.passcode || ''), env, corsHeaders);
      if (authError) return authError;

      const withinLimit = await checkRateLimit(request, env);
      if (!withinLimit) {
        return jsonResponse({ error: '提交过于频繁，请稍后再试' }, 429, corsHeaders);
      }

      const title = cleanText(body?.title, 80);
      const rawCourse = cleanText(body?.course, 60);
      const rawCourseCode = String(body?.courseCode || '').trim();
      const rawCategory = cleanText(body?.category, 20);
      const category = ALLOWED_CATEGORIES.has(rawCategory)
        ? rawCategory
        : rawCourse || rawCourseCode
          ? '课程'
          : '班级事务';

      const isCourse = category === '课程';
      let courseCode = '';
      if (isCourse && rawCourseCode) {
        courseCode = normalizeCourseCode(rawCourseCode);
        if (!courseCode) {
          return jsonResponse(
            { error: '课程编号格式无效（需 3-24 位字母、数字、下划线或连字符）' },
            400,
            corsHeaders
          );
        }
      }

      const course = isCourse ? rawCourse : '';
      const className = isCourse ? cleanText(body?.className, 30) : '';
      const teacher = isCourse ? cleanText(body?.teacher, 30) : '';

      const typeRaw = cleanText(body?.type, 20);
      const type = ALLOWED_TYPES.has(typeRaw) ? typeRaw : '其他';
      const location = cleanText(body?.location, 80);
      const note = cleanText(body?.note, 200);
      const parsedDue = parseDueBeijing(body?.due);

      if (!title || !parsedDue) {
        return jsonResponse(
          { error: '请填写完整的事项名称与有效截止时间（YYYY-MM-DD 或 YYYY-MM-DD HH:mm）' },
          400,
          corsHeaders
        );
      }

      const violation = containsDisallowedContent(
        [title, category, courseCode, course, className, teacher, location, note],
        env
      );
      if (violation) {
        return jsonResponse({ error: violation }, 400, corsHeaders);
      }

      const items = (await env.DDL_KV.get('ddls', 'json')) || [];
      const dup = items.some(
        (item) =>
          (item.category || (item.course || item.courseCode ? '课程' : '班级事务')) === category &&
          String(item.courseCode || '').toUpperCase() === courseCode &&
          (item.course || '') === course &&
          (item.className || '') === className &&
          (item.teacher || '') === teacher &&
          item.title === title &&
          item.due === parsedDue.due
      );
      if (dup) {
        return jsonResponse({ error: '已存在完全相同的 DDL' }, 409, corsHeaders);
      }

      const newItem = {
        id: crypto.randomUUID(),
        title,
        category,
        type,
        due: parsedDue.due,
        dueIso: parsedDue.dueIso,
        timestamp: parsedDue.timestamp,
        location,
        note,
        courseCode,
        course,
        semester: '',
        className,
        teacher,
        schedule: '',
        courseLink: '',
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
