import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const ROOT_DIR = process.cwd();
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const STUDY_DIR = path.join(DOCS_DIR, 'study');
const DATA_DIR = path.join(DOCS_DIR, '.vitepress', 'data');
const STATIC_DDL_PATH = path.join(ROOT_DIR, 'data', 'ddls.json');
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

function normalizeCourseCode(raw) {
  return String(raw || '').trim().toUpperCase();
}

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

function isDirectCourseDir(dirPath) {
  return (
    fs.existsSync(path.join(dirPath, 'index.md')) ||
    fs.existsSync(path.join(dirPath, 'classes'))
  );
}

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

function readCourseDirEntries({ courseDir, urlPrefix, defaultCode, defaultSemester }) {
  const entries = [];
  const indexPath = path.join(courseDir, 'index.md');

  let courseCode = normalizeCourseCode(defaultCode);
  let courseName = path.basename(courseDir);
  let semester = defaultSemester || '';
  let department = '';

  if (fs.existsSync(indexPath)) {
    try {
      const { data } = readMarkdownFrontmatter(indexPath);
      if (data?.courseCode) courseCode = normalizeCourseCode(data.courseCode);
      if (data?.course) courseName = String(data.course).trim();
      else if (data?.title) courseName = String(data.title).trim();
      if (data?.semester) semester = String(data.semester).trim();
      if (data?.department) department = String(data.department).trim();
    } catch {
      // keep fallbacks
    }

    entries.push({
      courseCode,
      course: courseName,
      semester,
      department,
      className: '',
      teacher: '',
      link: `${urlPrefix}/`,
      repoPath: toPosix(path.relative(ROOT_DIR, indexPath))
    });
  }

  const classesDir = path.join(courseDir, 'classes');
  if (fs.existsSync(classesDir)) {
    const classFiles = fs
      .readdirSync(classesDir, { withFileTypes: true })
      .filter((f) => f.isFile() && f.name.endsWith('.md') && !isHiddenOrTemplate(f.name))
      .map((f) => f.name);

    for (const classFile of classFiles) {
      const classSlug = classFile.replace(/\.md$/, '');
      const classPath = path.join(classesDir, classFile);
      let classCode = courseCode;
      let classCourse = courseName;
      let classSemester = semester;
      let className = classSlug;
      let teacher = '';

      try {
        const { data } = readMarkdownFrontmatter(classPath);
        if (data?.courseCode) classCode = normalizeCourseCode(data.courseCode);
        if (data?.course) classCourse = String(data.course).trim();
        if (data?.semester) classSemester = String(data.semester).trim();
        if (data?.className) className = String(data.className).trim();
        if (data?.teacher) teacher = String(data.teacher).trim();
      } catch {
        // keep fallbacks
      }

      entries.push({
        courseCode: classCode,
        course: classCourse,
        semester: classSemester,
        department,
        className,
        teacher,
        link: `${urlPrefix}/classes/${classSlug}`,
        repoPath: toPosix(path.relative(ROOT_DIR, classPath))
      });
    }
  }

  return entries;
}

function buildCourseIndex() {
  const index = [];
  if (!fs.existsSync(STUDY_DIR)) return index;

  const topDirs = fs
    .readdirSync(STUDY_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !isHiddenOrTemplate(d.name))
    .map((d) => d.name);

  for (const dirName of topDirs) {
    const fullPath = path.join(STUDY_DIR, dirName);
    if (isDirectCourseDir(fullPath)) {
      index.push(
        ...readCourseDirEntries({
          courseDir: fullPath,
          urlPrefix: `/study/${dirName}`,
          defaultCode: dirName,
          defaultSemester: ''
        })
      );
      continue;
    }

    const semester = dirName;
    const subDirs = fs
      .readdirSync(fullPath, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !isHiddenOrTemplate(d.name))
      .map((d) => d.name);

    for (const courseSlug of subDirs) {
      const courseDir = path.join(fullPath, courseSlug);
      index.push(
        ...readCourseDirEntries({
          courseDir,
          urlPrefix: `/study/${semester}/${courseSlug}`,
          defaultCode: '',
          defaultSemester: semester
        })
      );
    }
  }

  return index;
}

