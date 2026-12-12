---
layout: home

hero:
  name: 班级共享资料库
  tagline: 北京大学工学院2024级2班
  actions:
    - theme: brand
      text: 浏览学习资料
      link: /study/
    - theme: alt
      text: 上传学习资料
      link: https://github.com/Noeky/CheatSheet/issues/new?template=submit-material.yml
    - theme: alt
      text: 添加 DDL
      link: /ddl?add=1

features:
  - icon: 📚
    title: 学习资料
    details: 按课程与教学班整理讲义、复习笔记、往年题和考试/大作业时间。
    link: /study/
    linkText: 进入资料
  - icon: 📢
    title: 重要通知
    details: 集中查看班级事务、日程安排与学业提醒。
    link: /notices/
    linkText: 查看通知
  - icon: 📷
    title: 班级相册
    details: 班级活动照片托管在北大网盘，点击即可直达查看。
    link: /gallery/
    linkText: 打开相册
  - icon: 💬
    title: 意见建议
    details: 有什么想法、想找某门课资料或发现错误，直接在线留言即可。
    link: /feedback/
    linkText: 去反馈
---

<div class="ddl-home-section">
  <div class="ddl-home-inner">
    <div class="ddl-home-header">
      <h2>📅 近期 DDL</h2>
      <a class="ddl-home-more" href="./ddl">查看全部 →</a>
    </div>
    <DdlDashboard :compact="true" />
  </div>
</div>
