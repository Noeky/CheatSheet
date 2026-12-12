# 📅 课程与教学班 DDL 看板

这里自动汇总了 `docs/study/` 下所有课程与教学班的作业、实验和考试时间。同一门课程如果由多位老师开课，可以在下方按 **教学班 / 教师** 单独筛选自己的班次。

<DdlDashboard />

---

## 如何新增或更新自己教学班的 DDL？

1. 找到对应课程目录下的 `classes/<教师拼音-班号>.md`（如果没有你的教学班，可以复制 [教学班模板](https://github.com/Noeky/CheatSheet/blob/main/docs/study/_template/class-template.md) 新建一个文件）。
2. 在文件顶部的 YAML Frontmatter 中更新 `ddls` 列表。
3. 合并到 `main` 分支后，网站看板与根目录 `README.md` 会自动同步更新。

> 不会用 Git？也可以直接填写 [免 Git 资料/DDL 投稿表单](https://github.com/Noeky/CheatSheet/issues/new?template=submit-material.yml)，由维护同学代为更新！
