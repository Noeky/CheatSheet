import { formatAttachments, normalizeImages } from './attachments.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';

const ROOT_DIR = process.cwd();
const STUDY_DIR = path.join(ROOT_DIR, 'docs', 'study');
const SITE_BASE_URL = 'https://noeky.github.io/CheatSheet';
const COURSE_CODE_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{2,23}$/;

const KNOWN_LABELS = {
  course_code: '课程编号',
  course: '课程名称',
  semester: '学期标识（选填）',
  semester_legacy: '学期标识',
  course_slug: '课程目录名（英文或拼音，选填）',
  class_name: '教学班（选填，公共资料可留空）',
  teacher: '任课教师（选填，公共资料可留空）',
  signature: '署名（选填，留空则匿名展示）',
  materials: '学习资料（必填）',
  ddl_title: 'DDL 事项名称（无 DDL 可留空）',
  ddl_type: 'DDL 类型',
  ddl_due: 'DDL 截止时间（格式 YYYY-MM-DD HH:mm 或 YYYY-MM-DD）',
  ddl_note: 'DDL 地点或备注（选填）',
  checks: '公开仓库规范自检'
};

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function getBeijingDateString() {
  const offset = 8 * 60 * 60 * 1000;
  const d = new Date(Date.now() + offset);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shortHash(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 8);
}

function sanitizeAsciiSlug(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function normalizeCourseCode(raw) {
  const cleaned = String(raw || '').trim().toUpperCase();
  if (!cleaned) return '';
  if (!COURSE_CODE_RE.test(cleaned)) {
    throw new Error(`课程编号格式无效："${raw}"，需为 3-24 位字母、数字、下划线或连字符（如 04830050）`);
  }
  return cleaned;
}

function loadInput() {
  const fileFlagIdx = process.argv.indexOf('--file');
  if (fileFlagIdx !== -1) {
    const filePath = process.argv[fileFlagIdx + 1];
    if (!filePath) {
      throw new Error('缺少 --file 参数路径');
    }
    const raw = fs.readFileSync(path.resolve(ROOT_DIR, filePath), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      number: String(parsed.number || '0'),
      title: String(parsed.title || ''),
      author: String(parsed.author || 'unknown'),
      body: String(parsed.body || '')
    };
  }

  return {
    number: String(process.env.ISSUE_NUMBER || '0'),
    title: String(process.env.ISSUE_TITLE || ''),
    author: String(process.env.ISSUE_AUTHOR || 'unknown'),
    body: String(process.env.ISSUE_BODY || '')
  };
}

function parseIssueForm(body) {
  const labelToKey = new Map(Object.entries(KNOWN_LABELS).map(([k, v]) => [v, k]));
  // The shorter labels follow the materials field in the current Issue form.
  labelToKey.set('任课教师', 'teacher');
  labelToKey.set('教学班', 'class_name');
  labelToKey.set('学期', 'semester');
  labelToKey.set('署名', 'signature');
  labelToKey.set('学习资料（可直接拖拽文件上传，或粘贴北大网盘链接与笔记）', 'materials');
  const sections = {};
  const lines = String(body || '').split(/\r?\n/);

  let currentKey = null;
  let buffer = [];

  for (const line of lines) {
    const headingMatch = /^###\s+(.+?)\s*$/.exec(line);
    if (headingMatch && labelToKey.has(headingMatch[1])) {
      if (currentKey) {
        sections[currentKey] = buffer.join('\n').trim();
      }
      currentKey = labelToKey.get(headingMatch[1]);
      buffer = [];
      continue;
    }
    if (currentKey) {
      buffer.push(line);
    }
  }

  if (currentKey) {
    sections[currentKey] = buffer.join('\n').trim();
  }

  for (const key of Object.keys(sections)) {
    if (sections[key] === '_No response_') {
      sections[key] = '';
    }
  }

  return sections;
}

function validateDue(due) {
  const trimmed = String(due || '').trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}$/.test(trimmed)) {
    return trimmed.replace(/\s+/, ' ');
  }
  throw new Error(`DDL 截止时间格式无效："${trimmed}"，请使用 YYYY-MM-DD 或 YYYY-MM-DD HH:mm`);
}

function ensureCourseIndex({ courseCode, courseName, semester }) {
  const courseDir = path.join(STUDY_DIR, courseCode);
  fs.mkdirSync(courseDir, { recursive: true });
  const indexPath = path.join(courseDir, 'index.md');

  if (!fs.existsSync(indexPath)) {
    const frontmatter = {
      courseCode,
      course: courseName
    };
    if (semester) frontmatter.semester = semester;

    frontmatter.pageClass = 'course-page';
    frontmatter.title = courseName;
    fs.writeFileSync(indexPath, matter.stringify('\n<CourseHeader />\n\n## 学习资料与分享\n', frontmatter), 'utf8');
  } else {
    const parsed = matter(fs.readFileSync(indexPath, 'utf8'));
    if (parsed.data.course && parsed.data.course !== courseName) throw new Error('该编号对应的课程名称为 ' + parsed.data.course);
    let changed = false;
    if (!parsed.data.courseCode) {
      parsed.data.courseCode = courseCode;
      changed = true;
    }
    if (!parsed.data.course) {
      parsed.data.course = courseName;
      changed = true;
    }
    if (changed) {
      fs.writeFileSync(indexPath, matter.stringify(parsed.content, parsed.data), 'utf8');
    }
  }

  return indexPath;
}

