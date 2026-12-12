<script setup lang="ts">
import { computed } from 'vue';
import albumConfig from '../../../gallery/albums.json';

interface AlbumItem {
  title: string;
  date?: string;
  location?: string;
  description?: string;
  tags?: string[];
  accessNote?: string;
  netdiskUrl: string;
}

const rawAlbums = (albumConfig?.albums ?? []) as AlbumItem[];
const netdiskHome = albumConfig?.defaultNetdiskHome || 'https://disk.pku.edu.cn/';

function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  return /^https?:\/\/\S+$/i.test(url.trim());
}

const validAlbums = computed(() =>
  rawAlbums.filter((item) => item && item.title && isSafeHttpUrl(item.netdiskUrl))
);
</script>

<template>
  <div class="gallery-portal">
    <div v-if="validAlbums.length > 0" class="gallery-grid">
      <article
        v-for="(album, idx) in validAlbums"
        :key="`${album.title}-${idx}`"
        class="gallery-card"
      >
        <div class="gallery-card-body">
          <div class="gallery-card-top">
            <h3 class="gallery-card-title">{{ album.title }}</h3>
            <span v-if="album.date" class="gallery-date-badge">{{ album.date }}</span>
          </div>

          <p v-if="album.location" class="gallery-meta-line">
            📍 {{ album.location }}
          </p>
          <p v-if="album.description" class="gallery-desc">
            {{ album.description }}
          </p>

          <div v-if="album.tags && album.tags.length > 0" class="gallery-tags">
            <span v-for="tag in album.tags" :key="tag" class="gallery-tag">
              {{ tag }}
            </span>
          </div>

          <p v-if="album.accessNote" class="gallery-access-note">
            🔐 {{ album.accessNote }}
          </p>
        </div>

        <div class="gallery-card-footer">
          <a
            class="gallery-btn"
            :href="album.netdiskUrl.trim()"
            target="_blank"
            rel="noopener noreferrer"
          >
            前往北大网盘查看 ↗
          </a>
        </div>
      </article>
    </div>

    <div v-else class="gallery-empty">
      <p class="gallery-empty-title">当前暂无公开登记的班级相册链接</p>
      <p class="gallery-empty-desc">
        为保护同学肖像与隐私，班级活动照片统一托管在北大网盘（校内或密码访问），仅在此保留经授权的网盘入口。
      </p>
      <div class="gallery-empty-actions">
        <a
          class="gallery-btn"
          :href="netdiskHome"
          target="_blank"
          rel="noopener noreferrer"
        >
          打开北大网盘 ↗
        </a>
        <a
          class="gallery-btn secondary"
          href="https://github.com/Noeky/CheatSheet/issues/new?template=submit-material.yml"
          target="_blank"
          rel="noopener noreferrer"
        >
          提交相册网盘链接
        </a>
      </div>
    </div>
  </div>
</template>
