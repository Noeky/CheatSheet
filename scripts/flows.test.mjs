import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import worker from '../worker/src/index.js';
import { collectPdfs, formatAttachments } from './attachments.mjs';
import { ddlCourses, matchesCourse, mergeDeadlines } from '../docs/.vitepress/theme/ddlCourses.mjs';

test('PDF 预览只代理已收录的 GitHub 文件，下载保留原地址', async t => {
  const source = 'https://github.com/user-attachments/files/123/demo.pdf';
  const html = formatAttachments('[课件.pdf](' + source + ')\n[其他.pdf](https://example.org/a.pdf)');
  const catalog = {};
  collectPdfs(html, catalog);
  assert.deepEqual(catalog, { 123: source });
  assert.ok(html.includes('/api/pdf/123.pdf') && html.includes('<a download href="' + source + '"'));

  const allowed = { limit: async () => ({ success: true }) };
  const env = { ALLOWED_ORIGIN: 'https://noeky.github.io', PDF_LIMIT: allowed, PDF_TOTAL: allowed, PDF_LARGE: allowed };
  const request = (headers = {}, path = '123.pdf', method = 'GET') => worker.fetch(
    new Request('https://example.test/api/pdf/' + path, {
      method, headers: { Referer: env.ALLOWED_ORIGIN + '/', ...headers }
    }), env);
  const calls = [];
  let redirect = 'https://objects.githubusercontent.com/demo';
  let type = 'application/pdf';
  let size = 10;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    if (url === 'https://noeky.github.io/CheatSheet/pdf-index.json') return Response.json(catalog);
    if (url === source) return Response.redirect(redirect);
    const range = options.headers.has('Range');
    return new Response(options.method === 'HEAD' ? null : range ? '%PDF-' : '%PDF-12345', {
      status: range ? 206 : 200,
      headers: { 'Content-Type': type, 'Content-Disposition': 'attachment',
        'Content-Length': String(range ? 5 : size), ...(range && { 'Content-Range': 'bytes 0-4/' + size }) }
    });
  });
  assert.equal((await request({ Referer: 'https://other.test/' })).status, 403);
  assert.equal((await request({}, '123.pdf?url=other')).status, 404);
  assert.equal((await request({ Range: 'bytes=0-4,6-8' })).status, 416);
  assert.equal((await request({}, '123.pdf', 'POST')).status, 405);
  env.PDF_LARGE = { limit: async () => ({ success: false }) };
  assert.equal((await request({ Range: 'bytes=0-' })).status, 429);
  assert.equal(calls.length, 0);
  env.PDF_LARGE = allowed;
  assert.equal((await request({}, '444.pdf')).status, 404);
  assert.equal(calls.length, 1);
  const result = await request({ Range: 'bytes=0-4', Cookie: 'test=1' });
  assert.equal(result.status, 206);
  assert.equal(await result.text(), '%PDF-');
  assert.equal(result.headers.get('Content-Range'), 'bytes 0-4/10');
  assert.match(result.headers.get('Content-Disposition'), /^inline/);
  assert.equal(calls.at(-1).options.headers.get('Range'), 'bytes=0-4');
  assert.ok(!calls.at(-1).options.headers.has('Cookie'));
  assert.equal((await request({}, '123.pdf', 'HEAD')).status, 200);
  assert.equal(await (await request()).text(), '%PDF-12345');
  size = 26000000 + 1024 * 1024;
  assert.equal((await request({ Range: 'bytes=0-4' })).status, 502);
  size = 10;
  type = 'text/html';
  assert.equal((await request()).status, 502);
  redirect = 'https://example.org/other';
  assert.equal((await request()).status, 502);
  assert.equal(calls.at(-1).url, source);
});

test('课程按编号自然升序排列，保留前导零并将无编号课程放到最后', () => {
  const courses = ddlCourses([
    { course: '未编号' }, { course: '弹性力学', courseCode: '00331540' },
    { course: '课程十', courseCode: 'A10' }, { course: '课程二', courseCode: 'A2' },
    { course: '数理统计', courseCode: '00334450' }, { course: '数学物理方法', courseCode: '00332242' }
  ])
  assert.deepEqual(courses.map(c => c.code), ['00331540', '00332242', '00334450', 'A2', 'A10', ''])
})

