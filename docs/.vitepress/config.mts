import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitepress';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const studySidebarPath = path.resolve(__dirname, 'data', 'study-sidebar.json');

function loadStudySidebar() {
  try {
    const raw = fs.readFileSync(studySidebarPath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [
      {
        text: '学习资料',
        items: [
          { text: '资料首页', link: '/study/' },
          { text: 'DDL 看板', link: '/ddl' }
        ]
      }
    ];
  }
}

export default defineConfig({
  lang: 'zh-CN',
  title: '班级共享资料库',
  description: '学习资料 · 分班 DDL · 重要通知 · 班级相册 · 意见建议',
  base: '/CheatSheet/',
  srcExclude: ['**/_template/**', '**/_template.md'],
  lastUpdated: true,

  head: [
    ['meta', { name: 'theme-color', content: '#8c0000' }]
  ],

  themeConfig: {
    siteTitle: '班级共享资料库',
    nav: [
      { text: '首页', link: '/' },
      { text: '学习资料', link: '/study/' },
      { text: 'DDL', link: '/ddl' },
      { text: '通知', link: '/notices/' },
      { text: '相册', link: '/gallery/' },
      { text: '意见建议', link: '/feedback/' }
    ],

    sidebar: {
      '/study/': loadStudySidebar(),
      '/notices/': [
        {
          text: '重要通知',
          items: [
            { text: '全部通知', link: '/notices/' },
            { text: '班级共享资料库启用说明', link: '/notices/2026-12-welcome' }
          ]
        }
      ],
      '/gallery/': [
        {
          text: '班级相册',
          items: [
            { text: '相册列表', link: '/gallery/' }
          ]
        }
      ],
      '/feedback/': [
        {
          text: '意见建议',
          items: [
            { text: '反馈与投稿', link: '/feedback/' }
          ]
        }
      ]
    },

    search: {
      provider: 'local',
      options: {
        translations: {
          button: {
            buttonText: '搜索资料、课程、通知',
            buttonAriaLabel: '搜索'
          },
          modal: {
            noResultsText: '未找到相关结果',
            resetButtonTitle: '清除查询条件',
            footer: {
              selectText: '选择',
              navigateText: '切换',
              closeText: '关闭'
            }
          }
        }
      }
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/Noeky/CheatSheet' }
    ],

    docFooter: {
      prev: '上一页',
      next: '下一页'
    },

    outline: {
      label: '页面导航'
    },

    lastUpdated: {
      text: '更新于'
    },

    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '菜单',
    darkModeSwitchLabel: '主题切换',

    footer: {
      copyright: '班级共享资料库'
    }
  }
});
