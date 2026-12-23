<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted } from 'vue';
import { X, Heart, Cake, Flag, Trash2 } from 'lucide-vue-next';
import {
  EVENT_TYPES,
  MIN_EVENT_YEAR,
  MAX_EVENT_YEAR,
  MAX_EVENT_TITLE_LEN,
  MAX_EVENT_NOTE_LEN,
  daysInSolarMonth,
  clampYear,
  formatYmd,
  parseYmd,
  solarToLunarParts,
  lunarToSolarParts,
  getLunarMonthOptions,
  getLunarDayCount,
  formatLunarMonthLabel,
  formatLunarDayLabel,
  normalizeCustomEvent,
  createEventId,
} from '../services/custom-events.js';

const props = defineProps({
  visible: { type: Boolean, default: false },
  event: { type: Object, default: null },
  initialDate: { type: Object, default: null }, // { year, month, day }
});

const emit = defineEmits(['close', 'save', 'delete']);

const titleInputRef = ref(null);
const title = ref('');
const type = ref('anniversary');
const calendar = ref('solar');
const repeat = ref('yearly');
const repeatManuallyTouched = ref(false);
const yearManuallyTouched = ref(false);
const note = ref('');
const errorMsg = ref('');
const confirmDelete = ref(false);

// 参考年份（用于留空年份时的公农历换算与预览，以及切回「仅一次」时回填）
const refSolarYear = ref(new Date().getFullYear());
const refLunarYear = ref(new Date().getFullYear());

// 公历日期字段（yearText 为空表示不填年份，仅 yearly 模式允许）
const solarYearText = ref('');
const solarMonth = ref(1);
const solarDay = ref(1);

// 农历日期字段
const lunarYearText = ref('');
const lunarMonthKey = ref('1:0'); // `${month}:${isLeap ? 1 : 0}`
const lunarDay = ref(1);

const isEditMode = computed(() => Boolean(props.event && props.event.id));
const isYearOptional = computed(() => repeat.value === 'yearly');

const parseOptionalYear = (text) => {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return { empty: true, valid: true, value: null };
  const n = Number.parseInt(trimmed, 10);
  if (Number.isFinite(n) && n >= MIN_EVENT_YEAR && n <= MAX_EVENT_YEAR) {
    return { empty: false, valid: true, value: n };
  }
  return { empty: false, valid: false, value: null };
};

const solarYearState = computed(() => parseOptionalYear(solarYearText.value));
const lunarYearState = computed(() => parseOptionalYear(lunarYearText.value));

const solarMonthOptions = Array.from({ length: 12 }, (_, i) => i + 1);

const solarDayOptions = computed(() => {
  // 未填年份时按闰年 2024 计算，允许选择 2 月 29 日
  const y = solarYearState.value.value ?? 2024;
  const maxDay = daysInSolarMonth(y, solarMonth.value);
  return Array.from({ length: maxDay }, (_, i) => i + 1);
});

const parsedLunarMonth = computed(() => {
  const [mStr, leapStr] = String(lunarMonthKey.value || '1:0').split(':');
  return {
    month: Number.parseInt(mStr, 10) || 1,
    isLeap: leapStr === '1',
  };
});

const lunarMonthOptions = computed(() => {
  if (lunarYearState.value.value !== null) {
    return getLunarMonthOptions(lunarYearState.value.value);
  }
  // 未填年份时提供标准 12 个农历月；若当前值本身为闰月则临时保留该选项
  const list = [];
  for (let m = 1; m <= 12; m++) {
    list.push({
      key: `${m}:0`,
      month: m,
      isLeap: false,
      label: formatLunarMonthLabel(m, false),
      dayCount: 30,
    });
    if (parsedLunarMonth.value.isLeap && parsedLunarMonth.value.month === m) {
      list.push({
        key: `${m}:1`,
        month: m,
        isLeap: true,
        label: formatLunarMonthLabel(m, true),
        dayCount: 30,
      });
    }
  }
  return list;
});

const lunarDayOptions = computed(() => {
  const maxDay = lunarYearState.value.value !== null
    ? getLunarDayCount(
        lunarYearState.value.value,
        parsedLunarMonth.value.month,
        parsedLunarMonth.value.isLeap,
      )
    : 30;
  return Array.from({ length: maxDay }, (_, i) => ({
    value: i + 1,
    label: formatLunarDayLabel(i + 1),
  }));
});