function resolveClassFile({ courseDir, className, teacher }) {
  const classesDir = path.join(courseDir, 'classes');
  fs.mkdirSync(classesDir, { recursive: true });

  const files = fs
    .readdirSync(classesDir, { withFileTypes: true })
    .filter((f) => f.isFile() && f.name.endsWith('.md') && !f.name.startsWith('_'));

  for (const f of files) {
    const filePath = path.join(classesDir, f.name);
    try {
      const parsed = matter(fs.readFileSync(filePath, 'utf8'));
      const existingClass = String(parsed.data?.className || '').trim();
      const existingTeacher = String(parsed.data?.teacher || '').trim();
      if (existingClass === className && existingTeacher === teacher) {
        return {
          classSlug: f.name.replace(/\.md$/, ''),
          classPath: filePath
        };
      }
    } catch {
      // ignore
    }
  }

  const asciiPart = sanitizeAsciiSlug(`${teacher}-${className}`);
  const classSlug = ['class', asciiPart.slice(0, 48), shortHash(JSON.stringify([className, teacher]))].filter(Boolean).join('-');
  return {
    classSlug,
    classPath: path.join(classesDir, `${classSlug}.md`)
  };
}

function appendUnderHeading(markdownBody, heading, entryBlock) {
  const lines = markdownBody.split(/\r?\n/);
  const headingIdx = lines.findIndex((line) => line.trim() === heading);

  if (headingIdx === -1) {
    const trimmed = markdownBody.trimEnd();
    return `${trimmed}\n\n${heading}\n\n${entryBlock}\n`;
  }

  const insertIdx = headingIdx + 1;

  const before = lines.slice(0, insertIdx).join('\n').trimEnd();
  const after = lines.slice(insertIdx).join('\n').trimStart();
  return after ? `${before}\n\n${entryBlock}\n\n${after}\n` : `${before}\n\n${entryBlock}\n`;
}

function formatMaterialEntry({ signature, materials }) {
  const dateStr = getBeijingDateString();
  const cleanSig = String(signature || '').replace(/\r?\n/g, ' ').trim();
  const heading = cleanSig
    ? `### ${dateStr} · 由 ${cleanSig} 分享`
    : `### ${dateStr} · 匿名分享`;
  return [
    heading,
    '',
    '<div class="material">', '', formatAttachments(materials.trim()), '', '</div>'
  ].join('\n');
}

function writeGitHubOutput(outputs) {
  const outputFile = process.env.GITHUB_OUTPUT;
  if (!outputFile) return;
  const lines = [];
  for (const [key, value] of Object.entries(outputs)) {
    const str = String(value ?? '');
    if (str.includes('\n')) {
      const delimiter = `EOF_${crypto.randomBytes(6).toString('hex')}`;
      lines.push(`${key}<<${delimiter}`, str, delimiter);
    } else {
      lines.push(`${key}=${str}`);
    }
  }
  fs.appendFileSync(outputFile, lines.join('\n') + '\n', 'utf8');
}