test('DDL 筛选保留未登记日程的课程，按编号合并并兼容旧日程', () => {
  const rows = [
    { courseCode: '001', course: '弹性力学' },
    { courseCode: '002', course: '数理统计' },
    { courseCode: '003', course: '数理统计' },
    { courseCode: '001' }, { course: '弹性力学' }, { course: '历史课程' }, {}
  ];
  const options = ddlCourses(rows);
  assert.equal(options.length, 4);
  const find = code => options.find(c => c.code === code);
  assert.equal(find('001').label, '弹性力学');
  assert.match(find('002').label, /002/);
  assert.ok(matchesCourse(rows[3], find('001')) && matchesCourse(rows[4], find('001')));
  assert.ok(!matchesCourse(rows[1], find('003')));
  assert.equal(find('').name, '历史课程');
});

function mockService(db = new Map()) {
  const env = {
    CLASS_PASSCODE: 'class-test',
    ADMIN_PASSCODE: 'admin-test',
    CLASS_KV: {
      get(key, format) {
        const value = db.get(key);
        return format === 'json' && value ? JSON.parse(value) : value;
      },
      put(key, value) { db.set(key, value); },
      delete(key) { db.delete(key); }
    }
  };
  return (resource, body, method = 'POST', token) => worker.fetch(new Request('https://local.test/api/' + resource, {
    method, headers: token ? { Authorization: 'Bearer ' + token } : { 'X-Admin-Passcode': env.ADMIN_PASSCODE },
    body: body && JSON.stringify({ passcode: env.CLASS_PASSCODE, ...body })
  }), env);
}

test('相册只在口令验证通过后返回有效链接和提取码，禁止缓存', async () => {
  const db = new Map();
  const request = mockService(db);
  const path = 'albums/demo/access';
  const record = { code: '0001', url: 'https://disk.pku.edu.cn/link/demo', expiresAt: '2099-01-01T00:00:00Z' };
  assert.equal((await request(path, {})).status, 404);
  db.set('album:demo', JSON.stringify(record));
  assert.equal((await request(path, null, 'GET')).status, 404);
  assert.equal((await request(path, { passcode: '' })).status, 400);
  const denied = await request(path, { passcode: 'wrong' });
  assert.equal(denied.status, 403);
  assert.doesNotMatch(await denied.text(), /0001|disk\.pku/);
  const ok = await request(path, {});
  assert.match(ok.headers.get('cache-control'), /no-store/);
  assert.deepEqual(await ok.json(), { code: record.code, url: record.url });
  db.set('album:demo', JSON.stringify({ ...record, expiresAt: '2020-01-01T00:00:00Z' }));
  assert.equal((await request(path, {})).status, 410);
  db.set('album:demo', JSON.stringify({ ...record, code: '' }));
  assert.equal((await request(path, {})).status, 404);
  for (let i = 0; i < 9; i++) await request(path, { passcode: 'wrong' });
  assert.equal((await request(path, {})).status, 429);
});

test('课程和日程可登记、去重、删除，删除在线登记时保留日程', async () => {
  const request = mockService();
  const course = { courseCode: '00332300', course: '工程流体力学' };
  assert.equal((await request('courses', course)).status, 201);
  assert.equal((await request('courses', course)).status, 409);
  const entry = { ...course, title: '小测', due: '2028-02-29 18:00', category: '课程' };
  const { item } = await (await request('ddls', entry)).json();
  assert.equal(item.dueIso, '2028-02-29T10:00:00.000Z');
  assert.equal((await request('ddls', entry)).status, 409);
  assert.equal((await request('courses/00332300', null, 'DELETE')).status, 200);
  assert.equal((await (await request('ddls', null, 'GET')).json()).items.length, 1);
  assert.equal((await request('ddls/' + item.id, null, 'DELETE')).status, 200);
});

test('拒绝无效日期和未指定课程的课程日程', async () => {
  const request = mockService();
  const item = { title: '小测', due: '2027-02-29' };
  assert.equal((await request('ddls', item)).status, 400);
  assert.equal((await request('ddls', { ...item, due: '2027-03-01', category: '课程' })).status, 400);
});

test('学习资料必填，空内容和上传失败占位均不入库', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cheatsheet-required-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const output = path.join(cwd, 'output');
  for (const [note, reason] of [
    ['  ', '必填'], ['_No response_', '必填'], ['<!-- empty -->', '必填'],
    ['<!-- Failed to upload "demo.pdf" -->', '上传失败'], ['复习笔记', 'page_url']
  ]) {
    fs.writeFileSync(output, '');
    const body = '### 课程编号\n00332300\n### 课程名称\n工程流体力学\n### 学习资料（必填）\n' + note + '\n### 公开仓库规范自检\n- [x] 已确认';
    const result = spawnSync(process.execPath, [path.resolve('scripts/ingest-issue.mjs')], {
      cwd, encoding: 'utf8', env: { ...process.env, ISSUE_BODY: body, GITHUB_OUTPUT: output }
    });
    assert.equal(result.status, 0, result.stderr);
    const values = fs.readFileSync(output, 'utf8');
    assert.ok(values.includes(reason), values);
    assert.equal(values.includes('page_url='), reason === 'page_url');
    assert.equal(fs.existsSync(path.join(cwd, 'docs')), reason === 'page_url');
  }
});