watch([() => solarYearState.value.value, solarMonth], () => {
  const y = solarYearState.value.value ?? 2024;
  const maxDay = daysInSolarMonth(y, solarMonth.value);
  if (solarDay.value > maxDay) {
    solarDay.value = maxDay;
  }
});

watch(() => lunarYearState.value.value, (ly) => {
  if (ly === null) return;
  const opts = lunarMonthOptions.value;
  if (!opts.some((opt) => opt.key === lunarMonthKey.value)) {
    lunarMonthKey.value = `${parsedLunarMonth.value.month}:0`;
  }
});

watch([() => lunarYearState.value.value, lunarMonthKey], () => {
  if (lunarYearState.value.value === null) return;
  const maxDay = getLunarDayCount(
    lunarYearState.value.value,
    parsedLunarMonth.value.month,
    parsedLunarMonth.value.isLeap,
  );
  if (lunarDay.value > maxDay) {
    lunarDay.value = maxDay;
  }
});

const yearFieldTip = computed(() => {
  if (!isYearOptional.value) return '';
  if (type.value === 'birthday') return '年份选填，填写后自动计算岁数';
  if (type.value === 'anniversary') return '年份选填，填写后自动计算周年';
  return '年份选填，留空不计算年数';
});

const crossCalendarPreview = computed(() => {
  if (calendar.value === 'solar') {
    if (solarYearState.value.empty) {
      if (!isYearOptional.value) return `请填写 ${MIN_EVENT_YEAR}–${MAX_EVENT_YEAR} 年间的年份`;
      const maxDay = daysInSolarMonth(refSolarYear.value, solarMonth.value);
      const d = Math.min(solarDay.value, maxDay);
      const lunar = solarToLunarParts(refSolarYear.value, solarMonth.value, d);
      return `不记年份（不显示岁数/周年）· 参考农历：${lunar.monthName}${lunar.dayName}`;
    }
    if (!solarYearState.value.valid) {
      return `请输入 ${MIN_EVENT_YEAR}–${MAX_EVENT_YEAR} 年间的年份`;
    }
    const y = solarYearState.value.value;
    const maxDay = daysInSolarMonth(y, solarMonth.value);
    const d = Math.min(solarDay.value, maxDay);
    const lunar = solarToLunarParts(y, solarMonth.value, d);
    return `对应农历：${lunar.yearGanZhi}年 ${lunar.monthName}${lunar.dayName}`;
  }

  if (lunarYearState.value.empty) {
    if (!isYearOptional.value) return `请填写 ${MIN_EVENT_YEAR}–${MAX_EVENT_YEAR} 年间的年份`;
    const solar = lunarToSolarParts(
      refLunarYear.value,
      parsedLunarMonth.value.month,
      lunarDay.value,
      parsedLunarMonth.value.isLeap,
    );
    return `不记年份（不显示岁数/周年）· ${refLunarYear.value}年对应公历：${solar.year}年${solar.month}月${solar.day}日`;
  }
  if (!lunarYearState.value.valid) {
    return `请输入 ${MIN_EVENT_YEAR}–${MAX_EVENT_YEAR} 年间的年份`;
  }
  const ly = lunarYearState.value.value;
  const solar = lunarToSolarParts(
    ly,
    parsedLunarMonth.value.month,
    lunarDay.value,
    parsedLunarMonth.value.isLeap,
  );
  return `对应公历：${solar.year}年${solar.month}月${solar.day}日`;
});