function resolveCourseRef(courseIndex, courseCode, course, className, teacher) {
  const code = normalizeCourseCode(courseCode);
  const c = String(course || '').trim();
  const cls = String(className || '').trim();
  const t = String(teacher || '').trim();

  if (!code && !c) return { courseLink: '', repoPath: '' };

  let candidates = [];
  if (code) {
    candidates = courseIndex.filter((entry) => entry.courseCode === code);
  }
  if (candidates.length === 0 && c) {
    candidates = courseIndex.filter((entry) => entry.course === c);
  }
  if (candidates.length === 0) return { courseLink: '', repoPath: '' };

  const exact = candidates.find(
    (entry) => entry.className === cls && entry.teacher === t
  );
  if (exact) return { courseLink: exact.link, repoPath: exact.repoPath };

  if (cls) {
    const byClass = candidates.find((entry) => entry.className === cls);
    if (byClass) return { courseLink: byClass.link, repoPath: byClass.repoPath };
  }

  if (t) {
    const byTeacher = candidates.find((entry) => entry.teacher === t);
    if (byTeacher) return { courseLink: byTeacher.link, repoPath: byTeacher.repoPath };
  }

  const courseRoot = candidates.find((entry) => !entry.className && !entry.teacher);
  const chosen = courseRoot || candidates[0];
  return { courseLink: chosen.link, repoPath: chosen.repoPath };
}

function loadStaticDecoupledDdls(courseIndex) {
  if (!fs.existsSync(STATIC_DDL_PATH)) return [];

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(STATIC_DDL_PATH, 'utf8'));
  } catch (err) {
    console.warn(`[sync-ddl] 读取 data/ddls.json 失败: ${err.message}`);
    return [];
  }

  const rawItems = Array.isArray(parsed?.items) ? parsed.items : [];
  const items = [];

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const parsedDue = parseDue(raw.due);
    if (!parsedDue) {
      console.warn(`[sync-ddl] data/ddls.json 日期格式无效，已跳过: ${JSON.stringify(raw.due)}`);
      continue;
    }

    const rawCourseCode = normalizeCourseCode(raw.courseCode);
    const rawCourse = String(raw.course || '').trim();
    const category = String(raw.category || (rawCourse || rawCourseCode ? '课程' : '班级事务')).trim();
    const isCourse = category === '课程';
    const courseCode = isCourse ? rawCourseCode : '';
    const course = isCourse ? rawCourse : '';
    const className = isCourse ? String(raw.className || '').trim() : '';
    const teacher = isCourse ? String(raw.teacher || '').trim() : '';
    const resolved = isCourse
      ? resolveCourseRef(courseIndex, courseCode, course, className, teacher)
      : { courseLink: '', repoPath: '' };

    items.push({
      title: String(raw.title || '未命名事项').trim(),
      category,
      type: String(raw.type || '其他').trim(),
      due: parsedDue.dueText,
      dueIso: parsedDue.dueIso,
      timestamp: parsedDue.timestamp,
      location: raw.location ? String(raw.location).trim() : '',
      note: raw.note ? String(raw.note).trim() : '',
      courseCode,
      course,
      semester: isCourse && raw.semester ? String(raw.semester).trim() : '',
      className,
      teacher,
      schedule: '',
      courseLink: resolved.courseLink,
      link: resolved.courseLink,
      repoPath: resolved.repoPath
    });
  }

  return items;
}

function loadLegacyClassDdls() {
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
    const isDirect = pathParts[2] === 'classes';
    const fallbackSemester = isDirect ? '' : (pathParts[1] || '');
    const fallbackCode = isDirect ? normalizeCourseCode(pathParts[1]) : '';
    const fallbackCourse = isDirect ? pathParts[1] : (pathParts[2] || '');
    const fallbackClass = path.basename(filePath, '.md');

    const semester = String(data.semester || fallbackSemester).trim();
    const courseCode = normalizeCourseCode(data.courseCode || fallbackCode);
    const course = String(data.course || fallbackCourse).trim();
    const className = String(data.className || fallbackClass).trim();
    const teacher = String(data.teacher || '').trim();
    const schedule = data.schedule ? String(data.schedule).trim() : '';

    for (const ddl of ddls) {
      if (!ddl || typeof ddl !== 'object') continue;
      const parsedDue = parseDue(ddl.due);
      if (!parsedDue) {
        console.warn(`[sync-ddl] 日期格式无效，已跳过 (${repoPath}): ${JSON.stringify(ddl.due)}`);
        continue;
      }

      items.push({
        title: String(ddl.title || '未命名事项').trim(),
        category: String(ddl.category || '课程').trim(),
        type: String(ddl.type || '其他').trim(),
        due: parsedDue.dueText,
        dueIso: parsedDue.dueIso,
        timestamp: parsedDue.timestamp,
        location: ddl.location ? String(ddl.location).trim() : '',
        note: ddl.note ? String(ddl.note).trim() : '',
        courseCode,
        course,
        semester,
        className,
        teacher,
        schedule,
        courseLink: link,
        link,
        repoPath
      });
    }
  }

  return items;
}

