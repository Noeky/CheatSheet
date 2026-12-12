<script setup lang="ts">
import { withBase } from 'vitepress'
import Icon from './Icon.vue'
import Campus from './Campus.vue'
const links = [
  ['study', 'book', '学习资料', '课程与教学班'],
  ['notices', 'bell', '重要通知', '班级事务与安排'],
  ['gallery', 'image', '班级相册', '活动照片与原图'],
  ['feedback', 'chat', '意见建议', '资料求助与反馈']
] as const
</script>

<template>
  <main class="portal">
    <section class="cover">
      <Campus />
      <div class="cover-text">
        <div class="school">北京大学 · 工学院</div>
        <h1>班级共享资料库</h1>
        <div class="year">2024 级 2 班</div>
        <div class="cover-actions">
          <a class="solid" :href="withBase('/upload')"><Icon name="upload" />上传资料</a>
          <a class="outline-btn" :href="withBase('/ddl?add=1')">＋ 添加 DDL</a>
        </div>
      </div>
    </section>
    <nav class="shortcuts" aria-label="常用入口">
      <a v-for="[path, icon, title, hint] in links" :key="path" :href="withBase('/'+path+'/')">
        <span class="symbol"><Icon :name="icon"/></span>
        <span>{{ title }}<small>{{ hint }}</small></span>
        <Icon name="arrow"/>
      </a>
    </nav>
    <div class="section-title">
      <h2>近期 DDL</h2>
      <a :href="withBase('/ddl')">查看全部 <Icon name="arrow"/></a>
    </div>
    <DdlDashboard compact />
  </main>
</template>