const initForm = () => {
  errorMsg.value = '';
  confirmDelete.value = false;

  const fallbackNow = new Date();
  const baseDate = props.initialDate && Number.isFinite(props.initialDate.year)
    ? props.initialDate
    : {
        year: fallbackNow.getFullYear(),
        month: fallbackNow.getMonth() + 1,
        day: fallbackNow.getDate(),
      };
  const baseLunar = solarToLunarParts(baseDate.year, baseDate.month, baseDate.day);
  refSolarYear.value = baseDate.year;
  refLunarYear.value = baseLunar.lunarYear;

  if (props.event && props.event.id) {
    title.value = props.event.title || '';
    type.value = props.event.type || 'anniversary';
    calendar.value = props.event.calendar === 'lunar' ? 'lunar' : 'solar';
    repeat.value = props.event.repeat === 'once' ? 'once' : 'yearly';
    repeatManuallyTouched.value = true;
    yearManuallyTouched.value = true;
    note.value = props.event.note || '';

    if (calendar.value === 'lunar') {
      const hasYear = Number.isFinite(props.event.lunarYear);
      lunarYearText.value = hasYear ? String(props.event.lunarYear) : '';
      lunarMonthKey.value = `${props.event.lunarMonth}:${props.event.isLeapMonth ? 1 : 0}`;
      lunarDay.value = props.event.lunarDay;

      const convLunarYear = hasYear ? props.event.lunarYear : refLunarYear.value;
      const solar = lunarToSolarParts(
        convLunarYear,
        props.event.lunarMonth,
        props.event.lunarDay,
        props.event.isLeapMonth,
      );
      solarYearText.value = hasYear ? String(solar.year) : '';
      solarMonth.value = solar.month;
      solarDay.value = solar.day;
    } else {
      const parsed = props.event.solarDate ? parseYmd(props.event.solarDate) : null;
      const hasYear = Number.isFinite(props.event.solarYear) || Boolean(parsed);
      const y = Number.isFinite(props.event.solarYear) ? props.event.solarYear : parsed?.year;
      const m = Number.isFinite(props.event.solarMonth) ? props.event.solarMonth : (parsed?.month ?? baseDate.month);
      const d = Number.isFinite(props.event.solarDay) ? props.event.solarDay : (parsed?.day ?? baseDate.day);

      solarYearText.value = hasYear && Number.isFinite(y) ? String(y) : '';
      solarMonth.value = m;
      solarDay.value = d;

      const convSolarYear = hasYear && Number.isFinite(y) ? y : refSolarYear.value;
      const lunar = solarToLunarParts(convSolarYear, m, Math.min(d, daysInSolarMonth(convSolarYear, m)));
      lunarYearText.value = hasYear ? String(lunar.lunarYear) : '';
      lunarMonthKey.value = `${lunar.lunarMonth}:${lunar.isLeapMonth ? 1 : 0}`;
      lunarDay.value = lunar.lunarDay;
    }
    return;
  }

  // 新建模式：以当前选中日期初始化公历与农历
  title.value = '';
  type.value = 'anniversary';
  calendar.value = 'solar';
  repeat.value = 'yearly';
  repeatManuallyTouched.value = false;
  yearManuallyTouched.value = false;
  note.value = '';

  solarYearText.value = String(baseDate.year);
  solarMonth.value = baseDate.month;
  solarDay.value = baseDate.day;

  lunarYearText.value = String(baseLunar.lunarYear);
  lunarMonthKey.value = `${baseLunar.lunarMonth}:${baseLunar.isLeapMonth ? 1 : 0}`;
  lunarDay.value = baseLunar.lunarDay;
};

watch(
  () => [props.visible, props.event, props.initialDate],
  ([visible]) => {
    if (visible) {
      initForm();
      nextTick(() => {
        titleInputRef.value?.focus();
      });
    }
  },
  { immediate: true },
);

const selectType = (typeId) => {
  type.value = typeId;
  if (!isEditMode.value && !repeatManuallyTouched.value) {
    const def = EVENT_TYPES.find((t) => t.id === typeId);
    if (def) repeat.value = def.defaultRepeat;
  }
  // 新建「生日」时默认留空年份，避免把当前选中的今年当成出生年（如误显示「满1岁」）
  if (!isEditMode.value && !yearManuallyTouched.value) {
    if (typeId === 'birthday' && repeat.value === 'yearly') {
      solarYearText.value = '';
      lunarYearText.value = '';
    } else if (typeId !== 'birthday') {
      solarYearText.value = String(refSolarYear.value);
      lunarYearText.value = String(refLunarYear.value);
    }
  }
};

const selectRepeat = (mode) => {
  repeat.value = mode;
  repeatManuallyTouched.value = true;
  if (mode === 'once') {
    if (!solarYearText.value.trim()) solarYearText.value = String(refSolarYear.value);
    if (!lunarYearText.value.trim()) lunarYearText.value = String(refLunarYear.value);
  }
};

const onYearInput = () => {
  yearManuallyTouched.value = true;
  errorMsg.value = '';
};

const clearYear = () => {
  yearManuallyTouched.value = true;
  if (calendar.value === 'solar') {
    solarYearText.value = '';
  } else {
    lunarYearText.value = '';
  }
};

