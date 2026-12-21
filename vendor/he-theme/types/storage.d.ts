export interface ThemeStorage {
  get(key: string, defaultValue?: string | null): string | null;
  set(key: string, value: string): void;
  remove?(key: string): void;
}

export function createMemoryStorage(): ThemeStorage;
export function createAutoStorage(): ThemeStorage;