function buildDdlItems(courseIndex) {
  const merged = new Map();
  const combined = [...loadStaticDecoupledDdls(courseIndex), ...loadLegacyClassDdls()];

  for (const item of combined) {
    const key = [
      item.category,
      item.courseCode,
      item.course,
      item.className,
      item.teacher,
      item.title,
      item.due
    ].join('|');
    if (!merged.has(key)) {
      merged.set(key, item);
    }
  }

  return Array.from(merged.values()).sort(
    (a, b) => a.timestamp - b.timestamp || a.title.localeCompare(b.title, 'zh-CN')
  );
}

function buildCourseSidebarGroup(courseDir, urlPrefix, defaultCode) {
  const courseIndexPath = path.join(courseDir, 'index.md');
  let courseTitle = path.basename(courseDir);
  let courseCode = normalizeCourseCode(defaultCode);

  if (fs.existsSync(courseIndexPath)) {
    try {
      const { data } = readMarkdownFrontmatter(courseIndexPath);
      if (data?.courseCode) courseCode = normalizeCourseCode(data.courseCode);
      if (data?.course) courseTitle = String(data.course).trim();
      else if (data?.title) courseTitle = String(data.title).trim();
    } catch {
      // ignore
    }
  }

  const courseItems = [];
  if (fs.existsSync(courseIndexPath)) {
    courseItems.push({
      text: '课程公共资料',
      link: `${urlPrefix}/`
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
        // fallback
      }

      classItems.push({
        text: label,
        link: `${urlPrefix}/classes/${classSlug}`
      });
    }

    classItems.sort((a, b) => a.text.localeCompare(b.text, 'zh-CN'));
    courseItems.push(...classItems);
  }

  if (courseItems.length === 0) return null;

  const displayTitle = courseCode && courseCode !== courseTitle.toUpperCase()
    ? `${courseTitle}（${courseCode}）`
    : courseTitle;

  return {
    text: displayTitle,
    collapsed: false,
    items: courseItems
  };
}

function buildStudySidebar() {
  if (!fs.existsSync(STUDY_DIR)) return [];

  const topDirs = fs
    .readdirSync(STUDY_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !isHiddenOrTemplate(d.name))
    .map((d) => d.name);

  const directCourseGroups = [];
  const legacySemesters = [];

  for (const dirName of topDirs) {
    const fullPath = path.join(STUDY_DIR, dirName);
    if (isDirectCourseDir(fullPath)) {
      const group = buildCourseSidebarGroup(fullPath, `/study/${dirName}`, dirName);
      if (group) directCourseGroups.push(group);
    } else {
      legacySemesters.push(dirName);
    }
  }

  const courseGroups = [];

  if (directCourseGroups.length > 0) {
    directCourseGroups.sort((a, b) => a.text.localeCompare(b.text, 'zh-CN'));
    courseGroups.push({
      text: '课程列表',
      collapsed: false,
      items: directCourseGroups
    });
  }

  legacySemesters.sort().reverse();
  for (const semester of legacySemesters) {
    const semesterDir = path.join(STUDY_DIR, semester);
    const courseDirs = fs
      .readdirSync(semesterDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !isHiddenOrTemplate(d.name))
      .map((d) => d.name)
      .sort((a, b) => a.localeCompare(b, 'zh-CN'));

    const semesterItems = [];
    for (const courseSlug of courseDirs) {
      const group = buildCourseSidebarGroup(
        path.join(semesterDir, courseSlug),
        `/study/${semester}/${courseSlug}`,
        ''
      );
      if (group) semesterItems.push(group);
    }

    if (semesterItems.length > 0) {
      courseGroups.push({
        text: formatSemesterLabel(semester),
        collapsed: false,
        items: semesterItems
      });
    }
  }

  if (courseGroups.length === 0) return [];

  return [
    {
      text: '学习资料',
      items: [{ text: '全部课程', link: '/study/' }]
    },
    ...courseGroups
  ];
}

