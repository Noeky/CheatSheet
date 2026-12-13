import { defineConfig } from 'vitepress';
import { fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { collectPdfs } from '../../scripts/attachments.mjs';

export default defineConfig({
  lang: 'zh-CN',
  title: '班级共享资料库',
  description: '北京大学工学院2024级2班',
  base: '/CheatSheet/',
  buildEnd({ pages, outDir }) {
    const catalog: Record<string, string> = {};
    for (const page of pages) {
      if (!page.startsWith('study/') || !page.endsWith('.md')) continue;
      const html = readFileSync(join(outDir, page.replace(/\.md$/, '.html')), 'utf8');
      collectPdfs(html, catalog);
    }
    writeFileSync(join(outDir, 'pdf-index.json'), JSON.stringify(catalog));
  },
  // Keep VitePress's index, navbar button and shortcuts. Only replace its results dialog.
  vite: {
    resolve: {
      alias: {
        './VPLocalSearchBox.vue': fileURLToPath(new URL('./theme/components/SiteSearch.vue', import.meta.url))
      }
    }
  },
  srcExclude: ['**/_template/**', '**/_template.md'],
  lastUpdated: false,

  head: [
    ['link', { rel: 'icon', href: '/CheatSheet/mark.svg' }],
    ['meta', { name: 'theme-color', content: '#972c43' }]
  ],

  themeConfig: {
    siteTitle: '班级共享资料库',
    nav: [
      { text: '首页', link: '/' },
      { text: '学习资料', link: '/study/', activeMatch: '^/study/' },
      { text: 'DDL', link: '/ddl' },
      { text: '通知', link: '/notices/', activeMatch: '^/notices/' },
      { text: '相册', link: '/gallery/' },
      { text: '意见建议', link: '/feedback/' }
    ],

    sidebar: false,
    aside: false,
    outline: false,
    logo: '/mark.svg',

    search: {
      provider: 'local',
      options: {
        // The local index only sees Markdown, not the heading rendered by CourseHeader.
        _render(source, env, md) {
          const html = md.render(source, env);
          const meta = env.frontmatter;
          if (meta?.search === false) return '';
          if (meta?.pageClass !== 'course-page') return html;
          const title = [meta.course, meta.teacher, meta.className].filter(Boolean).join(' · ');
          return '<h1>' + md.utils.escapeHtml(title) + ' <a href="#course-top"></a></h1>' +
            md.utils.escapeHtml(String(meta.courseCode || '')) + html;
        },
        translations: {
          button: {
            buttonText: '搜索全站',
            buttonAriaLabel: '搜索'
          }
        }
      }
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/Noeky/CheatSheet' }
    ],

    docFooter: { prev: false, next: false },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '菜单',
    darkModeSwitchLabel: '主题切换',

    footer: {
      copyright: '北京大学工学院 2024 级 2 班 <a href="/CheatSheet/rights.html">资料使用与版权说明</a>'
    }
  }
});