const switchCalendar = (nextCal) => {
  if (calendar.value === nextCal) return;
  if (nextCal === 'lunar') {
    const isEmpty = solarYearText.value.trim() === '' && isYearOptional.value;
    const y = isEmpty ? refSolarYear.value : clampYear(solarYearText.value);
    const maxDay = daysInSolarMonth(y, solarMonth.value);
    const d = Math.min(solarDay.value, maxDay);
    const lunar = solarToLunarParts(y, solarMonth.value, d);
    lunarYearText.value = isEmpty ? '' : String(lunar.lunarYear);
    lunarMonthKey.value = `${lunar.lunarMonth}:${lunar.isLeapMonth ? 1 : 0}`;
    lunarDay.value = lunar.lunarDay;
  } else {
    const isEmpty = lunarYearText.value.trim() === '' && isYearOptional.value;
    const ly = isEmpty ? refLunarYear.value : clampYear(lunarYearText.value);
    const solar = lunarToSolarParts(
      ly,
      parsedLunarMonth.value.month,
      lunarDay.value,
      parsedLunarMonth.value.isLeap,
    );
    solarYearText.value = isEmpty ? '' : String(solar.year);
    solarMonth.value = solar.month;
    solarDay.value = solar.day;
  }
  calendar.value = nextCal;
};

const normalizeYearOnBlur = () => {
  if (calendar.value === 'solar') {
    if (!solarYearText.value.trim()) {
      if (!isYearOptional.value) solarYearText.value = String(refSolarYear.value);
      return;
    }
    solarYearText.value = String(clampYear(solarYearText.value));
  } else {
    if (!lunarYearText.value.trim()) {
      if (!isYearOptional.value) lunarYearText.value = String(refLunarYear.value);
      return;
    }
    lunarYearText.value = String(clampYear(lunarYearText.value));
  }
};

const handleSave = () => {
  const trimmedTitle = title.value.trim();
  if (!trimmedTitle) {
    errorMsg.value = '请填写纪念日名称';
    titleInputRef.value?.focus();
    return;
  }

  const now = Date.now();
  const basePayload = {
    id: isEditMode.value ? props.event.id : createEventId(),
    title: trimmedTitle,
    type: type.value,
    calendar: calendar.value,
    repeat: repeat.value,
    note: note.value.trim(),
    createdAt: isEditMode.value ? props.event.createdAt : now,
    updatedAt: now,
  };

  let rawEvent;
  if (calendar.value === 'solar') {
    const trimmedYear = solarYearText.value.trim();
    if (!trimmedYear && !isYearOptional.value) {
      errorMsg.value = '一次性事件需要填写年份';
      return;
    }
    const y = trimmedYear ? clampYear(trimmedYear) : null;
    const maxDay = daysInSolarMonth(y ?? 2024, solarMonth.value);
    const d = Math.min(solarDay.value, maxDay);
    rawEvent = {
      ...basePayload,
      solarYear: y,
      solarMonth: solarMonth.value,
      solarDay: d,
      solarDate: y !== null ? formatYmd(y, solarMonth.value, d) : '',
    };
  } else {
    const trimmedYear = lunarYearText.value.trim();
    if (!trimmedYear && !isYearOptional.value) {
      errorMsg.value = '一次性事件需要填写年份';
      return;
    }
    const ly = trimmedYear ? clampYear(trimmedYear) : null;
    if (ly !== null) {
      const opts = getLunarMonthOptions(ly);
      const validOpt = opts.find((o) => o.key === lunarMonthKey.value);
      const m = validOpt ? validOpt.month : parsedLunarMonth.value.month;
      const isLeap = validOpt ? validOpt.isLeap : false;
      const maxDay = getLunarDayCount(ly, m, isLeap);
      rawEvent = {
        ...basePayload,
        lunarYear: ly,
        lunarMonth: m,
        lunarDay: Math.min(lunarDay.value, maxDay),
        isLeapMonth: isLeap,
      };
    } else {
      rawEvent = {
        ...basePayload,
        lunarYear: null,
        lunarMonth: parsedLunarMonth.value.month,
        lunarDay: Math.min(lunarDay.value, 30),
        isLeapMonth: parsedLunarMonth.value.isLeap,
      };
    }
  }

  const normalized = normalizeCustomEvent(rawEvent);
  if (!normalized) {
    errorMsg.value = '日期无效，请检查后重试';
    return;
  }

  emit('save', normalized);
};

