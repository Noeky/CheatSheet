import { courseMajors, majors } from '../../data/majors.mjs';
import { previewPdf } from './pdf.js';

const ALLOWED_CATEGORIES = new Set(['课程', '班级事务', '学业/教务', '活动报名', '其他']);
const ALLOWED_TYPES = new Set(['大作业', '考试', '平时作业', '实验', '报名', '填报', '事务', '其他']);
const MAX_ITEMS = 500;
const RATE_LIMIT_MAX = 120;
const AUTH_FAIL_LIMIT_MAX = 10;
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
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Passcode',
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

function isValidBeijingDate(date, text) {
  return Number.isFinite(date.getTime()) &&
    new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 10) === text.slice(0, 10);
}

function parseDueBeijing(rawDue) {
  const dueText = String(rawDue || '').trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueText);
  if (dateOnly) {
    const iso = `${dueText}T23:59:59+08:00`;
    const d = new Date(iso);
    if (!isValidBeijingDate(d, dueText)) return null;
    return { due: dueText, dueIso: d.toISOString(), timestamp: d.getTime() };
  }

  const dateTime = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/.exec(dueText);
  if (dateTime) {
    const [, y, m, day, hh, mm] = dateTime;
    const normalized = `${y}-${m}-${day} ${hh}:${mm}`;
    const iso = `${y}-${m}-${day}T${hh}:${mm}:00+08:00`;
    const d = new Date(iso);
    if (!isValidBeijingDate(d, dueText)) return null;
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

async function timingSafeEqualStr(a, b) {
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(String(a || ''))),
    crypto.subtle.digest('SHA-256', enc.encode(String(b || '')))
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

function getAuthFailKey(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const hourBucket = Math.floor(Date.now() / (60 * 60 * 1000));
  return `rl_auth:${ip}:${hourBucket}`;
}

async function isAuthBlocked(request, env) {
  const count = Number((await env.CLASS_KV.get(getAuthFailKey(request))) || '0');
  return count >= AUTH_FAIL_LIMIT_MAX;
}

async function recordAuthFailure(request, env) {
  const key = getAuthFailKey(request);
  const count = Number((await env.CLASS_KV.get(key)) || '0');
  await env.CLASS_KV.put(key, String(count + 1), { expirationTtl: 3600 });
}

const SESSION_SECONDS = 12 * 3600;

async function sessionKey(token, env) {
  // Bind sessions to the current credentials so rotation invalidates old tokens.
  const data = JSON.stringify([token, env.CLASS_PASSCODE, env.ADMIN_PASSCODE]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return 'session:' + btoa(String.fromCharCode(...new Uint8Array(digest)));
}

async function verifyMember(request, body, env, headers, adminOnly = false) {
  const auth = request.headers.get('Authorization');
  if (auth) {
    const token = /^Bearer ([a-f0-9]{64})$/.exec(auth)?.[1];
    const session = token && await env.CLASS_KV.get(await sessionKey(token, env), 'json');
    if (session?.expiresAt > Date.now()) {
      if (adminOnly && session.role !== 'admin') return jsonResponse({ error: '需要管理员权限' }, 403, headers);
      return null;
    }
    return jsonResponse({ error: '登录已失效，请重新登录' }, 401, headers);
  }
  if (adminOnly) return verifyAdminPasscode(request, request.headers.get('X-Admin-Passcode'), env, headers);
  // Older clients may still submit a passcode directly.
  if (typeof body?.passcode !== 'string' || !body.passcode.trim()) {
    return jsonResponse({ error: '请输入班级口令' }, 400, headers);
  }
  return verifyClassPasscode(request, body.passcode, env, headers);
}

function verifyDdlEditor(request, env, headers) {
  if (request.headers.has('Authorization')) return verifyMember(request, null, env, headers);
  // Retain the maintenance CLI's admin header without accepting anonymous edits.
  const admin = request.headers.get('X-Admin-Passcode');
  if (admin) return verifyAdminPasscode(request, admin, env, headers);
  return jsonResponse({ error: '请先登录班级' }, 401, headers);
}

async function handleSession(request, env, headers) {
  const key = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (env.LOGIN_LIMIT && !(await env.LOGIN_LIMIT.limit({ key })).success) {
    return jsonResponse({ error: '登录过于频繁，请稍后再试' }, 429, headers);
  }
  if (request.method === 'DELETE') {
    const token = /^Bearer ([a-f0-9]{64})$/.exec(request.headers.get('Authorization'))?.[1];
    if (token) {
      const id = await sessionKey(token, env);
      if (await env.CLASS_KV.get(id)) await env.CLASS_KV.delete(id);
    }
    return jsonResponse({ ok: true }, 200, headers);
  }
  const body = await request.json().catch(() => null);
  if (typeof body?.passcode !== 'string' || !body.passcode.trim()) {
    return jsonResponse({ error: '请输入班级口令' }, 400, headers);
  }
  const denied = await verifyClassPasscode(request, body.passcode, env, headers);
  if (denied) return denied;
  const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
  const isAdmin = env.ADMIN_PASSCODE && await timingSafeEqualStr(body.passcode, env.ADMIN_PASSCODE);
  const ttl = isAdmin ? 7200 : SESSION_SECONDS;
  const role = isAdmin ? 'admin' : 'member';
  const expiresAt = Date.now() + ttl * 1000;
  await env.CLASS_KV.put(await sessionKey(token, env), JSON.stringify({ role, expiresAt }), { expirationTtl: ttl });
  return jsonResponse({ token, role, expiresAt }, 200, headers);
}

async function verifyClassPasscode(request, inputPasscode, env, corsHeaders) {
  const classPasscode = String(env.CLASS_PASSCODE || '');
  const adminPasscode = String(env.ADMIN_PASSCODE || '');
  if (!classPasscode && !adminPasscode) {
    return jsonResponse({ error: '服务端尚未配置班级口令' }, 503, corsHeaders);
  }
  if (await isAuthBlocked(request, env)) {
    return jsonResponse({ error: '口令错误次数过多，请 1 小时后再试' }, 429, corsHeaders);
  }
  const [matchClass, matchAdmin] = await Promise.all([
    classPasscode ? timingSafeEqualStr(inputPasscode, classPasscode) : Promise.resolve(false),
    adminPasscode ? timingSafeEqualStr(inputPasscode, adminPasscode) : Promise.resolve(false)
  ]);
  if (!matchClass && !matchAdmin) {
    await recordAuthFailure(request, env);
    return jsonResponse({ error: '班级口令不正确' }, 403, corsHeaders);
  }
  return null;
}

async function verifyAdminPasscode(request, inputPasscode, env, corsHeaders) {
  const adminPasscode = String(env.ADMIN_PASSCODE || '');
  if (!adminPasscode) {
    return jsonResponse({ error: '服务端尚未配置管理员口令' }, 503, corsHeaders);
  }
  if (await isAuthBlocked(request, env)) {
    return jsonResponse({ error: '口令错误次数过多，请 1 小时后再试' }, 429, corsHeaders);
  }
  if (!(await timingSafeEqualStr(inputPasscode, adminPasscode))) {
    await recordAuthFailure(request, env);
    return jsonResponse({ error: '管理员口令不正确' }, 403, corsHeaders);
  }
  return null;
}

async function checkRateLimit(request, env) {
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const hourBucket = Math.floor(Date.now() / (60 * 60 * 1000));
  const key = `rl:${ip}:${hourBucket}`;
  const current = Number((await env.CLASS_KV.get(key)) || '0');
  if (current >= RATE_LIMIT_MAX) {
    return false;
  }
  await env.CLASS_KV.put(key, String(current + 1), { expirationTtl: 3600 });
  return true;
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname.startsWith('/api/pdf/')) return previewPdf(request, env);
    const corsHeaders = getCorsHeaders(request, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (!env.CLASS_KV) {
      return jsonResponse({ error: '服务端未绑定 CLASS_KV 存储' }, 500, corsHeaders);
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    if (pathname === '/api/session' && ['POST', 'DELETE'].includes(request.method)) {
      return handleSession(request, env, { ...corsHeaders, 'Cache-Control': 'private, no-store' });
    }

    const album = /^\/api\/albums\/([a-z0-9-]{1,64})\/access$/.exec(pathname);
    if (album && request.method === 'POST') {
      const headers = { ...corsHeaders, 'Cache-Control': 'private, no-store' };
      const body = await request.json().catch(() => null);
      const denied = await verifyMember(request, body, env, headers);
      if (denied) return denied;
      const record = await env.CLASS_KV.get('album:' + album[1], 'json');
      if (!record?.code?.trim() || !/^https:\/\/disk\.pku\.edu\.cn\/link\/[A-Za-z0-9_-]+$/.test(record.url)) {
        return jsonResponse({ error: '相册尚未开放，请联系班级管理员' }, 404, headers);
      }
      if (!(Date.parse(record.expiresAt) > Date.now())) {
        return jsonResponse({ error: '分享已过期，请联系班级管理员' }, 410, headers);
      }
      return jsonResponse({ url: record.url, code: record.code }, 200, headers);
    }

    if (request.method === 'GET' && pathname === '/api/courses') {
      const items = (await env.CLASS_KV.get('courses', 'json')) || [];
      return jsonResponse({ items: items.map(row => ({ ...row, majors: courseMajors(row) })) }, 200, corsHeaders);
    }

    const editCourse = request.method === 'PUT' && pathname.startsWith('/api/courses/');
    if (editCourse || (request.method === 'POST' && pathname === '/api/courses')) {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: '请求体格式无效' }, 400, corsHeaders);
      }

      const authError = await verifyMember(request, body, env, corsHeaders, editCourse);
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

      const items = (await env.CLASS_KV.get('courses', 'json')) || [];
      const target = pathname.slice('/api/courses/'.length);
      const previous = editCourse ? items.find(row => row.courseCode === target) : undefined;
      if (editCourse && !previous) return jsonResponse({ error: '记录不存在，请刷新' }, 404, corsHeaders);

      if (previous && courseCode !== target) return jsonResponse({ error: '课程编号不能更改' }, 400, corsHeaders);
      if (items.some((item) => item !== previous && String(item.courseCode || '').toUpperCase() === courseCode)) {
        return jsonResponse({ error: '该课程编号已存在' }, 409, corsHeaders);
      }

      if (!previous && items.length >= MAX_ITEMS) {
        return jsonResponse({ error: '课程数量已达上限，请联系管理员' }, 409, corsHeaders);
      }
      const selected = body.majors === undefined ? courseMajors(previous || { courseCode }) : body.majors;
      if (!Array.isArray(selected) || selected.some(value => !majors.includes(value))) {
        return jsonResponse({ error: '请选择有效的专业' }, 400, corsHeaders);
      }
      const newCourse = {
        majors: majors.filter(value => selected.includes(value)),
        courseCode,
        course,
        department,
        note: previous && body.note === undefined ? previous.note : note,
        createdAt: previous?.createdAt || new Date().toISOString()
      };

      const nextItems = [...items.filter(row => row !== previous), newCourse]
        .sort((a, b) => String(a.courseCode).localeCompare(String(b.courseCode), 'en'));

      await env.CLASS_KV.put('courses', JSON.stringify(nextItems));
      return jsonResponse({ item: newCourse }, previous ? 200 : 201, corsHeaders);
    }

    if (request.method === 'DELETE' && pathname.startsWith('/api/courses/')) {
      const adminError = await verifyMember(request, null, env, corsHeaders, true);
      if (adminError) return adminError;

      const targetCode = normalizeCourseCode(decodeURIComponent(pathname.slice('/api/courses/'.length)));
      if (!targetCode) {
        return jsonResponse({ error: '课程编号格式无效' }, 400, corsHeaders);
      }

      const items = (await env.CLASS_KV.get('courses', 'json')) || [];
      const nextItems = items.filter((item) => String(item.courseCode || '').toUpperCase() !== targetCode);
      if (nextItems.length === items.length) {
        return jsonResponse({ error: '未找到对应课程编号' }, 404, corsHeaders);
      }

      await env.CLASS_KV.put('courses', JSON.stringify(nextItems));
      return jsonResponse({ deletedCourseCode: targetCode }, 200, corsHeaders);
    }

    if (request.method === 'GET' && pathname === '/api/ddls') {
      const items = (await env.CLASS_KV.get('ddls', 'json')) || [];
      return jsonResponse({ items }, 200, corsHeaders);
    }

    const editDdl = request.method === 'PUT' && pathname.startsWith('/api/ddls/');
    if (editDdl || (request.method === 'POST' && pathname === '/api/ddls')) {
      let body;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: '请求体格式无效' }, 400, corsHeaders);
      }

      const authError = editDdl
        ? await verifyDdlEditor(request, env, corsHeaders)
        : await verifyMember(request, body, env, corsHeaders);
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

      if (isCourse && !courseCode && !rawCourse) {
        return jsonResponse({ error: '请填写课程编号或名称' }, 400, corsHeaders);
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

      const items = (await env.CLASS_KV.get('ddls', 'json')) || [];
      const target = pathname.slice('/api/ddls/'.length);
      const previous = editDdl ? items.find(row => row.id === target) : undefined;
      if (editDdl && !previous) return jsonResponse({ error: '记录不存在，请刷新' }, 404, corsHeaders);

      const dup = items.some(
        (item) => item !== previous &&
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
        id: previous?.id || crypto.randomUUID(),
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
        createdAt: previous?.createdAt || new Date().toISOString()
      };

      const nextItems = [...items.filter(row => row !== previous), newItem].sort((a, b) => a.timestamp - b.timestamp);
      if (nextItems.length > MAX_ITEMS) {
        const oldest = nextItems[0];
        if (oldest === newItem || oldest.timestamp >= Date.now()) {
          return jsonResponse({ error: '日程数量已达上限，请联系管理员' }, 409, corsHeaders);
        }
        nextItems.shift();
      }
      await env.CLASS_KV.put('ddls', JSON.stringify(nextItems));

      return jsonResponse({ item: newItem }, previous ? 200 : 201, corsHeaders);
    }

    if (request.method === 'DELETE' && pathname.startsWith('/api/ddls/')) {
      const authError = await verifyDdlEditor(request, env, corsHeaders);
      if (authError) return authError;
      if (!(await checkRateLimit(request, env))) {
        return jsonResponse({ error: '操作过于频繁，请稍后再试' }, 429, corsHeaders);
      }

      const targetId = decodeURIComponent(pathname.slice('/api/ddls/'.length)).trim();
      if (!targetId) {
        return jsonResponse({ error: '缺少目标 ID' }, 400, corsHeaders);
      }

      const items = (await env.CLASS_KV.get('ddls', 'json')) || [];
      const nextItems = items.filter((item) => item.id !== targetId);
      if (nextItems.length === items.length) {
        return jsonResponse({ error: '未找到对应 DDL' }, 404, corsHeaders);
      }

      await env.CLASS_KV.put('ddls', JSON.stringify(nextItems));
      return jsonResponse({ deletedId: targetId }, 200, corsHeaders);
    }

    return jsonResponse({ error: 'Not Found' }, 404, corsHeaders);
  }
};