test('不同中文教师同班号分开入库，重复教师沿用原页面，课程索引包含所有教学班', t => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'cheatsheet-flow-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  function run(script, body = '') {
    const result = spawnSync(process.execPath, [path.resolve('scripts', script)], {
      cwd, encoding: 'utf8', env: { ...process.env, ISSUE_BODY: body, GITHUB_OUTPUT: '' }
    });
    assert.equal(result.status, 0, result.stderr);
  }
  const submit = (teacher, note) => run('ingest-issue.mjs', [
    '### 课程编号', '00332300', '### 课程名称', '工程流体力学',
    '### 任课教师（选填，公共资料可留空）', teacher,
    '### 教学班（选填，公共资料可留空）', teacher ? '01班' : '',
    '### 学习资料（可直接拖拽文件上传，或粘贴北大网盘链接与笔记）', note
  ].join('\n\n'));
  submit('', '公共资料');
  submit('王老师', '第一讲');
  submit('李老师', '第二讲');
  submit('王老师', '第三讲\n\n[习题.pdf](https://github.com/user-attachments/files/123/demo.pdf)');
  const currentForm = (note, teacher, group, signature) => run('ingest-issue.mjs', [
    '### 课程编号', '00332300', '### 课程名称', '工程流体力学',
    '### 学习资料（必填）', note, '### 任课教师', teacher, '### 教学班', group,
    '### 学期', '2026-fall', '### 署名', signature
  ].join('\n\n'));
  currentForm('全课笔记', '_No response_', '_No response_', '_No response_');
  currentForm('第四讲', '王老师', '01班', '小明');
  run('sync-ddl.mjs');
  const { items } = JSON.parse(fs.readFileSync(path.join(cwd, 'docs/.vitepress/data/course-index.json'), 'utf8'));
  assert.equal(items.length, 3);
  assert.equal(items.find(i => !i.teacher).materialCount, 2);
  assert.equal(items.find(i => i.teacher === '王老师').materialCount, 3);
  const doc = fs.readFileSync(path.join(cwd, items.find(i => i.teacher === '王老师').repoPath), 'utf8');
  assert.ok(doc.includes('<CourseHeader />') && doc.includes('第一讲') && doc.includes('第三讲'));
  assert.ok(!doc.includes('第二讲'));
  assert.match(doc, /class="attachment pdf"/);
  assert.ok(doc.includes('习题.pdf') && doc.includes('预览') && doc.includes('下载'));
  assert.ok(doc.includes('第四讲') && doc.includes('由 小明 分享') && !doc.includes('全课笔记'));
  const shared = fs.readFileSync(path.join(cwd, 'docs/study/00332300/index.md'), 'utf8');
  assert.ok(shared.includes('全课笔记') && shared.includes('匿名分享') && !shared.includes('_No response_'));
});

test('课程目录与详情合并相同日程，按课程编号区分同名课程', () => {
  const item = { courseCode: 'a1', course: '仿生机器人', title: '报告', due: '2026-12-22 18:40' };
  const rows = mergeDeadlines([item, { ...item, courseCode: 'A1' }, { ...item, courseCode: 'A2' }]);
  assert.equal(rows.length, 2);
  assert.equal(rows.filter(row => matchesCourse(row, { code: 'A1', name: item.course })).length, 1);
});

test('班级会话跨功能复用，不能提权、续签或在退出、过期后使用', async () => {
  const db = new Map();
  const request = mockService(db);
  const login = await request('session', {});
  assert.match(login.headers.get('cache-control'), /no-store/);
  const { token, expiresAt } = await login.json();
  assert.ok(expiresAt > Date.now());
  assert.match(token, /^[a-f0-9]{64}$/);
  const data = { passcode: undefined, course: '测试课程', courseCode: 'ABC' };
  assert.equal((await request('courses', data, 'POST', token)).status, 201);
  assert.equal((await request('ddls', { ...data, title: '练习', category: '课程', type: '考试', due: '2027-01-05' }, 'POST', token)).status, 201);
  assert.equal((await request('albums/demo/access', data, 'POST', token)).status, 404);
  assert.equal((await request('courses/ABC', null, 'DELETE', token)).status, 403);
  assert.equal((await request('session', data, 'POST', token)).status, 400);
  assert.equal((await request('session', null, 'DELETE', token)).status, 200);
  assert.equal((await request('courses', data, 'POST', token)).status, 401);
  const second = await (await request('session', {})).json();
  for (const key of db.keys()) if (key.startsWith('session:')) db.set(key, JSON.stringify({ expiresAt: 1 }));
  assert.equal((await request('ddls', data, 'POST', second.token)).status, 401);
});

