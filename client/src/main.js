import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import './styles/tokens.css';
import './styles/base.css';

// 挂载前先套用主题，避免首帧闪白
const savedTheme = localStorage.getItem('ptl.theme');
if (savedTheme === 'glass' || savedTheme === 'bento') {
  document.documentElement.dataset.theme = savedTheme;
}

createApp(App).use(createPinia()).use(router).mount('#app');