const handleDelete = () => {
  if (!isEditMode.value) return;
  if (!confirmDelete.value) {
    confirmDelete.value = true;
    return;
  }
  emit('delete', props.event.id);
};

const handleKeydown = (e) => {
  if (!props.visible) return;
  if (e.key === 'Escape') {
    e.stopPropagation();
    emit('close');
  }
};

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="visible"
      class="custom-event-backdrop"
      role="dialog"
      aria-modal="true"
      :aria-label="isEditMode ? '编辑纪念日' : '添加纪念日'"
      @click.self="emit('close')"
      @wheel.stop
    >
      <div class="custom-event-modal" @click.stop>
        <div class="event-modal-header">
          <h3 class="event-modal-title">{{ isEditMode ? '编辑纪念日' : '添加纪念日' }}</h3>
          <button
            type="button"
            class="event-modal-close"
            aria-label="关闭"
            @click="emit('close')"
          >
            <X :size="16" />
          </button>
        </div>

        <form class="event-modal-body" @submit.prevent="handleSave">
          <div class="event-field">
            <label class="event-label" for="custom-event-title">名称</label>
            <input
              id="custom-event-title"
              ref="titleInputRef"
              v-model="title"
              type="text"
              class="event-input"
              :maxlength="MAX_EVENT_TITLE_LEN"
              placeholder="例如：妈妈生日、结婚纪念日"
              autocomplete="off"
              @input="errorMsg = ''"
            />
          </div>

          <div class="event-field">
            <span class="event-label">类型</span>
            <div class="event-segmented" role="group" aria-label="纪念日类型">
              <button
                v-for="item in EVENT_TYPES"
                :key="item.id"
                type="button"
                class="event-seg-btn"
                :class="{ active: type === item.id }"
                @click="selectType(item.id)"
              >
                <Heart v-if="item.id === 'anniversary'" :size="13" />
                <Cake v-else-if="item.id === 'birthday'" :size="13" />
                <Flag v-else :size="13" />
                <span>{{ item.label }}</span>
              </button>
            </div>
          </div>

          <div class="event-field-row">
            <div class="event-field">
              <span class="event-label">历法</span>
              <div class="event-segmented" role="group" aria-label="历法">
                <button
                  type="button"
                  class="event-seg-btn"
                  :class="{ active: calendar === 'solar' }"
                  @click="switchCalendar('solar')"
                >公历</button>
                <button
                  type="button"
                  class="event-seg-btn"
                  :class="{ active: calendar === 'lunar' }"
                  @click="switchCalendar('lunar')"
                >农历</button>
              </div>
            </div>

            <div class="event-field">
              <span class="event-label">重复</span>
              <div class="event-segmented" role="group" aria-label="重复方式">
                <button
                  type="button"
                  class="event-seg-btn"
                  :class="{ active: repeat === 'yearly' }"
                  @click="selectRepeat('yearly')"
                >每年</button>
                <button
                  type="button"
                  class="event-seg-btn"
                  :class="{ active: repeat === 'once' }"
                  @click="selectRepeat('once')"
                >仅一次</button>
              </div>
            </div>
          </div>

          <div class="event-field">
            <div class="event-label-row">
              <span class="event-label">{{ calendar === 'lunar' ? '农历日期' : '公历日期' }}</span>
              <span v-if="yearFieldTip" class="event-label-tip">{{ yearFieldTip }}</span>
            </div>

            <div v-if="calendar === 'solar'" class="event-date-row">
              <div class="event-year-wrap">
                <input
                  v-model="solarYearText"
                  type="text"
                  inputmode="numeric"
                  maxlength="4"
                  class="event-input event-year-input"
                  :class="{ 'has-clear': isYearOptional && solarYearText.trim() }"
                  :placeholder="isYearOptional ? '年份选填' : '年份'"
                  aria-label="公历年份"
                  @input="onYearInput"
                  @blur="normalizeYearOnBlur"
                />
                <button
                  v-if="isYearOptional && solarYearText.trim()"
                  type="button"
                  class="event-year-clear"
                  title="清空年份"
                  aria-label="清空年份"
                  @click="clearYear"
                >
                  <X :size="11" />
                </button>
                <span v-else-if="solarYearText.trim()" class="event-year-suffix">年</span>
              </div>
              <select v-model.number="solarMonth" class="event-select" aria-label="公历月份">
                <option v-for="m in solarMonthOptions" :key="m" :value="m">{{ m }}月</option>
              </select>
              <select v-model.number="solarDay" class="event-select" aria-label="公历日期">
                <option v-for="d in solarDayOptions" :key="d" :value="d">{{ d }}日</option>
              </select>
            </div>

            <div v-else class="event-date-row">
              <div class="event-year-wrap">
                <input
                  v-model="lunarYearText"
                  type="text"
                  inputmode="numeric"
                  maxlength="4"
                  class="event-input event-year-input"
                  :class="{ 'has-clear': isYearOptional && lunarYearText.trim() }"
                  :placeholder="isYearOptional ? '年份选填' : '年份'"
                  aria-label="农历年份"
                  @input="onYearInput"
                  @blur="normalizeYearOnBlur"
                />
                <button
                  v-if="isYearOptional && lunarYearText.trim()"
                  type="button"
                  class="event-year-clear"
                  title="清空年份"
                  aria-label="清空年份"
                  @click="clearYear"
                >
                  <X :size="11" />
                </button>
                <span v-else-if="lunarYearText.trim()" class="event-year-suffix">年</span>
              </div>
              <select v-model="lunarMonthKey" class="event-select" aria-label="农历月份">
                <option v-for="opt in lunarMonthOptions" :key="opt.key" :value="opt.key">{{ opt.label }}</option>
              </select>
              <select v-model.number="lunarDay" class="event-select" aria-label="农历日期">
                <option v-for="opt in lunarDayOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
              </select>
            </div>

            <div class="event-date-preview">{{ crossCalendarPreview }}</div>
          </div>

          <div class="event-field">
            <label class="event-label" for="custom-event-note">备注（可选）</label>
            <input
              id="custom-event-note"
              v-model="note"
              type="text"
              class="event-input"
              :maxlength="MAX_EVENT_NOTE_LEN"
              placeholder="例如：提前订蛋糕、准备礼物"
              autocomplete="off"
            />
          </div>

          <p v-if="errorMsg" class="event-error">{{ errorMsg }}</p>

          <div class="event-modal-footer">
            <div v-if="isEditMode" class="event-delete-zone">
              <button
                type="button"
                class="event-delete-btn"
                :class="{ confirming: confirmDelete }"
                @click="handleDelete"
              >
                <Trash2 :size="13" />
                <span>{{ confirmDelete ? '确认删除' : '删除' }}</span>
              </button>
              <button
                v-if="confirmDelete"
                type="button"
                class="event-cancel-delete"
                @click="confirmDelete = false"
              >取消</button>
            </div>

            <div class="event-footer-actions">
              <button type="button" class="event-btn event-btn-ghost" @click="emit('close')">取消</button>
              <button type="submit" class="event-btn event-btn-primary">保存</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </Teleport>
