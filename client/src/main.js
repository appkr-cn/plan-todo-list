import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import './styles/tokens.css';
import './styles/base.css';

// 挂载前先套用主题，避免首帧闪白；新访客默认便当格
const savedTheme = localStorage.getItem('ptl.theme');
const theme = ['light', 'bento', 'dark'].includes(savedTheme) ? savedTheme : 'bento';

if (theme !== 'light') {
  document.documentElement.dataset.theme = theme;
}
if (theme !== savedTheme) {
  localStorage.setItem('ptl.theme', theme);
}

createApp(App).use(createPinia()).use(router).mount('#app');