test('管理员可原位修改，普通登录不能伪造管理身份', async () => {
  const request = mockService();
  const admin = await (await request('session', { passcode: 'admin-test' })).json();
  const member = await (await request('session', { role: 'admin' })).json();
  assert.equal(member.role, 'member');
  assert.equal(admin.role, 'admin');
  const course = { courseCode: 'ABC', course: '原名' };
  const ddl = { ...course, title: '初稿', due: '2027-01-01', type: '考试' };
  for (const [path, data, update] of [['courses', course, { course: '新名' }], ['ddls', ddl, { title: '修订' }]]) {
    const { item } = await (await request(path, data)).json();
    const target = path + '/' + (item.id || item.courseCode);
    const body = { ...data, ...update, role: 'admin' };
    if (path === 'courses') assert.equal((await request(target, body, 'PUT', member.token)).status, 403);
    const res = await request(target, body, 'PUT', admin.token);
    assert.equal(res.status, 200);
    const changed = (await res.json()).item;
    assert.equal(changed.id, item.id);
    assert.equal(changed.createdAt, item.createdAt);
    assert.equal(changed.title || changed.course, update.title || update.course);
    assert.equal((await (await request(path, null, 'GET')).json()).items.length, 1);
    assert.equal((await request(target, null, 'DELETE', admin.token)).status, 200);
    assert.equal((await request(target, body, 'PUT', admin.token)).status, 404);
  }
});

test('班级成员可修改并删除他人登记的 DDL，游客及失效会话不可操作', async () => {
  const request = mockService();
  const entry = { title: '报告', due: '2027-01-02', category: '班级事务' };
  const { item } = await (await request('ddls', entry)).json();
  const path = 'ddls/' + item.id;
  const update = { ...entry, passcode: undefined, due: '2027-01-04 13:00' };
  const { token } = await (await request('session', {})).json();
  for (const method of ['PUT', 'DELETE']) {
    const res = await worker.fetch(new Request('https://local.test/api/' + path, {
      method, body: JSON.stringify(update)
    }), { CLASS_KV: {} });
    assert.equal(res.status, 401);
    assert.equal((await request(path, update, method, 'invalid')).status, 401);
  }
  const saved = await request(path, update, 'PUT', token);
  assert.equal(saved.status, 200);
  const changed = (await saved.json()).item;
  assert.equal(changed.id, item.id);
  assert.equal(changed.due, update.due);
  assert.equal((await request(path, null, 'DELETE', token)).status, 200);
  assert.deepEqual((await (await request('ddls', null, 'GET')).json()).items, []);
});

test('专业归属保留课程号、允许共修、校验新专业并保留管理员修改', async () => {
  const codes = ['00330220','00331540','00331900','00332242','00332281','00332300','00334280','00334390','00334450','00334590'];
  const all = ['理论与应用力学', '能源', '机器人'];
  const request = mockService(new Map([['courses', JSON.stringify(codes.map(courseCode => ({ courseCode, course: courseCode })))]]));
  const list = async () => (await (await request('courses', null, 'GET')).json()).items;
  const rows = await list();
  assert.deepEqual(rows.map(row => row.majors), [...'3141133313'].map(d => d === '4' ? all : [all[Number(d)-1]]));
  const course = { courseCode: 'XYZ', course: '共修测试' };
  assert.equal((await request('courses', { ...course, majors: ['未知'] })).status, 400);
  const result = await request('courses', { ...course, majors: ['机器人', '能源', '能源'] });
  assert.deepEqual((await result.json()).item.majors, ['能源', '机器人']);
  const target = 'courses/' + codes[0];
  await request(target, { ...rows[0], majors: ['能源'] }, 'PUT');
  await request(target, { courseCode: codes[0], course: '新名' }, 'PUT');
  assert.deepEqual((await list()).find(row => row.courseCode === codes[0]).majors, ['能源']);
});