</template>

<style>
.custom-event-backdrop {
  position: fixed;
  inset: 0;
  z-index: 1100;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: var(--event-modal-backdrop, rgba(15, 23, 42, 0.34));
  animation: customEventFadeIn 0.16s ease;
  font-family: var(--he-font-body, "PingFang SC", "Microsoft YaHei", sans-serif);
}

@keyframes customEventFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

.custom-event-modal {
  width: 344px;
  max-width: calc(100vw - 24px);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  background: var(--panel-bg, #ffffff);
  color: var(--text-color, #1f2937);
  border: var(--he-border-width, 1px) solid var(--border-color, rgba(0, 0, 0, 0.1));
  border-radius: var(--he-radius-md, 12px);
  box-shadow: var(--he-surface-highlight, none), var(--he-shadow-lg, 0 16px 36px rgba(0, 0, 0, 0.2));
  backdrop-filter: var(--he-backdrop, none);
  -webkit-backdrop-filter: var(--he-backdrop, none);
  animation: customEventSlideIn 0.18s cubic-bezier(0.2, 0.8, 0.2, 1);
}

@keyframes customEventSlideIn {
  from { opacity: 0; transform: translateY(6px) scale(0.98); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}

.event-modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  border-bottom: 1px solid var(--almanac-soft-line, var(--border-color));
}

.event-modal-title {
  margin: 0;
  font-family: var(--he-font-display, var(--he-font-body));
  font-size: 0.96rem;
  font-weight: 600;
  color: var(--he-ink, var(--text-color));
}

.event-modal-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--secondary-text);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}

