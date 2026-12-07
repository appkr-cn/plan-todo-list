import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import './styles/tokens.css';
import './styles/base.css';

// 挂载前先套用主题，避免首帧闪白
if (localStorage.getItem('ptl.theme') === 'glass') {
  document.documentElement.dataset.theme = 'glass';
}

createApp(App).use(createPinia()).use(router).mount('#app');
