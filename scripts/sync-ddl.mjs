import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const ROOT_DIR = process.cwd();
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const STUDY_DIR = path.join(DOCS_DIR, 'study');
const DATA_DIR = path.join(DOCS_DIR, '.vitepress', 'data');
const README_PATH = path.join(ROOT_DIR, 'README.md');

const DDL_START_MARKER = '<!-- DDL-START -->';
const DDL_END_MARKER = '<!-- DDL-END -->';

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function formatSemesterLabel(semester) {
  const match = /^(\d{4})-(fall|spring|summer)$/i.exec(semester);
  if (!match) return semester;
  const [, year, term] = match;
  const termMap = { fall: '秋', spring: '春', summer: '暑' };
  return `${year} ${termMap[term.toLowerCase()] ?? term}季学期`;
}

/**
 * Parse a DDL `due` value (string or Date from YAML) assuming Beijing time (+08:00).
 * Returns { dueText, dueIso, timestamp } or null if invalid.
 */
function parseDue(rawDue) {
  if (!rawDue) return null;

  let dueText = '';
  if (rawDue instanceof Date && !Number.isNaN(rawDue.getTime())) {
    const yyyy = rawDue.getUTCFullYear();
    const mm = String(rawDue.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(rawDue.getUTCDate()).padStart(2, '0');
    dueText = `${yyyy}-${mm}-${dd}`;
  } else if (typeof rawDue === 'string') {
    dueText = rawDue.trim();
  } else {
    return null;
  }

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueText);
  if (dateOnlyMatch) {
    const iso = `${dueText}T23:59:59+08:00`;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    return { dueText, dueIso: date.toISOString(), timestamp: date.getTime() };
  }

  const dateTimeMatch = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(dueText);
  if (dateTimeMatch) {
    const [, y, m, d, hh, mm, ss = '00'] = dateTimeMatch;
    const normalizedText = `${y}-${m}-${d} ${hh}:${mm}`;
    const iso = `${y}-${m}-${d}T${hh}:${mm}:${ss}+08:00`;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    return { dueText: normalizedText, dueIso: date.toISOString(), timestamp: date.getTime() };
  }

  return null;
}

function readMarkdownFrontmatter(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8');
  return matter(raw);
}

function isHiddenOrTemplate(name) {
  return name.startsWith('_') || name.startsWith('.');
}

/**
 * Recursively collect all `classes/*.md` files under docs/study/ (skipping _* directories).
 */
function collectClassFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (isHiddenOrTemplate(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'classes') {
        const classEntries = fs.readdirSync(fullPath, { withFileTypes: true });
        for (const ce of classEntries) {
          if (ce.isFile() && ce.name.endsWith('.md') && !isHiddenOrTemplate(ce.name)) {
            results.push(path.join(fullPath, ce.name));
          }
        }
      } else {
        results.push(...collectClassFiles(fullPath));
      }
    }
  }
  return results;
}

function buildDdlItems() {
  const classFiles = collectClassFiles(STUDY_DIR);
  const items = [];

  for (const filePath of classFiles) {
    let parsed;
    try {
      parsed = readMarkdownFrontmatter(filePath);
    } catch (err) {
      console.warn(`[sync-ddl] 解析 Frontmatter 失败，已跳过 ${toPosix(path.relative(ROOT_DIR, filePath))}: ${err.message}`);
      continue;
    }

    const data = parsed.data || {};
    const ddls = Array.isArray(data.ddls) ? data.ddls : [];
    const relFromDocs = toPosix(path.relative(DOCS_DIR, filePath));
    const link = '/' + relFromDocs.replace(/\.md$/, '');
    const repoPath = toPosix(path.relative(ROOT_DIR, filePath));

    const pathParts = relFromDocs.split('/');
    // Expected: study/<semester>/<courseSlug>/classes/<classSlug>.md
    const fallbackSemester = pathParts[1] || '';
    const fallbackCourse = pathParts[2] || '';
    const fallbackClass = path.basename(filePath, '.md');

    const semester = String(data.semester || fallbackSemester);
    const course = String(data.course || fallbackCourse);
    const className = String(data.className || fallbackClass);
    const teacher = String(data.teacher || '');
    const schedule = data.schedule ? String(data.schedule) : '';

    for (const ddl of ddls) {
      if (!ddl || typeof ddl !== 'object') continue;
      const parsedDue = parseDue(ddl.due);
      if (!parsedDue) {
        console.warn(`[sync-ddl] 日期格式无效，已跳过 (${repoPath}): ${JSON.stringify(ddl.due)}`);
        continue;
      }

      items.push({
        course,
        semester,
        className,
        teacher,
        schedule,
        title: String(ddl.title || '未命名事项'),
        type: String(ddl.type || '其他'),
        due: parsedDue.dueText,
        dueIso: parsedDue.dueIso,
        timestamp: parsedDue.timestamp,
        location: ddl.location ? String(ddl.location) : '',
        note: ddl.note ? String(ddl.note) : '',
        link,
        repoPath
      });
    }
  }

  items.sort((a, b) => a.timestamp - b.timestamp || a.course.localeCompare(b.course, 'zh-CN'));
  return items;
}