function main() {
  const issue = loadInput();
  const fields = parseIssueForm(issue.body);
  const raw = fields.materials || '';
  let materialError = '';
  if (/<!--\s*Failed to upload\b/i.test(raw)) {
    materialError = '附件上传失败。请编辑原帖，删除上传失败提示，重新上传附件或粘贴网盘链接，并在预览中确认链接可见。';
  } else if (!raw.replace(/<!--[\s\S]*?-->/g, '').replace(/[\s\u200b-\u200d\ufeff]/g, '')) {
    materialError = '学习资料为必填项。请编辑原帖，补充至少一个附件、网盘链接或文字笔记。';
  }
  if (materialError) {
    if (!process.env.GITHUB_OUTPUT) throw new Error(materialError);
    writeGitHubOutput({ material_error: materialError });
    console.warn(materialError);
    return;
  }
  fields.materials = normalizeImages(fields.materials || '');
  for (const [key, value] of Object.entries(fields)) {
    if (key === 'checks') continue;
    if (key !== 'materials' && /[\r\n]/.test(value)) throw new Error('单行字段含换行：' + key);
    if (/<\/?[a-z!][^>]*>|\{\{|^\s*:::/im.test(value)) throw new Error('投稿请使用普通 Markdown，不支持 HTML、模板表达式或自定义容器');
  }

  const courseCode = normalizeCourseCode(fields.course_code);
  if (!courseCode) {
    throw new Error('课程编号不能为空');
  }

  const courseName = String(fields.course || '').trim();
  if (!courseName) {
    throw new Error('课程名称不能为空');
  }

  const rawSemester = fields.semester || fields.semester_legacy || '';
  const semester = rawSemester ? sanitizeAsciiSlug(rawSemester) : '';

  const materials = String(fields.materials || '').trim();
  const ddlTitle = String(fields.ddl_title || '').trim();
  const ddlTypeRaw = String(fields.ddl_type || '').trim();
  const ddlDue = validateDue(fields.ddl_due);
  const ddlNote = String(fields.ddl_note || '').trim();

  if (ddlTitle && !ddlDue) {
    throw new Error('填写了 DDL 事项名称，但缺少 DDL 截止时间');
  }
  if (ddlDue && !ddlTitle) {
    throw new Error('填写了 DDL 截止时间，但缺少 DDL 事项名称');
  }

  const hasDdl = Boolean(ddlTitle && ddlDue);

  let className = String(fields.class_name || '').trim();
  const teacher = String(fields.teacher || '').trim();
  const signature = String(fields.signature || '').trim();
  const isClassScoped = Boolean(className || teacher || hasDdl);
  if (isClassScoped && !className && !teacher) {
    className = '公共/统一要求';
  }

  const indexPath = ensureCourseIndex({ courseCode, courseName, semester });
  const courseDir = path.dirname(indexPath);

  let targetFilePath = indexPath;
  let pagePath = `/study/${courseCode}/`;
  const actions = [];

  if (isClassScoped) {
    const { classSlug, classPath } = resolveClassFile({ courseDir, className, teacher });
    const classLabel = [teacher, className].filter(Boolean).join(' · ') || '教学班';

    let parsed;
    if (fs.existsSync(classPath)) {
      parsed = matter(fs.readFileSync(classPath, 'utf8'));
    } else {
      const fm = {
        courseCode,
        course: courseName,
        className,
        teacher,
        pageClass: 'course-page',
        title: courseName + ' · ' + classLabel,
        ddls: []
      };
      if (semester) fm.semester = semester;

      parsed = {
        data: fm,
        content: '\n<CourseHeader />\n\n## 本班资料与笔记\n'
      };
      actions.push(`新建教学班页面（${classLabel}）`);
    }

    const data = parsed.data || {};
    data.courseCode = data.courseCode || courseCode;
    data.course = data.course || courseName;
    if (semester && !data.semester) data.semester = semester;
    if (className && !data.className) data.className = className;
    if (teacher && !data.teacher) data.teacher = teacher;
    if (!Array.isArray(data.ddls)) data.ddls = [];

    if (hasDdl) {
      const ddlType = ddlTypeRaw && ddlTypeRaw !== '无' ? ddlTypeRaw : '其他';
      const duplicate = data.ddls.some(
        (d) => d && String(d.title).trim() === ddlTitle && String(d.due).trim() === ddlDue
      );
      if (!duplicate) {
        const entry = {
          title: ddlTitle,
          type: ddlType,
          due: ddlDue
        };
        if (ddlNote) entry.note = ddlNote;
        data.ddls.push(entry);
        actions.push(`新增 DDL：${ddlTitle}（${ddlDue}）`);
      }
    }

    let nextBody = parsed.content;
    if (materials) {
      const block = formatMaterialEntry({
        signature,
        materials
      });
      nextBody = appendUnderHeading(nextBody, '## 本班资料与笔记', block);
      actions.push('追加本班学习资料');
    }

    fs.writeFileSync(classPath, matter.stringify(nextBody, data), 'utf8');
    targetFilePath = classPath;
    pagePath = `/study/${courseCode}/classes/${classSlug}`;
  } else {
    const parsed = matter(fs.readFileSync(indexPath, 'utf8'));
    const block = formatMaterialEntry({
      signature,
      materials
    });
    const nextBody = appendUnderHeading(parsed.content, '## 学习资料与分享', block);
    fs.writeFileSync(indexPath, matter.stringify(nextBody, parsed.data), 'utf8');
    actions.push('追加课程公共学习资料');
  }

  const pageUrl = `${SITE_BASE_URL}${pagePath}`;
  const repoFile = toPosix(path.relative(ROOT_DIR, targetFilePath));
  const summary = {
    issueNumber: issue.number,
    courseCode,
    course: courseName,
    semester,
    repoFile,
    pageUrl,
    actions
  };

  writeGitHubOutput({
    page_url: pageUrl,
    repo_file: repoFile,
    changed_summary: actions.join('；')
  });

  console.log('[ingest-issue] 处理成功：');
  console.log(JSON.stringify(summary, null, 2));
}

main();
