<script setup lang="ts">
import Icon from './Icon.vue';
import AlbumAccess from './AlbumAccess.vue';
import { computed } from 'vue';
import albumConfig from '../../../gallery/albums.json';

interface AlbumItem {
  id?: string;
  slug?: string;
  title: string;
  date?: string;
  location?: string;
  description?: string;
  tags?: string[];
  accessNote?: string;
  protected?: boolean;
  netdiskUrl?: string;
}

const rawAlbums = (albumConfig?.albums ?? []) as AlbumItem[];
const netdiskHome = albumConfig?.defaultNetdiskHome || 'https://disk.pku.edu.cn/';

function albumAnchorId(album: AlbumItem, idx: number): string {
  const raw = String(album?.id || album?.slug || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return raw ? `album-${raw}` : `album-${idx + 1}`;
}

function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  return /^https?:\/\/\S+$/i.test(url.trim());
}

const validAlbums = computed(() =>
  rawAlbums.filter(item => item?.title && (item.protected
    ? /^[a-z0-9-]{1,64}$/.test(item.id || '')
    : isSafeHttpUrl(item.netdiskUrl)))
);
</script>

<template>
  <div class="gallery-portal">
    <div v-if="validAlbums.length > 0" class="gallery-grid">
      <article
        v-for="(album, idx) in validAlbums"
        :id="albumAnchorId(album, idx)"
        :key="`${album.title}-${idx}`"
        class="gallery-card"
      >
        <div class="gallery-card-body">
          <div class="gallery-card-top">
            <h3 class="gallery-card-title">{{ album.title }}</h3>
            <span v-if="album.date" class="gallery-date-badge">{{ album.date }}</span>
          </div>

          <p v-if="album.location" class="gallery-meta-line">
            {{ album.location }}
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
            {{ album.accessNote }}
          </p>
        </div>

        <div class="gallery-card-footer">
          <AlbumAccess v-if="album.protected && album.id" :id="album.id" />
          <a v-else-if="album.netdiskUrl"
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
      <span class="symbol"><Icon name="image"/></span>
      <strong>暂未收录相册</strong>
      <div class="gallery-empty-actions">
        <a
          class="gallery-btn"
          :href="netdiskHome"
          target="_blank"
          rel="noopener noreferrer"
        >
          打开北大网盘 ↗
        </a>
      </div>
    </div>
  </div>
</template>
