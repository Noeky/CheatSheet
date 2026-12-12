# 班级共享资料库（CheatSheet）

> 面向班级同学的共享学习资料库与信息中心：集中整理 **学习资料（按课程与教学班分班维护 DDL）**、**重要通知**、**班级图片** 与 **意见建议**。

- 🌐 **在线站点（推荐直接浏览与搜索）**：[https://noeky.github.io/CheatSheet/](https://noeky.github.io/CheatSheet/)
- 📅 **全班 DDL 看板**：[在线查看与筛选各课程/教学班 DDL](https://noeky.github.io/CheatSheet/ddl)
- 🙋 **不会用 Git？免 Git 快速投稿**：[提交学习资料/DDL](https://github.com/Noeky/CheatSheet/issues/new?template=submit-material.yml) · [提交重要通知](https://github.com/Noeky/CheatSheet/issues/new?template=submit-notice.yml) · [提意见建议](https://github.com/Noeky/CheatSheet/issues/new?template=feedback.yml)

---

## 核心板块导航

| 板块 | 说明 | 仓库目录 | 网页入口 |
| :--- | :--- | :--- | :--- |
| 📚 **学习资料与分班 DDL** | 按学期与课程归档讲义、复习提纲、往年题，并按教学班/老师分别记录大作业与考试时间 | [`docs/study/`](docs/study/) | [学习资料](https://noeky.github.io/CheatSheet/study/) |
| 📢 **重要通知** | 班级事务、选课提醒、活动预告与脱敏后的院系通知汇总 | [`docs/notices/`](docs/notices/) | [重要通知](https://noeky.github.io/CheatSheet/notices/) |
| 📷 **班级图片** | 班级活动留念索引（压缩精选图与北大网盘原图分享链接） | [`docs/gallery/`](docs/gallery/) | [班级相册](https://noeky.github.io/CheatSheet/gallery/) |
| 💬 **意见建议** | 资料库改进建议、缺课许愿、Bug 反馈 | [`docs/feedback/`](docs/feedback/) | [意见建议](https://noeky.github.io/CheatSheet/feedback/) |
| 📖 **贡献指南** | 网页端 3 步上传、Issue 免 Git 投稿、Git PR 规范与网盘协作说明 | [`docs/guide/contributing.md`](docs/guide/contributing.md) | [贡献指南](https://noeky.github.io/CheatSheet/guide/contributing) |

---

## 📅 近期 DDL 汇总（自动同步）

以下表格由 [`scripts/sync-ddl.mjs`](scripts/sync-ddl.mjs) 自动扫描 `docs/study/**/classes/*.md` 的 YAML Frontmatter 生成，请勿手动编辑标记之间的内容。

<!-- DDL-START -->

暂无未过期的 DDL，欢迎通过 Pull Request 或 Issue 补充最新课程与教学班安排！

<!-- DDL-END -->

---

## ⚠️ 公开仓库隐私与大文件规范（必读）

本仓库为 **公开仓库（Public）**，任何互联网用户均可访问，请所有贡献者务必遵守以下约定：

1. **严禁上传个人隐私与敏感信息**
   - 不得上传学号、身份证号、手机号、家庭住址、个人成绩单、未打码的证件照片或包含隐私信息的群聊截图。
   - 转发院系/班级通知时，请删除个人联系方式、内部账号密码、具体投票/办事内部表格附件等敏感字段。
2. **大文件与原图请走「北大网盘」**
   - Git 仓库仅适合存放 Markdown 笔记、复习提纲、小型 PDF/PPT（建议单文件 **不超过 10 MB**）。
   - 课程录像、大型电子书、班级活动 **原图/视频** 请上传至北大网盘，再把共享链接（建议开启校内/密码访问）写入对应课程或相册的 Markdown 页面。
3. **班级图片发布规范**
   - 仅上传公开活动合影或经当事人同意的精选压缩图（建议单张控制在 1 MB 以内），或仅在仓库中放置活动简介与北大网盘加密分享链接。
4. **版权与学术诚信**
   - 仅分享允许同学间交流的学习笔记、复习整理及公开讲义；勿上传未授权传播的付费教材扫描件或违反课程规定的往期代码答案。

---

## 🤝 如何参与贡献

- **完全不会 Git / GitHub**：直接点击上方 **Issue 表单链接**，把资料网盘链接、DDL 时间或建议填进表单即可，由维护同学代为合入。
- **会用浏览器编辑**：在对应课程页面点击「在 GitHub 上编辑此页」，或参考 [零基础贡献指南](docs/guide/contributing.md) 在网页端 3 步发起 Pull Request。
- **本地开发与预览**：
  ```bash
  npm install
  npm run docs:dev
  ```
