import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import worker from '../worker/src/index.js';

function mockService() {
  const db = new Map();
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
  run('sync-ddl.mjs');
  const { items } = JSON.parse(fs.readFileSync(path.join(cwd, 'docs/.vitepress/data/course-index.json'), 'utf8'));
  assert.equal(items.length, 3);
  const doc = fs.readFileSync(path.join(cwd, items.find(i => i.teacher === '王老师').repoPath), 'utf8');
  assert.ok(doc.includes('<CourseHeader />') && doc.includes('第一讲') && doc.includes('第三讲'));
  assert.ok(!doc.includes('第二讲'));
  assert.match(doc, /class="attachment pdf"/);
  assert.ok(doc.includes('习题.pdf') && doc.includes('预览') && doc.includes('下载'));
});
