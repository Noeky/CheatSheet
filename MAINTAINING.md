# 维护者手册（Maintaining Guide）

本文件面向仓库维护者（班长及协助维护的同学），普通同学只需在网站首页或「学习资料」直接通过 Issue 表单投稿即可，无需了解本手册中的目录规范与脚本细节。

---

## 1. 日常审核与自动入库流程

新建或重新打开 Issue 时，工作流会自动指派当前仓库的所有人和协作者，跳过机器人并保留已有负责人。每条 Issue 最多 10 名负责人，超出时按用户名顺序补足空位，并在运行记录中列出未能指派的成员。

如需为已打开的 Issue 补充分配，在 [Auto-assign Issue collaborators](https://github.com/Noeky/CheatSheet/actions/workflows/auto-assign.yml) 选择「Run workflow」，输入 Issue 编号即可。指派负责人不会自动批准投稿。

同学提交 [上传学习资料 Issue](https://github.com/Noeky/CheatSheet/issues/new?template=submit-material.yml) 后：

1. 检查提交内容是否包含隐私信息（学号、手机号、身份证号、未打码截图）或侵权整本教材。
2. 确认无误后，为该 Issue 添加 **`approved`** 标签。
3. GitHub Action（`.github/workflows/ingest-submission.yml`）会自动：
   - 解析 Issue 内容并生成/更新 `docs/study/<courseCode>/` 下的 Markdown；
   - 运行 `npm run sync`、`npm run check:publish`、`npm run docs:build`；
   - 提交推送到 `main`，重新部署 VitePress 网站，并在 Issue 下回复在线链接后自动关闭 Issue。

---

单独占一行的 Markdown 文件链接会在入库时转为附件卡片。文件仍由原站点托管，预览与下载权限由原站点决定。

GitHub PDF 附件的「预览」通过 Worker 流式读取，「下载」仍使用原链接。构建会从已发布课程页的 PDF 卡片生成 `pdf-index.json`，Worker 只读取清单中的附件，内存缓存 60 秒。移除卡片并重新部署后，清单更新可能有缓存延迟，原附件需另行删除。

预览限制为 25 MiB。每个 Cloudflare 边缘节点按分钟限制单个 IP 120 次请求，其中整文件、开放结束位置或超过 1 MiB 的读取最多 15 次，所有用户合计最多 300 次。浏览器禁用来源信息时请直接下载。限流参数在 `worker/wrangler.toml`，修改后需重新部署 Worker。

新课程与教学班页面使用 `<CourseHeader />`。同步脚本读取各页面的课程编号、教师和教学班，自动生成课程切换标签。无需另外维护教学班链接。网站投稿入口会复用已有课程资料和日程中的教师与班号，新增组合在审核入库或日程成功保存后可用。

审核时请检查投稿人是否有权公开分享、署名和来源是否完整。遇到撤下申请时，分别核对站点、Issue 附件及网盘分享权限，参阅[资料使用与版权说明](docs/rights.md)。

## 2. 以课程编号（`courseCode`）为核心的解耦架构

- **课程唯一标识（`courseCode`）**：
  - 同一门课的不同任课教师共用教务系统的 **课程编号**（如 `04830050`），仓库内统一按 `docs/study/<courseCode>/` 目录存放（亦向后兼容旧版 `docs/study/<semester>/<course>/`）。
  - 同学可在「学习资料」页通过 `+ 添加课程` 直接登记课程编号与名称（存入 Worker KV），或在上传学习资料 Issue 中填写课程编号自动归档。
- **独立 DDL 数据源**：
  - 静态 DDL 存放在根目录 [`data/ddls.json`](data/ddls.json)，在线添加的 DDL 存放在 Cloudflare Worker KV，两者均与课程目录解耦，既可以记录课程大作业/考试，也可以记录班级事务、学业教务、活动报名等非课程 DDL。
  - 若某条 DDL 的 `category` 为 `课程` 并填写了 `courseCode`（或 `course`）及可选 `className`、`teacher`，`scripts/sync-ddl.mjs` 生成的 `course-index.json` 与前端组件 `DdlDashboard.vue` 会自动优先按 `courseCode` 把它关联到对应的课程资料或教学班页面；同时保留对 `classes/*.md` 中历史 `ddls` 字段的向后兼容。

```text
data/
└── ddls.json                       # 独立 DDL 静态数据源（支持课程与非课程 DDL）
docs/
├── study/
│   ├── _template/                  # 课程与教学班模板（不参与网站构建）
│   └── <courseCode>/               # 以北大课程编号命名的课程目录（如 04830050）
│       ├── index.md                # 课程公共资料
│       ├── files/                  # 小型文件（建议 ≤ 10 MB）
│       └── classes/                # 各教学班/教师页面
│           └── <class>.md
├── notices/                        # 重要通知（_template.md 不参与构建）
└── gallery/
    └── albums.json                 # 北大网盘相册接口数据
```

### 课程与教学班 YAML Frontmatter 格式

```yaml
---
courseCode: "04830050"
course: 数据结构与算法
semester: 2026-fall
className: 01班
teacher: 张老师
---
```

> 同一门课的不同教学班，`courseCode` 与 `course` 字段需保持一致。

---

首页显示 `docs/notices/index.md` 中的第一条通知。发布时按日期倒序排列，沿用 `- [标题](./文件名) <span>分类　YYYY-MM-DD</span>` 的格式。

## 3. 班级相册接口（`docs/gallery/albums.json`）

班级活动照片统一托管在北大网盘。请先为网盘分享设置独立提取码。公开仓库的 `docs/gallery/albums.json` 只登记相册标题、唯一 ID 和公开说明。

```json
{
  "id": "frisbee",
  "title": "飞盘活动",
  "protected": true
}
```

将私有配置放在用户主目录的 `.cheatsheet/albums/frisbee.json`，文件名与相册 ID 一致。填写 `url`（北大网盘分享链接）、`code`（字符串形式的提取码）、`expiresAt`（含时区的到期时间，如 `2028-09-01T00:00:00+08:00`）。请勿将私有配置提交到仓库或 Issue。

在仓库根目录运行 `npm run album:sync -- frisbee`，通过已登录的 Wrangler 更新 Worker KV。修改私有配置后需重新运行，无需重建网站。访问时 Worker 验证班级或管理员口令，过期后停止返回链接和提取码。撤销分享还需在网盘关闭链接。

---

## 4. 公开仓库规范

- **隐私脱敏**：严禁提交学号、身份证号、手机号、个人住址、内部投票委托表格或未打码隐私截图。
- **文件体积**：单文件建议不超过 10 MB；大型课件、录播与活动原图统一上传至北大网盘并在仓库放链接。
- **模板参考**：[课程模板](docs/study/_template/index.md)、[教学班模板](docs/study/_template/class-template.md)、[通知模板](docs/notices/_template.md)。

---

## 5. 本地开发命令

```bash
npm install
npm test               # 在临时目录和内存 KV 中验证投稿、课程与 DDL
npm run sync           # 扫描 DDL、生成课程索引与站点日程数据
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
npx wrangler kv namespace create CLASS_KV
```

将命令行输出的 `id` 填入 `worker/wrangler.toml` 中取消注释的 `[[kv_namespaces]]` 段落。

### 第二步：设置班级口令与管理员口令

```bash
npx wrangler secret put CLASS_PASSCODE   # 发给班级同学填写的口令（防路人滥添）
npx wrangler secret put ADMIN_PASSCODE   # 维护者管理课程的口令
# 可选：自定义拦截词（逗号分隔）
# npx wrangler secret put BLOCKED_WORDS
```

### 第三步：部署 Worker

```bash
npx wrangler deploy
```

部署后会获得一个类似 `https://pku-class-api.<你的子域>.workers.dev` 的地址。

### 第四步：绑定到前端站点

编辑 `docs/.vitepress/theme/class-api.json`：

```json
{
  "apiBaseUrl": "https://pku-class-api.<你的子域>.workers.dev"
}
```

提交推送后即可生效。

### 维护者接口与删改命令

在 DDL 看板登录后，班级成员和管理员均可编辑、删除所有在线日程。游客只能查看。课程登记的编辑、删除仍限管理员。

日程接口为 `/api/ddls/:id`，课程接口为 `/api/courses/:courseCode`。使用 `PUT` 修改，使用 `DELETE` 删除。网站通过 `/api/session` 登录并携带会话凭证。维护者也可使用以下命令删除条目。

```bash
# 删除 DDL（先查询 GET /api/ddls 获取 id）
curl -X DELETE "https://pku-class-api.<你的子域>.workers.dev/api/ddls/<DDL_ID>" \
  -H "X-Admin-Passcode: <你的ADMIN_PASSCODE>"

# 删除课程
curl -X DELETE "https://pku-class-api.<你的子域>.workers.dev/api/courses/<COURSE_CODE>" \
  -H "X-Admin-Passcode: <你的ADMIN_PASSCODE>"
```
