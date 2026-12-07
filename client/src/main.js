import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import './styles/tokens.css';
import './styles/base.css';

// 挂载前先套用主题，避免首帧闪白；旧版本存下的 glass 直接回落浅色
const savedTheme = localStorage.getItem('ptl.theme');
if (savedTheme === 'bento' || savedTheme === 'dark') {
  document.documentElement.dataset.theme = savedTheme;
} else if (savedTheme === 'glass') {
  localStorage.setItem('ptl.theme', 'light');
}

createApp(App).use(createPinia()).use(router).mount('#app');