function buildStudySidebar() {
  const sidebar = [
    {
      text: '学习资料总览',
      items: [
        { text: '使用说明与目录规范', link: '/study/' },
        { text: 'DDL 看板', link: '/ddl' }
      ]
    }
  ];

  if (!fs.existsSync(STUDY_DIR)) return sidebar;

  const semesters = fs
    .readdirSync(STUDY_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !isHiddenOrTemplate(d.name))
    .map((d) => d.name)
    .sort()
    .reverse();

  for (const semester of semesters) {
    const semesterDir = path.join(STUDY_DIR, semester);
    const courseDirs = fs
      .readdirSync(semesterDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !isHiddenOrTemplate(d.name))
      .map((d) => d.name)
      .sort((a, b) => a.localeCompare(b, 'zh-CN'));

    const semesterItems = [];

    for (const courseSlug of courseDirs) {
      const courseDir = path.join(semesterDir, courseSlug);
      const courseIndexPath = path.join(courseDir, 'index.md');
      let courseTitle = courseSlug;
      if (fs.existsSync(courseIndexPath)) {
        try {
          const { data } = readMarkdownFrontmatter(courseIndexPath);
          if (data?.course) courseTitle = String(data.course);
          else if (data?.title) courseTitle = String(data.title);
        } catch {
          // ignore and keep slug
        }
      }

      const courseItems = [];
      if (fs.existsSync(courseIndexPath)) {
        courseItems.push({
          text: '课程公共资料',
          link: `/study/${semester}/${courseSlug}/`
        });
      }

      const classesDir = path.join(courseDir, 'classes');
      if (fs.existsSync(classesDir)) {
        const classFiles = fs
          .readdirSync(classesDir, { withFileTypes: true })
          .filter((f) => f.isFile() && f.name.endsWith('.md') && !isHiddenOrTemplate(f.name))
          .map((f) => f.name);

        const classItems = [];
        for (const classFile of classFiles) {
          const classSlug = classFile.replace(/\.md$/, '');
          const classPath = path.join(classesDir, classFile);
          let label = classSlug;
          try {
            const { data } = readMarkdownFrontmatter(classPath);
            const parts = [];
            if (data?.className) parts.push(String(data.className));
            if (data?.teacher) parts.push(String(data.teacher));
            if (parts.length > 0) {
              label = parts.join(' · ');
            } else if (data?.title) {
              label = String(data.title);
            }
          } catch {
            // fallback to filename
          }

          classItems.push({
            text: label,
            link: `/study/${semester}/${courseSlug}/classes/${classSlug}`
          });
        }

        classItems.sort((a, b) => a.text.localeCompare(b.text, 'zh-CN'));
        courseItems.push(...classItems);
      }

      if (courseItems.length > 0) {
        semesterItems.push({
          text: courseTitle,
          collapsed: false,
          items: courseItems
        });
      }
    }

    if (semesterItems.length > 0) {
      sidebar.push({
        text: formatSemesterLabel(semester),
        collapsed: false,
        items: semesterItems
      });
    }
  }

  return sidebar;
}

function getBeijingTodayStartMs(nowMs) {
  const beijingOffsetMs = 8 * 60 * 60 * 1000;
  const beijingDate = new Date(nowMs + beijingOffsetMs);
  const y = beijingDate.getUTCFullYear();
  const m = beijingDate.getUTCMonth();
  const d = beijingDate.getUTCDate();
  return Date.UTC(y, m, d) - beijingOffsetMs;
}