.event-modal-close:hover {
  background: var(--hover-bg);
  color: var(--text-color);
}

.event-modal-body {
  padding: 14px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.event-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.event-field-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.event-label-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.event-label {
  font-size: 0.74rem;
  font-weight: 500;
  color: var(--secondary-text);
}

.event-label-tip {
  font-size: 0.66rem;
  color: var(--secondary-text);
  opacity: 0.8;
}

.event-input,
.event-select {
  width: 100%;
  box-sizing: border-box;
  height: 32px;
  padding: 0 10px;
  font-size: 0.82rem;
  color: var(--text-color);
  background: var(--bg-color);
  border: 1px solid var(--border-color);
  border-radius: var(--he-radius-sm, 7px);
  outline: none;
  transition: border-color 0.15s;
  font-family: inherit;
}

.event-input::placeholder {
  color: var(--secondary-text);
  opacity: 0.65;
}

.event-input:focus,
.event-select:focus {
  border-color: var(--primary-color);
}

.event-select {
  padding: 0 6px;
  cursor: pointer;
}

.event-segmented {
  display: flex;
  gap: 4px;
  padding: 3px;
  background: var(--hover-bg);
  border-radius: var(--he-radius-sm, 8px);
  border: 1px solid var(--almanac-soft-line, var(--border-color));
}

.event-seg-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--secondary-text);
  font-size: 0.76rem;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
  white-space: nowrap;
  font-family: inherit;
}

.event-seg-btn:hover {
  color: var(--text-color);
}

.event-seg-btn.active {
  background: var(--primary-color);
  color: var(--on-primary, #ffffff);
  font-weight: 500;
}

.event-date-row {
  display: grid;
  grid-template-columns: 1.08fr 1fr 0.92fr;
  gap: 6px;
}

.event-year-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.event-year-input {
  padding-right: 22px;
  font-variant-numeric: tabular-nums;
}

.event-year-input::placeholder {
  font-size: 0.74rem;
}

.event-year-suffix {
  position: absolute;
  right: 8px;
  font-size: 0.74rem;
  color: var(--secondary-text);
  pointer-events: none;
}

.event-year-clear {
  position: absolute;
  right: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--secondary-text);
  opacity: 0.7;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s, opacity 0.15s;
}

.event-year-clear:hover {
  opacity: 1;
  background: var(--hover-bg);
  color: var(--text-color);
}

.event-date-preview {
  font-size: 0.72rem;
  color: var(--almanac-gold, var(--accent-color));
  padding: 4px 8px;
  border-radius: 6px;
  background: var(--almanac-board-bg, var(--hover-bg));
}

.event-error {
  margin: 0;
  font-size: 0.74rem;
  color: var(--error-color, #dc2626);
}

.event-modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 4px;
  padding-top: 10px;
  border-top: 1px solid var(--almanac-soft-line, var(--border-color));
}

.event-delete-zone {
  display: flex;
  align-items: center;
  gap: 6px;
}

.event-delete-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 8px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--secondary-text);
  font-size: 0.74rem;
  cursor: pointer;
  transition: all 0.15s;
  font-family: inherit;
}

.event-delete-btn:hover {
  color: var(--error-color, #dc2626);
  background: var(--hover-bg);
}

.event-delete-btn.confirming {
  background: var(--error-color, #dc2626);
  color: #ffffff;
}

.event-cancel-delete {
  padding: 4px 6px;
  border: none;
  background: transparent;
  color: var(--secondary-text);
  font-size: 0.72rem;
  cursor: pointer;
  font-family: inherit;
}

.event-cancel-delete:hover {
  color: var(--text-color);
}

.event-footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.event-btn {
  height: 30px;
  padding: 0 14px;
  border-radius: var(--he-radius-sm, 7px);
  font-size: 0.78rem;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.15s, border-color 0.15s, background-color 0.15s;
  font-family: inherit;
}

.event-btn-ghost {
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--text-color);
}

.event-btn-ghost:hover {
  background: var(--hover-bg);
}

.event-btn-primary {
  border: 1px solid var(--he-primary-border, var(--primary-color));
  background: var(--primary-color);
  color: var(--on-primary, #ffffff);
}

.event-btn-primary:hover {
  opacity: 0.9;
}
</style>
