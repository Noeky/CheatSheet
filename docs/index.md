---
layout: home

hero:
  name: 班级共享资料库
  text: 学习资料 · 分班 DDL · 通知与相册
  tagline: 北大课程一课多班的作业/考试时间、复习资料、重要通知与班级记忆，一处汇总、全文可搜。
  actions:
    - theme: brand
      text: 浏览学习资料
      link: /study/
    - theme: alt
      text: 查看全部 DDL
      link: /ddl
    - theme: alt
      text: 零基础上传资料
      link: /guide/contributing

features:
  - icon: 📚
    title: 学习资料（按课程与教学班）
    details: 同一门课不同老师、不同教学班分开记录讲义、复习重点、大作业截止时间与考试安排。
    link: /study/
    linkText: 进入学习资料
  - icon: ⏰
    title: 交互式 DDL 看板
    details: 自动汇总所有教学班的作业、实验与考试时间，支持按课程、老师和类型筛选与倒计时提醒。
    link: /ddl
    linkText: 打开 DDL 看板
  - icon: 📢
    title: 重要通知
    details: 汇总班级重要日程、学业提醒与活动通知（公开仓库版本已作隐私脱敏处理）。
    link: /notices/
    linkText: 查看重要通知
  - icon: 📷
    title: 班级相册
    details: 留存飞盘等班级活动精彩瞬间与北大网盘原图入口，兼具浏览便利与隐私保护。
    link: /gallery/
    linkText: 浏览班级相册
  - icon: 💬
    title: 意见建议与免 Git 投稿
    details: 不会 Git 也能参与：通过 GitHub Issue 表单即可反馈建议、补充 DDL 或分享网盘资料。
    link: /feedback/
    linkText: 提交意见建议
  - icon: ☁️
    title: GitHub + 北大网盘协同
    details: 文字笔记、DDL 与索引放 GitHub 实现版本管理与搜索；大文件与高清原图存北大网盘避免仓库膨胀。
    link: /guide/contributing
    linkText: 阅读协作规范
---

<div class="ddl-home-section">
  <div class="ddl-home-header">
    <h2>📅 近期即将截止（Top 6）</h2>
    <a href="./ddl">查看完整 DDL 看板与筛选 →</a>
  </div>
  <DdlDashboard :compact="true" />
</div>
