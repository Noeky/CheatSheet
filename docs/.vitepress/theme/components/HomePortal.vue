<script setup lang="ts">
import { withBase } from 'vitepress'
import Icon from './Icon.vue'
import Campus from './Campus.vue'
import noticeList from '../../../notices/index.md?raw'

// The notices page lists published entries newest first. Skip drafts outside the list.
const first = noticeList.match(/^-\s+\[([^\]]+)\]\(\.\/([^/)\s]+)\)(.*)$/m)
const notice = first && {
  title: first[1],
  href: withBase('/notices/' + first[2].replace(/\.(md|html)$/, '')),
  date: first[3].match(/\d{4}-\d{2}-\d{2}/)?.[0]
}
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
    <nav class="shortcuts" :class="{ 'has-notice': notice }" aria-label="常用入口">
      <a v-for="[path, icon, title, hint] in links" :key="path" :href="withBase('/'+path+'/')">
        <span class="symbol"><Icon :name="icon"/></span>
        <span>{{ title }}<small>{{ hint }}</small></span>
        <Icon name="arrow"/>
      </a>
    </nav>
    <a v-if="notice" class="latest-notice" :href="notice.href" :title="notice.title">
      <strong><Icon name="bell" />最新通知</strong>
      <span>{{ notice.title }}</span>
      <time v-if="notice.date" :datetime="notice.date">{{ notice.date.slice(5) }}</time>
      <Icon name="arrow" />
    </a>
    <div class="section-title">
      <h2>班级近期 DDL</h2>
      <a :href="withBase('/ddl')">查看全部 <Icon name="arrow"/></a>
    </div>
    <DdlDashboard compact />
  </main>
</template>