function albumAnchorId(album, idx) {
  const raw = String(album?.id || album?.slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return raw ? `album-${raw}` : `album-${idx + 1}`;
}

function buildGallerySidebar() {
  const albumsPath = path.join(DOCS_DIR, 'gallery', 'albums.json');
  if (!fs.existsSync(albumsPath)) return [];

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(albumsPath, 'utf8'));
  } catch (err) {
    console.warn(`[sync-ddl] 读取 docs/gallery/albums.json 失败: ${err.message}`);
    return [];
  }

  const rawAlbums = Array.isArray(parsed?.albums) ? parsed.albums : [];
  const validAlbums = rawAlbums.filter(
    (album) =>
      album &&
      album.title &&
      typeof album.netdiskUrl === 'string' &&
      /^https?:\/\/\S+$/i.test(album.netdiskUrl.trim())
  );

  if (validAlbums.length === 0) return [];

  return [
    {
      text: '活动相册',
      items: [
        { text: '全部相册', link: '/gallery/' },
        ...validAlbums.map((album, idx) => ({
          text: String(album.title).trim(),
          link: `/gallery/#${albumAnchorId(album, idx)}`
        }))
      ]
    }
  ];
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

function formatCategoryOrCourse(item) {
  if (item.course || item.courseCode) {
    const title = item.courseCode && item.course
      ? `[${item.courseCode}] ${item.course}`
      : (item.course || item.courseCode);
    return [title, item.className, item.teacher].filter(Boolean).join(' · ');
  }
  return item.category || '其他';
}

function formatItemTitle(item) {
  const titleText = escapeCell(item.title);
  return item.repoPath ? `[${titleText}](${item.repoPath})` : titleText;
}

function renderReadmeTable(items) {
  const nowMs = Date.now();
  const upcoming = items.filter((item) => item.timestamp >= nowMs);
  const expired = items.filter((item) => item.timestamp < nowMs).slice(-5).reverse();

  const lines = [];
  if (upcoming.length > 0) {
    lines.push('| 截止时间 | 状态 | 分类 / 关联课程 | 类型 | 事项 | 备注/地点 |');
    lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
    for (const item of upcoming) {
      const noteParts = [item.location, item.note].filter(Boolean).join('；');
      lines.push(
        `| ${escapeCell(item.due)} | ${formatStatusBadge(item.timestamp, nowMs)} | ${escapeCell(formatCategoryOrCourse(item))} | ${escapeCell(item.type)} | ${formatItemTitle(item)} | ${escapeCell(noteParts)} |`
      );
    }
  } else {
    lines.push('暂无未过期的 DDL，欢迎前往在线 DDL 看板点击「+ 添加 DDL」补充！');
  }

  if (expired.length > 0) {
    lines.push('');
    lines.push('<details>');
    lines.push(`<summary>已过期 DDL（最近 ${expired.length} 条）</summary>`);
    lines.push('');
    lines.push('| 截止时间 | 分类 / 关联课程 | 类型 | 事项 | 备注/地点 |');
    lines.push('| :--- | :--- | :--- | :--- | :--- |');
    for (const item of expired) {
      const noteParts = [item.location, item.note].filter(Boolean).join('；');
      lines.push(
        `| ${escapeCell(item.due)} | ${escapeCell(formatCategoryOrCourse(item))} | ${escapeCell(item.type)} | ${formatItemTitle(item)} | ${escapeCell(noteParts)} |`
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

  const courseIndex = buildCourseIndex();
  fs.writeFileSync(
    path.join(DATA_DIR, 'course-index.json'),
    JSON.stringify({ generatedAt: new Date().toISOString(), items: courseIndex }, null, 2) + '\n',
    'utf8'
  );

  const items = buildDdlItems(courseIndex);
  const ddlPayload = {
    generatedAt: new Date().toISOString(),
    items
  };
  fs.writeFileSync(path.join(DATA_DIR, 'ddls.json'), JSON.stringify(ddlPayload, null, 2) + '\n', 'utf8');

  const sidebar = buildStudySidebar();
  fs.writeFileSync(path.join(DATA_DIR, 'study-sidebar.json'), JSON.stringify(sidebar, null, 2) + '\n', 'utf8');

  const gallerySidebar = buildGallerySidebar();
  fs.writeFileSync(path.join(DATA_DIR, 'gallery-sidebar.json'), JSON.stringify(gallerySidebar, null, 2) + '\n', 'utf8');

  updateReadme(items);
  console.log(
    `[sync-ddl] 同步完成：共 ${items.length} 条 DDL，${courseIndex.length} 条课程/教学班索引，${sidebar.length} 个学习侧边栏分组，${gallerySidebar.length} 个相册侧边栏分组。`
  );
}

main();
