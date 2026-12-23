import { createApp } from 'vue';
import '@heshe/theme/runtime.css';
import './main.css';
import App from './App.vue';
import { calendarThemePlugin } from './theme.js';

createApp(App).use(calendarThemePlugin).mount('#app');
