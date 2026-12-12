import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const DOCS_DIR = path.join(ROOT_DIR, 'docs');

const FORBIDDEN_TOKENS = [
  'test测试',
  'class-test--test',
  '待补充',
  '（示例）',
  '示例课程',
  '示例相册',
  'example-dsa',
  'PLACEHOLDER'
];

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function collectPublishedFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === '.vitepress' || entry.name === '_template' || entry.name === '_template.md') {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectPublishedFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      results.push(fullPath);
    }
  }
  return results;
}

function main() {
  const filesToCheck = [
    ...collectPublishedFiles(DOCS_DIR),
    path.join(DOCS_DIR, 'gallery', 'albums.json'),
    path.join(ROOT_DIR, 'data', 'ddls.json'),
    path.join(ROOT_DIR, 'README.md')
  ].filter((p) => fs.existsSync(p));

  const violations = [];

  for (const filePath of filesToCheck) {
    const content = fs.readFileSync(filePath, 'utf8');
    const lines = content.split(/\r?\n/);
    lines.forEach((line, index) => {
      for (const token of FORBIDDEN_TOKENS) {
        if (line.includes(token)) {
          violations.push({
            file: toPosix(path.relative(ROOT_DIR, filePath)),
            line: index + 1,
            token,
            snippet: line.trim()
          });
        }
      }
    });
  }

  if (violations.length > 0) {
    console.error(`[check-publish] 发现 ${violations.length} 处未清理的占位符，请清理后再发布：`);
    for (const v of violations) {
      console.error(`  - ${v.file}:${v.line} 包含 "${v.token}" -> ${v.snippet}`);
    }
    process.exit(1);
  }

  console.log(`[check-publish] 检查通过：共扫描 ${filesToCheck.length} 个发布文件，未发现占位符。`);
}

main();
