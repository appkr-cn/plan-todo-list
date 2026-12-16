import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
import './styles/tokens.css';
import './styles/base.css';

// 挂载前先套用默认主题，避免首帧闪白；首次迁移时沿用已选主题，否则默认旧纸
const THEMES = ['bento', 'yahai', 'paper'];
const DEFAULT_THEME = 'paper';
const savedTheme = localStorage.getItem('ptl.theme');
const savedDefault = localStorage.getItem('ptl.defaultTheme');
let defaultTheme = DEFAULT_THEME;
if (THEMES.includes(savedDefault)) defaultTheme = savedDefault;
else if (THEMES.includes(savedTheme)) defaultTheme = savedTheme;
localStorage.setItem('ptl.defaultTheme', defaultTheme);
localStorage.setItem('ptl.theme', defaultTheme);

document.documentElement.dataset.theme = defaultTheme;

createApp(App).use(createPinia()).use(router).mount('#app');
