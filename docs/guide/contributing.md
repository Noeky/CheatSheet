# 📖 零基础贡献指南

为了让每一位同学都能轻松参与共建，本资料库支持 **三种不同门槛的参与方式**——无论你完全不懂 Git，还是习惯本地命令行开发，都可以顺畅投稿。

---

## 方式一：完全不会 Git —— 用 Issue 表单免 Git 投稿（最推荐新手）

1. 打开仓库的 [新建 Issue 页面](https://github.com/Noeky/CheatSheet/issues/new/choose)。
2. 根据需要选择对应模板：
   - **学习资料 / 网盘链接 / DDL 更新**：填写课程名、任课教师/教学班、截止时间或网盘链接。
   - **重要通知投稿**：填写脱敏后的通知内容。
   - **意见建议**：提出改进建议或课程资料许愿。
3. 点击 **Submit new issue**，维护同学看到后会帮你合入仓库并更新网站。

---

## 方式二：不用装软件 —— GitHub 网页端 3 步修改/上传

适合修改现有页面（如补充某个教学班的 DDL、更新网盘链接）或上传单个小文件（≤ 10 MB）：

1. **编辑已有页面**：在本网站任意页面底部点击 **「在 GitHub 上编辑此页」**（或直接在 GitHub 仓库打开对应 `.md` 文件点击右上角铅笔图标 ✏️）。
2. **上传新文件**：在 GitHub 打开目标目录（例如 `docs/study/<学期>/<课程目录>/files/`），点击右上角 **Add file → Upload files**（或 **Create new file** 新建 `.md`）。
3. **发起 Pull Request（PR）**：在页面底部填写简短修改说明，选择 **Create a new branch for this commit and start a pull request**，点击提交即可等待合入。

---

## 方式三：熟悉 Git —— 本地开发与 Pull Request

```bash
# 1. Fork 并克隆仓库
git clone https://github.com/<你的用户名>/CheatSheet.git
cd CheatSheet

# 2. 安装依赖并本地启动预览（会自动同步 DDL 数据）
npm install
npm run docs:dev

# 3. 修改文件后本地检查无占位符并验证构建是否通过
npm run check:publish
npm run docs:build

# 4. 提交并推送分支，在 GitHub 发起 Pull Request
```

---

## 如何新增一门课程与教学班 DDL？

北大同一门课常由多位老师在不同时间开设，请按以下结构组织：

1. 在 `docs/study/<学期>/` 下新建课程目录（如 `2026-fall/linear-algebra/`，建议使用英文或拼音简写）。
2. 复制 [课程模板](https://github.com/Noeky/CheatSheet/blob/main/docs/study/_template/index.md) 为该目录下的 `index.md`，填写课程公共信息与网盘链接。
3. 在课程目录下新建 `classes/` 文件夹，复制 [教学班模板](https://github.com/Noeky/CheatSheet/blob/main/docs/study/_template/class-template.md) 为 `classes/<老师拼音-班号>.md`（例如 `wang-01.md`）。
4. 按如下格式填写顶部的 YAML Frontmatter，`ddls` 会自动被脚本汇总到 **DDL 看板** 与 **README.md**：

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
    due: "2026-12-28 23:59"   # 支持 YYYY-MM-DD 或 YYYY-MM-DD HH:mm（北京时间）
    location: 教学网提交
    note: 提交 PDF 报告
---
```

> [!WARNING] 注意事项
> - 同一门课的不同教学班，`course` 字段请保持完全一致，这样看板里才能归在同一门课下筛选。
> - `due` 时间请尽量使用英文双引号包裹（如 `"2026-12-28 23:59"`），确保包含时分时格式解析准确。

---

## 如何添加班级相册（北大网盘接口）？

班级照片统一存放在 **北大网盘**，在 [`docs/gallery/albums.json`](https://github.com/Noeky/CheatSheet/blob/main/docs/gallery/albums.json) 的 `albums` 数组中添加一条 JSON 对象即可自动渲染到 [班级相册](/gallery/) 页面：

```json
{
  "title": "活动名称",
  "date": "2026-12",
  "location": "活动地点",
  "description": "活动简介",
  "tags": ["班级活动"],
  "accessNote": "校内网盘访问，提取码见班级群公告",
  "netdiskUrl": "https://disk.pku.edu.cn/..."
}
```

---

## 公开仓库隐私与北大网盘规范（必读）

- **隐私脱敏**：本仓库为 **Public 公开仓库**。切勿提交学号、身份证号、手机号、未打码群聊截图、个人表格或私密联系方式。
- **文件大小控制**：Git 仓库仅存放文本笔记与 ≤ 10 MB 的小型资料；课程录像、大型电子书、活动高清原图请统一上传至 **北大网盘**，只在仓库页面中放置共享链接。
- **发布前无占位符**：所有正式合并到发布的页面不得残留未填写完成的占位文字或临时示例链接，可用 `npm run check:publish` 自检。
- **学术诚信**：严禁上传违反课程规定的未截止作业源码或未经授权传播的版权教材扫描件。
