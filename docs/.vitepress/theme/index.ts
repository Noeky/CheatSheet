import { h } from 'vue';
import ClassLogin from './components/ClassLogin.vue';
import MajorFilter from './components/MajorFilter.vue';
import DefaultTheme from 'vitepress/theme';
import type { Theme } from 'vitepress';
import DdlDashboard from './components/DdlDashboard.vue';
import GalleryPortal from './components/GalleryPortal.vue';
import CourseDirectory from './components/CourseDirectory.vue';
import HomePortal from './components/HomePortal.vue';
import CourseHeader from './components/CourseHeader.vue';
import UploadForm from './components/UploadForm.vue';
import './custom.css';

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, {
    'nav-bar-content-after': () => [h(MajorFilter), h(ClassLogin)]
  }),
  enhanceApp({ app }) {
    app.component('UploadForm', UploadForm);
    app.component('HomePortal', HomePortal);
    app.component('CourseHeader', CourseHeader);
    app.component('DdlDashboard', DdlDashboard);
    app.component('GalleryPortal', GalleryPortal);
    app.component('CourseDirectory', CourseDirectory);
  }
} satisfies Theme;
