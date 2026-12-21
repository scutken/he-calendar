<script lang="ts" setup>
import { onMounted, ref } from 'vue';
import Calendar from './Calendar/index.vue';

const route = ref('calendar');
const enterAction = ref({});
const isUtools = ref(false);
const isPluginActive = ref(true);

onMounted(() => {
  if (window.utools) {
    isUtools.value = true;
    document.body.classList.add('is-utools');
    window.utools.onPluginEnter((action) => {
      route.value = action.code || 'calendar';
      enterAction.value = action;
      isPluginActive.value = true;
    });
    window.utools.onPluginOut(() => {
      // 退到后台不会卸载 Vue 组件，需要主动暂停天气轮询与天象动效
      isPluginActive.value = false;
    });
  }
});
</script>

<template>
  <div class="app-container" :class="{ 'is-utools': isUtools }">
    <Calendar :enterAction="enterAction" :is-plugin-active="isPluginActive"></Calendar>
  </div>
</template>

<style>
.app-container {
  position: relative;
  z-index: 1;
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  overflow: clip;
}

/* 响应式布局 - 大屏幕卡片化（圆角、边框与阴影随宣笺 / 瓷釉 / 墨印三境质感变化） */
@media (min-width: 1024px) {
  .app-container:not(.is-utools) {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    box-sizing: border-box;
  }

  .app-container:not(.is-utools) > * {
    max-width: 1200px;
    max-height: 800px;
    width: 100%;
    height: 100%;
    border-radius: var(--he-radius-lg, 16px);
    border: var(--he-border-width, 1px) solid var(--he-border, rgba(0, 0, 0, 0.08));
    box-shadow: var(--he-surface-highlight, 0 0 0 0 transparent), var(--he-shadow-md, 0 25px 50px -12px rgba(0, 0, 0, 0.25));
    overflow: hidden;
    transition: border-radius 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
  }
}

/* 中等屏幕 */
@media (min-width: 768px) and (max-width: 1023px) {
  .app-container:not(.is-utools) {
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 16px;
    box-sizing: border-box;
  }

  .app-container:not(.is-utools) > * {
    max-width: 95%;
    max-height: 95%;
    border-radius: var(--he-radius-md, 12px);
    border: var(--he-border-width, 1px) solid var(--he-border, rgba(0, 0, 0, 0.08));
    box-shadow: var(--he-surface-highlight, 0 0 0 0 transparent), var(--he-shadow-md, 0 20px 40px -10px rgba(0, 0, 0, 0.2));
    overflow: hidden;
  }
}
</style>
