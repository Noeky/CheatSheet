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
        text: '学习资料总览',
        items: [
          { text: '使用说明与目录规范', link: '/study/' },
          { text: 'DDL 看板', link: '/ddl' }
        ]
      }
    ];
  }
}

export default defineConfig({
  lang: 'zh-CN',
  title: '班级共享资料库',
  description: '学习资料 · 课程教学班 DDL · 重要通知 · 班级相册 · 意见建议',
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
      { text: 'DDL 看板', link: '/ddl' },
      { text: '重要通知', link: '/notices/' },
      { text: '班级相册', link: '/gallery/' },
      { text: '意见建议', link: '/feedback/' },
      { text: '贡献指南', link: '/guide/contributing' }
    ],

    sidebar: {
      '/study/': loadStudySidebar(),
      '/notices/': [
        {
          text: '重要通知',
          items: [
            { text: '通知总览与脱敏规范', link: '/notices/' },
            { text: '班级共享资料库启用说明', link: '/notices/2026-12-welcome' }
          ]
        }
      ],
      '/gallery/': [
        {
          text: '班级相册',
          items: [
            { text: '相册总览与网盘入口', link: '/gallery/' },
            { text: '零基础贡献指南', link: '/guide/contributing' }
          ]
        }
      ],
      '/feedback/': [
        {
          text: '意见建议',
          items: [
            { text: '反馈与建议入口', link: '/feedback/' },
            { text: '零基础贡献指南', link: '/guide/contributing' }
          ]
        }
      ],
      '/guide/': [
        {
          text: '协作指南',
          items: [
            { text: '零基础贡献指南', link: '/guide/contributing' },
            { text: '学习资料与 DDL 规范', link: '/study/' },
            { text: '意见建议入口', link: '/feedback/' }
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

    editLink: {
      pattern: 'https://github.com/Noeky/CheatSheet/edit/main/docs/:path',
      text: '在 GitHub 上编辑此页'
    },

    docFooter: {
      prev: '上一页',
      next: '下一页'
    },

    outline: {
      label: '页面导航'
    },

    lastUpdated: {
      text: '最后更新于'
    },

    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '菜单',
    darkModeSwitchLabel: '主题切换',

    footer: {
      message: '公开仓库：请注意保护个人隐私，大文件与原图请使用北大网盘共享。',
      copyright: '班级共享资料库 · Built with VitePress'
    }
  }
});
