import DefaultTheme from 'vitepress/theme';
import type { Theme } from 'vitepress';
import DdlDashboard from './components/DdlDashboard.vue';
import GalleryPortal from './components/GalleryPortal.vue';
import CourseDirectory from './components/CourseDirectory.vue';
import './custom.css';

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('DdlDashboard', DdlDashboard);
    app.component('GalleryPortal', GalleryPortal);
    app.component('CourseDirectory', CourseDirectory);
  }
} satisfies Theme;
