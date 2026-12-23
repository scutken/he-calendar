import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryStorage } from '@heshe/theme';
import { resolveAtmosphereScene } from '@heshe/theme/atmosphere';
import {
  resolveCalendarFestivalKey,
  resolveCalendarSolarTerm,
  resolveCalendarAutoThemeKey,
  createCalendarThemeManager,
} from '../src/theme.js';

const localDate = (y, m, d) => new Date(y, m - 1, d, 12, 0, 0);

test('四时流转准确识别除夕（大小月）与正月初一为岁朝，以及上元/端午/中秋', () => {
  // 2026-02-16 为乙巳年腊月廿九（小月除夕），2026-02-17 为丙午年正月初一
  assert.equal(resolveCalendarFestivalKey(localDate(2026, 2, 16)), '岁朝');
  assert.equal(resolveCalendarFestivalKey(localDate(2026, 2, 17)), '岁朝');
  // 正月初二回归节气
  assert.equal(resolveCalendarFestivalKey(localDate(2026, 2, 18)), null);
  assert.equal(resolveCalendarAutoThemeKey(localDate(2026, 2, 18)), resolveCalendarSolarTerm(localDate(2026, 2, 18)));

  // 2030-02-02 为己酉年腊月三十（大月除夕），2030-02-03 为庚戌年正月初一
  assert.equal(resolveCalendarFestivalKey(localDate(2030, 2, 2)), '岁朝');
  assert.equal(resolveCalendarFestivalKey(localDate(2030, 2, 3)), '岁朝');

  // 2026 年上元（正月十五）、端午（五月初五）、中秋（八月十五）
  assert.equal(resolveCalendarFestivalKey(localDate(2026, 3, 3)), '上元');
  assert.equal(resolveCalendarFestivalKey(localDate(2026, 6, 19)), '端午');
  assert.equal(resolveCalendarFestivalKey(localDate(2026, 9, 25)), '中秋');

  // 闰月不误判为岁时节令（2028 年闰五月初五 = 2028-06-27）
  assert.equal(resolveCalendarFestivalKey(localDate(2028, 6, 27)), null);
});

test('四时流转命中岁时节令时，cssId、展示名、节气字段与天象动效全部正确联动', () => {
  const cases = [
    { date: localDate(2026, 2, 16), cssId: 'fest-spring', name: '岁朝·朱金', scene: 'spring' },
    { date: localDate(2026, 2, 17), cssId: 'fest-spring', name: '岁朝·朱金', scene: 'spring' },
    { date: localDate(2026, 3, 3), cssId: 'fest-lantern', name: '上元·灯火', scene: 'lantern' },
    { date: localDate(2026, 6, 19), cssId: 'fest-dragon', name: '端午·艾青', scene: 'dragon' },
    { date: localDate(2026, 9, 25), cssId: 'fest-midautumn', name: '中秋·桂魄', scene: 'midautumn' },
  ];

  for (const item of cases) {
    let current = item.date;
    const manager = createCalendarThemeManager({
      storage: createMemoryStorage(),
      bootSnapshotKey: null,
      getDate: () => current,
    });
    const state = manager.init();

    assert.equal(state.paletteId, 'auto');
    assert.equal(state.activePalette.id, 'auto');
    assert.equal(state.activePalette.cssId, item.cssId);
    assert.equal(state.activePalette.name, item.name);
    assert.equal(state.activePalette.isDynamic, true);
    assert.equal(state.activePalette.isFestival, true);
    assert.equal(state.activePalette.isSolarTerm, false);
    assert.equal(state.solarTerm, resolveCalendarSolarTerm(item.date));
    assert.equal(state.palettes.find((p) => p.id === 'auto')?.displayName, item.name);
    assert.equal(resolveAtmosphereScene(state.activePalette), item.scene);

    // 跨天进入次日普通节气日时，refresh 自动切回节气主题
    current = localDate(2026, 2, 18);
    const nextState = manager.refresh();
    assert.equal(nextState.activePalette.isSolarTerm, true);
    assert.equal(nextState.activePalette.isFestival, false);
    assert.match(nextState.activePalette.cssId, /^solar-/);

    manager.destroy();
  }
});
