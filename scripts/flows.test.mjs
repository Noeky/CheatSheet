import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import worker from '../worker/src/index.js';
import { ddlCourses, matchesCourse } from '../docs/.vitepress/theme/ddlCourses.mjs';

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
      put(key, value) { db.set(key, value); }
    }
  };
  return (resource, body, method = 'POST') => worker.fetch(new Request('https://local.test/api/' + resource, {
    method, headers: { 'X-Admin-Passcode': env.ADMIN_PASSCODE },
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
  const doc = fs.readFileSync(path.join(cwd, items.find(i => i.teacher === '王老师').repoPath), 'utf8');
  assert.ok(doc.includes('<CourseHeader />') && doc.includes('第一讲') && doc.includes('第三讲'));
  assert.ok(!doc.includes('第二讲'));
  assert.match(doc, /class="attachment pdf"/);
  assert.ok(doc.includes('习题.pdf') && doc.includes('预览') && doc.includes('下载'));
  assert.ok(doc.includes('第四讲') && doc.includes('由 小明 分享') && !doc.includes('全课笔记'));
  const shared = fs.readFileSync(path.join(cwd, 'docs/study/00332300/index.md'), 'utf8');
  assert.ok(shared.includes('全课笔记') && shared.includes('匿名分享') && !shared.includes('_No response_'));
});
