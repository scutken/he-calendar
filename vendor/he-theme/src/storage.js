/**
 * 持久化存储适配器。
 * 默认自动识别运行环境：uTools 插件环境走 utools.dbStorage（随账号云同步），
 * 普通浏览器环境走 localStorage，SSR / 无存储环境安全降级为内存存储。
 */

export function createMemoryStorage() {
  const map = new Map();
  return {
    get(key, defaultValue = null) {
      return map.has(key) ? map.get(key) : defaultValue;
    },
    set(key, value) {
      map.set(key, value);
    },
    remove(key) {
      map.delete(key);
    },
  };
}

export function createAutoStorage() {
  const fallback = createMemoryStorage();

  return {
    get(key, defaultValue = null) {
      try {
        if (typeof window !== 'undefined' && window.utools?.dbStorage) {
          const val = window.utools.dbStorage.getItem(key);
          return val !== undefined && val !== null ? val : defaultValue;
        }
        if (typeof localStorage !== 'undefined') {
          const val = localStorage.getItem(key);
          return val !== null ? val : defaultValue;
        }
      } catch {
        // 隐私模式或受限 iframe 下回退到内存
      }
      return fallback.get(key, defaultValue);
    },
    set(key, value) {
      try {
        if (typeof window !== 'undefined' && window.utools?.dbStorage) {
          window.utools.dbStorage.setItem(key, value);
          return;
        }
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(key, value);
          return;
        }
      } catch {
        // ignore
      }
      fallback.set(key, value);
    },
    remove(key) {
      try {
        if (typeof window !== 'undefined' && window.utools?.dbStorage) {
          window.utools.dbStorage.removeItem(key);
          return;
        }
        if (typeof localStorage !== 'undefined') {
          localStorage.removeItem(key);
          return;
        }
      } catch {
        // ignore
      }
      fallback.remove(key);
    },
  };
}
