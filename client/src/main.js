import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import './styles/tokens.css';
import './styles/base.css';

// 挂载前先套用主题，避免首帧闪白；只剩便当格与暗黑，其余旧值一律回落便当格
const savedTheme = localStorage.getItem('ptl.theme');
const theme = ['dark', 'yahai'].includes(savedTheme) ? savedTheme : 'bento';

document.documentElement.dataset.theme = theme;
if (theme !== savedTheme) {
  localStorage.setItem('ptl.theme', theme);
}

createApp(App).use(createPinia()).use(router).mount('#app');