function formatStatusBadge(itemTimestamp, nowMs) {
  const diffMs = itemTimestamp - nowMs;
  if (diffMs < 0) return '已过期';

  const todayStart = getBeijingTodayStartMs(nowMs);
  const itemDayStart = getBeijingTodayStartMs(itemTimestamp);
  const dayDiff = Math.round((itemDayStart - todayStart) / (24 * 60 * 60 * 1000));

  if (dayDiff <= 0) return '🔥 今天截止';
  if (dayDiff <= 3) return `⚠️ 还剩 ${dayDiff} 天`;
  return `⏳ 还剩 ${dayDiff} 天`;
}

function escapeCell(text) {
  return String(text || '-')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim() || '-';
}

function renderReadmeTable(items) {
  const nowMs = Date.now();
  const upcoming = items.filter((item) => item.timestamp >= nowMs);
  const expired = items.filter((item) => item.timestamp < nowMs).slice(-5).reverse();

  const lines = [];
  if (upcoming.length > 0) {
    lines.push('| 截止时间 | 状态 | 课程 / 教学班 | 类型 | 事项 | 备注/地点 |');
    lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
    for (const item of upcoming) {
      const courseLabel = [item.course, item.className, item.teacher].filter(Boolean).join(' · ');
      const itemLink = `[${escapeCell(item.title)}](${item.repoPath})`;
      const noteParts = [item.location, item.note].filter(Boolean).join('；');
      lines.push(
        `| ${escapeCell(item.due)} | ${formatStatusBadge(item.timestamp, nowMs)} | ${escapeCell(courseLabel)} | ${escapeCell(item.type)} | ${itemLink} | ${escapeCell(noteParts)} |`
      );
    }
  } else {
    lines.push('暂无未过期的 DDL，欢迎通过 Pull Request 或 Issue 补充最新课程与教学班安排！');
  }

  if (expired.length > 0) {
    lines.push('');
    lines.push('<details>');
    lines.push(`<summary>已过期 DDL（最近 ${expired.length} 条）</summary>`);
    lines.push('');
    lines.push('| 截止时间 | 课程 / 教学班 | 类型 | 事项 | 备注/地点 |');
    lines.push('| :--- | :--- | :--- | :--- | :--- |');
    for (const item of expired) {
      const courseLabel = [item.course, item.className, item.teacher].filter(Boolean).join(' · ');
      const itemLink = `[${escapeCell(item.title)}](${item.repoPath})`;
      const noteParts = [item.location, item.note].filter(Boolean).join('；');
      lines.push(
        `| ${escapeCell(item.due)} | ${escapeCell(courseLabel)} | ${escapeCell(item.type)} | ${itemLink} | ${escapeCell(noteParts)} |`
      );
    }
    lines.push('');
    lines.push('</details>');
  }

  return lines.join('\n');
}

function updateReadme(items) {
  if (!fs.existsSync(README_PATH)) {
    console.warn('[sync-ddl] 未找到根目录 README.md，跳过 README DDL 表更新。');
    return;
  }

  const content = fs.readFileSync(README_PATH, 'utf8');
  const startIdx = content.indexOf(DDL_START_MARKER);
  const endIdx = content.indexOf(DDL_END_MARKER);

  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    console.warn(`[sync-ddl] README.md 中未找到有效的 ${DDL_START_MARKER} ... ${DDL_END_MARKER} 标记，跳过更新。`);
    return;
  }

  const tableContent = renderReadmeTable(items);
  const before = content.slice(0, startIdx + DDL_START_MARKER.length);
  const after = content.slice(endIdx);
  const nextContent = `${before}\n\n${tableContent}\n\n${after}`;

  if (nextContent !== content) {
    fs.writeFileSync(README_PATH, nextContent, 'utf8');
    console.log('[sync-ddl] 已更新 README.md 中的 DDL 汇总表。');
  } else {
    console.log('[sync-ddl] README.md 中的 DDL 汇总表无需变更。');
  }
}

function main() {
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const items = buildDdlItems();
  const ddlPayload = {
    generatedAt: new Date().toISOString(),
    items
  };
  fs.writeFileSync(path.join(DATA_DIR, 'ddls.json'), JSON.stringify(ddlPayload, null, 2) + '\n', 'utf8');

  const sidebar = buildStudySidebar();
  fs.writeFileSync(path.join(DATA_DIR, 'study-sidebar.json'), JSON.stringify(sidebar, null, 2) + '\n', 'utf8');

  updateReadme(items);
  console.log(`[sync-ddl] 同步完成：共 ${items.length} 条 DDL，${sidebar.length} 个侧边栏分组。`);
}

main();
