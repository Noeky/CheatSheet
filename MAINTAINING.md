# 维护者手册（Maintaining Guide）

本文件面向仓库维护者（班长及协助维护的同学），普通同学只需在网站首页或「学习资料」直接通过 Issue 表单投稿即可，无需了解本手册中的目录规范与脚本细节。

---

## 1. 日常审核与自动入库流程

同学提交 [学习资料 / DDL 投稿 Issue](https://github.com/Noeky/CheatSheet/issues/new?template=submit-material.yml) 后：

1. 检查提交内容是否包含隐私信息（学号、手机号、身份证号、未打码截图）或侵权整本教材。
2. 确认无误后，为该 Issue 添加 **`approved`** 标签。
3. GitHub Action（`.github/workflows/ingest-submission.yml`）会自动：
   - 解析 Issue 内容并生成/更新 `docs/study/<学期>/<课程>/` 下的 Markdown 与 DDL；
   - 运行 `npm run sync`、`npm run check:publish`、`npm run docs:build`；
   - 提交推送到 `main`，重新部署 VitePress 网站，并在 Issue 下回复在线链接后自动关闭 Issue。

---

## 2. 目录结构与手动维护规范

```text
docs/
├── study/
│   ├── _template/                  # 课程与教学班模板（不参与网站构建）
│   └── <semester>/                 # 学期目录，如 2026-fall
│       └── <course-slug>/          # 课程目录，如 linear-algebra
│           ├── index.md            # 课程公共资料
│           ├── files/              # 小型文件（建议 ≤ 10 MB）
│           └── classes/            # 各教学班页面（DDL 自动汇总）
│               └── <class>.md
├── notices/                        # 重要通知（_template.md 不参与构建）
└── gallery/
    └── albums.json                 # 北大网盘相册接口数据
```

### 教学班 YAML Frontmatter 格式

```yaml
---
course: 线性代数
semester: 2026-fall
className: 01班
teacher: 王老师
schedule: 周一 1-2 节、周三 1-2 节
ddls:
  - title: 期中大作业
    type: 大作业        # 可选：大作业 / 考试 / 平时作业 / 实验 / 其他
    due: "2026-12-28 23:59"   # 北京时间 YYYY-MM-DD 或 YYYY-MM-DD HH:mm
    location: 教学网提交
    note: 提交 PDF 报告
---
```

> 同一门课的不同教学班，`course` 字段需保持完全一致。

---

## 3. 班级相册接口（`docs/gallery/albums.json`）

班级活动照片统一托管在北大网盘。审核相册登记请求后，向 `docs/gallery/albums.json` 的 `albums` 数组追加对象即可：

```json
{
  "title": "2026 秋季班级飞盘活动",
  "date": "2026-11",
  "location": "校内操场",
  "description": "活动合影与精彩瞬间原图打包归档。",
  "tags": ["体育活动", "合影"],
  "accessNote": "校内网盘访问，提取码见班级群公告",
  "netdiskUrl": "https://disk.pku.edu.cn/..."
}
```

> 请勿在公开仓库明文填写网盘提取码。

---

## 4. 公开仓库规范

- **隐私脱敏**：严禁提交学号、身份证号、手机号、个人住址、内部投票委托表格或未打码隐私截图。
- **文件体积**：单文件建议不超过 10 MB；大型课件、录播与活动原图统一上传至北大网盘并在仓库放链接。
- **模板参考**：[课程模板](docs/study/_template/index.md)、[教学班模板](docs/study/_template/class-template.md)、[通知模板](docs/notices/_template.md)。

---

## 5. 本地开发命令

```bash
npm install
npm run sync           # 扫描 DDL、生成侧边栏与 README 汇总表
npm run check:publish  # 检查正式页面是否残留占位符
npm run docs:dev       # 本地预览站点
npm run docs:build     # 构建生产静态页面
```

---

## 6. 启用 DDL 在线添加接口（Cloudflare Workers，免费）

为了让同学不走 PR/Issue 就能在网站 `/ddl` 页面直接点击 **「+ 添加 DDL」** 提交并秒级同步，仓库自带了极简的 Cloudflare Workers 后端（位于 `worker/` 目录）。按以下 4 步即可免费部署启用：

### 第一步：创建 KV 存储并配置 `wrangler.toml`

```bash
cd worker
npx wrangler login
npx wrangler kv namespace create DDL_KV
```

将命令行输出的 `id` 填入 `worker/wrangler.toml` 中取消注释的 `[[kv_namespaces]]` 段落。

### 第二步：设置班级口令与管理员口令

```bash
npx wrangler secret put CLASS_PASSCODE   # 发给班级同学填写的口令（防路人滥添）
npx wrangler secret put ADMIN_PASSCODE   # 维护者删除误填 DDL 的口令
# 可选：自定义拦截词（逗号分隔）
# npx wrangler secret put BLOCKED_WORDS
```

### 第三步：部署 Worker

```bash
npx wrangler deploy
```

部署后会获得一个类似 `https://pku-class-ddl-api.<你的子域>.workers.dev` 的地址。

### 第四步：绑定到前端站点

编辑 `docs/.vitepress/theme/ddl-api.json`：

```json
{
  "apiBaseUrl": "https://pku-class-ddl-api.<你的子域>.workers.dev"
}
```

提交推送后即可生效。

### 维护者删除误填或违规 DDL

如需删除某条通过接口添加的 DDL，先查询 `/api/ddls` 找到该条目的 `id`，再执行：

```bash
curl -X DELETE "https://pku-class-ddl-api.<你的子域>.workers.dev/api/ddls/<DDL_ID>" \
  -H "X-Admin-Passcode: <你的ADMIN_PASSCODE>"
```
