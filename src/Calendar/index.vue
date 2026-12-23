<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue';
import dayjs from 'dayjs';
import { SolarDay, LunarDay, SolarTerm, LegalHoliday, SolarFestival, LunarFestival, Taboo, PengZu, FetusDay } from 'tyme4ts';
import { ChevronLeft, ChevronRight, Palette, Settings, Github, ExternalLink, User, Sun, Moon, Monitor, CalendarDays, CloudSun, Search, LocateFixed, GripVertical, X, Sparkles, Plus, Pencil, Trash2, Heart, Cake, Flag } from 'lucide-vue-next';
import { useTheme } from '@heshe/theme/vue';
import { projectConfig } from '../config';
import { searchLocations, fetchWeatherData, autoLocateAndFetch, resolveLocation, describeWeatherError } from '../services/weather-service.js'
import { getTempColor } from '../services/weather-models.js'
import { getUserCaiyunToken, setUserCaiyunToken, getUserAmapKey, setUserAmapKey } from '../services/weather-api.js'
import {
  CUSTOM_EVENTS_STORAGE_KEY,
  parseCustomEventsStorage,
  serializeCustomEventsStorage,
  formatShortTitle,
  getEventTypeLabel,
  getEventsForSolarDay,
  buildCustomEventCountdowns,
} from '../services/custom-events.js';
import CustomEventModal from './CustomEventModal.vue';

const props = defineProps(['enterAction', 'isPluginActive']);

const currentMonth = ref(dayjs());
const selectedDate = ref(dayjs());
const showYearPicker = ref(false);
const showMonthPicker = ref(false);
const showThemePicker = ref(false);
const showSettings = ref(false);
const showSolarPaletteDrawer = ref(false);
const atmosphereCanvasRef = ref(null);
let atmosphereCtrl = null;
let atmosphereLoading = null;
let atmosphereDisposed = false;

const CURATED_ATMOSPHERE_IDS = new Set([
  'solar-jingzhe',
  'solar-qingming',
  'solar-dashu',
  'solar-hanlu',
  'solar-daxue',
  'fest-spring',
  'fest-lantern',
  'fest-dragon',
  'fest-midautumn',
  'easter-qianli',
  'easter-ruyao',
]);

// @heshe/theme 三轴主题系统（明暗 × 宣笺/瓷釉/墨印质感 × 传统色谱/24节气/岁时节令）
const theme = useTheme();
const currentTheme = theme.paletteId;
const colorMode = theme.mode;
const isDarkMode = theme.isDark;
const currentTexture = theme.texture;
const availableTextures = theme.textures;
const builtinPalettes = theme.palettes;
const solarPalettesBySeason = theme.solarPalettesBySeason;
const festivalPalettes = computed(() => theme.state.value.festivalPalettes || []);
const motionEnabled = computed(() => theme.state.value.motion !== 'off');
const activePaletteName = computed(() => theme.activePalette.value?.name || '');

// 统一的存储工具函数：uTools 下只写 dbStorage（随账号同步），网页端只写 localStorage
const getStorageItem = (key, defaultValue) => {
  if (window.utools && window.utools.dbStorage) {
    const value = window.utools.dbStorage.getItem(key);
    return value !== undefined && value !== null ? value : defaultValue;
  }
  return localStorage.getItem(key) || defaultValue;
};

const setStorageItem = (key, value) => {
  if (window.utools && window.utools.dbStorage) {
    window.utools.dbStorage.setItem(key, value);
    return;
  }
  localStorage.setItem(key, value);
};

const weekStartDay = ref(parseInt(getStorageItem('calendar-week-start', '0')));
const yearPickerOffset = ref(0); // 年份选择器的偏移量

// 节假日显示开关（四大分类，法定假日始终显示）
const showSolarFestivals = ref(getStorageItem('calendar-show-solar-festivals', 'true') === 'true'); // 公历现代节日
const showLunarFestivals = ref(getStorageItem('calendar-show-lunar-festivals', 'true') === 'true'); // 农历传统节日
const showInternationalFestivals = ref(getStorageItem('calendar-show-international-festivals', 'true') === 'true'); // 国际节日
const showSolarTerms = ref(getStorageItem('calendar-show-solar-terms', 'true') === 'true'); // 二十四节气
const showWeather = ref(getStorageItem('calendar-show-weather', 'false') === 'true'); // 天气显示开关（默认关闭）
const isUtools = ref(!!window.utools); // 是否在 uTools 环境
const showFestivalPanel = ref(false); // 节日配置面板展开状态

// 节日弹出卡片状态
const showFestivalCard = ref(false);
const selectedFestival = ref(null);
const festivalCardPosition = ref({ x: 0, y: 0 });

// 节日倒数列表面板状态
const showFestivalList = ref(false);
const festivalListFilter = ref('all'); // 'all' | 'custom' | 'festival'
const festivalSearchQuery = ref('');

// 自定义纪念日状态（uTools 下随 dbStorage 云同步，网页端存 localStorage）
const customEvents = ref(parseCustomEventsStorage(getStorageItem(CUSTOM_EVENTS_STORAGE_KEY, '')));
const showEventModal = ref(false);
const editingEvent = ref(null);
const eventModalInitialDate = ref(null);
const pendingDeleteEventId = ref('');
const todayStamp = ref(dayjs().format('YYYY-MM-DD'));

const persistCustomEvents = () => {
  setStorageItem(CUSTOM_EVENTS_STORAGE_KEY, serializeCustomEventsStorage(customEvents.value));
};

// 国际节日数据（公历）- tyme4ts不包含这些，需手动定义
const internationalFestivals = {
  '2-14': '情人节',
  '4-1': '愚人节',
  '8-15': '日本投降日',
  '9-3': '抗战胜利纪念日',
  '10-31': '万圣节',
  '11-11': '光棍节',
  '12-24': '平安夜',
  '12-25': '圣诞节',
};

// 补充农历节日（非闰月；inCountdown 控制是否进入倒数列表）
const extraLunarFestivals = {
  '10-1': { name: '寒衣节', inCountdown: false },
  '10-15': { name: '下元节', inCountdown: false },
  '12-23': { name: '北方小年', inCountdown: true },
  '12-24': { name: '南方小年', inCountdown: true },
};

// 补充国内公历纪念日/主题日（仅在日历与当日详情显示，不进倒数、省略简介）
const extraSolarFestivals = {
  '3-15': '消费者权益日',
  '7-1': '香港回归纪念日',
  '7-7': '七七事变纪念日',
  '9-18': '九一八事变纪念日',
  '10-24': '程序员节',
  '12-13': '国家公祭日',
  '12-20': '澳门回归纪念日',
};

// 补充国际主题日（仅在日历与当日详情显示，不进倒数、省略简介）
const extraInternationalFestivals = {
  '4-22': '世界地球日',
  '4-23': '世界读书日',
  '5-12': '国际护士节',
};

// 日历格子中的节日缩写（格子空间有限用短名，详情面板显示完整名）
const festivalShortNames = {
  '日本投降日': '日本投降',
  '抗战胜利纪念日': '抗战胜利',
  '消费者权益日': '消费者日',
  '香港回归纪念日': '香港回归',
  '澳门回归纪念日': '澳门回归',
  '七七事变纪念日': '七七事变',
  '九一八事变纪念日': '九一八',
  '国家公祭日': '公祭日',
  '世界地球日': '地球日',
  '世界读书日': '读书日',
  '国际护士节': '护士节',
};

// 节日简介数据
const festivalDescriptions = {
  // 农历传统节日
  '春节': '中华民族最隆重的传统佳节，象征团圆与新年新气象',
  '元宵节': '正月十五闹元宵，赏花灯、吃汤圆、猜灯谜',
  '龙抬头': '二月二龙抬头，民间理发、祭龙祈雨的传统节日',
  '上巳节': '三月三踏青节，古时水边祓禊、曲水流觞的日子',
  '清明节': '扫墓祭祖、踏青郊游，缅怀先人的传统节日',
  '端午节': '五月初五纪念屈原，赛龙舟、吃粽子、挂艾草',
  '七夕': '牛郎织女相会日，中国传统的情人节',
  '中元节': '七月十五祭祀祖先，民间俗称鬼节',
  '中秋节': '八月十五月圆人团圆，赏月、吃月饼',
  '重阳节': '九月初九登高望远，敬老爱老的传统节日',
  '腊八': '腊月初八喝腊八粥，年味渐浓的开始',
  '北方小年': '腊月廿三北方小年，祭灶神、扫尘迎新年',
  '南方小年': '腊月廿四南方小年，祭灶扫尘、备年货迎新春',
  '除夕': '一年最后一天，阖家团圆守岁迎新',
  // 公历现代节日
  '元旦': '公历新年第一天，世界多数国家的法定假日',
  '妇女节': '国际劳动妇女节，庆祝女性权益与成就',
  '植树节': '倡导植树造林，绿化祖国的纪念日',
  '劳动节': '国际劳动节，纪念全世界劳动人民的节日',
  '青年节': '纪念五四运动，中国青年的节日',
  '儿童节': '国际儿童节，保障儿童权益的纪念日',
  '建党节': '中国共产党成立纪念日',
  '建军节': '中国人民解放军建军纪念日',
  '教师节': '尊师重教，感恩教师的节日',
  '国庆节': '中华人民共和国成立纪念日',
  // 抗战纪念日
  '日本投降日': '1945年8月15日，日本宣布接受《波茨坦公告》无条件投降',
  '抗战胜利纪念日': '9月3日中国人民抗日战争胜利纪念日，铭记历史、缅怀先烈',
  // 国际节日
  '情人节': '西方传统情人节，表达爱意的浪漫日子',
  '愚人节': '西方民间节日，相互开玩笑的欢乐日',
  '母亲节': '感恩母亲的节日，五月第二个星期日',
  '父亲节': '感恩父亲的节日，六月第三个星期日',
  '万圣节': '西方传统节日，孩子们装扮讨糖的狂欢夜',
  '光棍节': '源自中国的购物狂欢节，单身者的节日',
  '感恩节': '美国传统节日，家人团聚感恩的日子',
  '平安夜': '圣诞节前夕，西方重要的家庭团聚时刻',
  '圣诞节': '纪念耶稣诞生的西方重要节日',
  // 二十四节气
  '立春': '春季开始，万物复苏，一年农事之始',
  '雨水': '降雨开始增多，气温回升，春耕备播',
  '惊蛰': '春雷始鸣，蛰虫惊醒，万物萌动',
  '春分': '昼夜平分，春暖花开，农耕繁忙',
  '清明': '天清气明，祭祖扫墓，踏青时节',
  '清明节': '天清气明，祭祖扫墓，踏青时节',
  '谷雨': '雨生百谷，播种移苗，春茶采摘',
  '立夏': '夏季开始，万物繁茂，农作物生长旺季',
  '小满': '麦类等夏熟作物籽粒开始饱满',
  '芒种': '有芒作物成熟，抢收抢种最忙时节',
  '夏至': '白昼最长，阳气至极，盛夏来临',
  '小暑': '天气开始炎热，但尚未到最热时候',
  '大暑': '一年中最热的时期，酷暑难耐',
  '立秋': '秋季开始，暑去凉来，收获季节',
  '处暑': '暑气渐消，秋意渐浓，早晚转凉',
  '白露': '天气转凉，露水凝结，秋高气爽',
  '秋分': '昼夜平分，秋色正浓，丰收时节',
  '寒露': '露气寒冷，秋深渐寒，菊花盛开',
  '霜降': '天气渐寒，初霜出现，深秋时节',
  '立冬': '冬季开始，万物收藏，准备过冬',
  '小雪': '开始降雪，但雪量不大，天气寒冷',
  '大雪': '降雪量增大，天寒地冻，银装素裹',
  '冬至': '白昼最短，数九寒天，吃饺子习俗',
  '小寒': '天气渐寒，但未到最冷，腊梅初放',
  '大寒': '一年中最冷时期，年关将至',
};

// 获取节日简介
const getFestivalDescription = (name) => {
  return festivalDescriptions[getNormalizedFestivalName(name)] || festivalDescriptions[name] || '';
};

// 动态计算的西方节日（如母亲节、父亲节、感恩节）
const getDynamicInternationalFestival = (year, month, day) => {
  // 母亲节：5月第二个星期日
  if (month === 5) {
    const firstDay = new Date(year, 4, 1).getDay();
    const motherDay = firstDay === 0 ? 8 : (14 - firstDay + 1);
    if (day === motherDay) return '母亲节';
  }
  // 父亲节：6月第三个星期日
  if (month === 6) {
    const firstDay = new Date(year, 5, 1).getDay();
    const fatherDay = firstDay === 0 ? 15 : (21 - firstDay + 1);
    if (day === fatherDay) return '父亲节';
  }
  // 感恩节：11月第四个星期四
  if (month === 11) {
    const firstDay = new Date(year, 10, 1).getDay();
    const thanksDay = firstDay <= 4 ? (22 + (4 - firstDay)) : (29 - firstDay + 4);
    if (day === thanksDay) return '感恩节';
  }
  return null;
};

// 获取国际节日（includeMinor 为 true 时包含仅日历显示的主题日）
const getInternationalFestivals = (year, month, day, { includeMinor = false } = {}) => {
  const key = `${month}-${day}`;
  const list = [];
  if (internationalFestivals[key]) list.push(internationalFestivals[key]);
  const dynamic = getDynamicInternationalFestival(year, month, day);
  if (dynamic && !list.includes(dynamic)) list.push(dynamic);
  if (includeMinor && extraInternationalFestivals[key] && !list.includes(extraInternationalFestivals[key])) {
    list.push(extraInternationalFestivals[key]);
  }
  return list;
};

// 获取补充农历节日（仅非闰月触发）
const getExtraLunarFestival = (lunarDay) => {
  const lunarMonth = lunarDay.getLunarMonth();
  if (lunarMonth.isLeap()) return null;
  return extraLunarFestivals[`${lunarMonth.getMonth()}-${lunarDay.getDay()}`] || null;
};

// 节日名称标准化映射（用于合并相似节日）
const festivalNameMap = {
  // 清明相关
  '清明': '清明节',
  '清明节': '清明节',
  // 冬至相关
  '冬至': '冬至',
  '冬至节': '冬至',
  // 七夕相关
  '七夕': '七夕',
  '七夕节': '七夕',
  // 龙抬头相关
  '龙头节': '龙抬头',
  '龙抬头': '龙抬头',
  // 腊八相关
  '腊八节': '腊八',
  '腊八': '腊八',
  // 劳动节相关
  '劳动节': '劳动节',
  '五一劳动节': '劳动节',
  '国际劳动节': '劳动节',
  // 国庆相关
  '国庆节': '国庆节',
  '国庆': '国庆节',
  // 端午相关
  '端午节': '端午节',
  '端午': '端午节',
  // 中秋相关
  '中秋节': '中秋节',
  '中秋': '中秋节',
  // 春节相关
  '春节': '春节',
  // 元旦相关
  '元旦': '元旦',
  '元旦节': '元旦',
  // 妇女节相关
  '三八妇女节': '妇女节',
  '国际妇女节': '妇女节',
  '妇女节': '妇女节',
  // 儿童节相关
  '六一儿童节': '儿童节',
  '国际儿童节': '儿童节',
  '儿童节': '儿童节',
  // 青年节相关
  '五四青年节': '青年节',
  '青年节': '青年节',
};

// 获取标准化的节日名称
const getNormalizedFestivalName = (name) => {
  return festivalNameMap[name] || name;
};

// 检查两个节日名称是否相同（考虑别名）
const isSameFestival = (name1, name2) => {
  return getNormalizedFestivalName(name1) === getNormalizedFestivalName(name2);
};

// 计算已选节日类型数量（不含法定假日，法定假日始终显示）
const selectedFestivalCount = computed(() => {
  let count = 0;
  if (showSolarFestivals.value) count++;
  if (showLunarFestivals.value) count++;
  if (showInternationalFestivals.value) count++;
  if (showSolarTerms.value) count++;
  return count;
});

const years = computed(() => {
  const currentYear = currentMonth.value.year();
  const start = currentYear - 100 + yearPickerOffset.value; // 前100年
  const result = [];
  for (let i = 0; i < 12; i++) { // 一次显示12个年份（3x4网格）
    const year = start + i;
    if (year >= currentYear - 100 && year <= currentYear + 20) {
      result.push(year);
    }
  }
  return result;
});

const months = [
  { value: 0, label: '一月' },
  { value: 1, label: '二月' },
  { value: 2, label: '三月' },
  { value: 3, label: '四月' },
  { value: 4, label: '五月' },
  { value: 5, label: '六月' },
  { value: 6, label: '七月' },
  { value: 7, label: '八月' },
  { value: 8, label: '九月' },
  { value: 9, label: '十月' },
  { value: 10, label: '十一月' },
  { value: 11, label: '十二月' },
];

// 获取四时流转对应的当前动态主题名称（岁时节令或节气）
const dynamicThemeName = computed(() => {
  const autoItem = builtinPalettes.value.find((p) => p.id === 'auto');
  return autoItem?.displayName || '四时流转';
});

// 农历月份传统称呼：正月、冬月、腊月（兼容闰月）
const LUNAR_MONTH_ALIASES = {
  1: '正月',
  11: '冬月',
  12: '腊月',
};

const formatLunarMonthName = (lunarMonth) => {
  const baseName = LUNAR_MONTH_ALIASES[lunarMonth.getMonth()] || lunarMonth.getName().replace(/^闰/, '');
  return lunarMonth.isLeap() ? `闰${baseName}` : baseName;
};

let lastThemeDateKey = dayjs().format('YYYY-MM-DD');
let midnightThemeTimer = null;

const refreshAutoThemeIfDateChanged = () => {
  const todayKey = dayjs().format('YYYY-MM-DD');
  if (todayKey === lastThemeDateKey) return;
  lastThemeDateKey = todayKey;
  todayStamp.value = todayKey;
  theme.manager.refresh();
};

const scheduleMidnightThemeRefresh = () => {
  if (midnightThemeTimer) {
    clearTimeout(midnightThemeTimer);
    midnightThemeTimer = null;
  }
  const now = new Date();
  const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  const delay = Math.max(1000, nextMidnight.getTime() - now.getTime());
  midnightThemeTimer = setTimeout(() => {
    refreshAutoThemeIfDateChanged();
    scheduleMidnightThemeRefresh();
  }, delay);
};

const handleThemeVisibilityChange = () => {
  if (document.visibilityState === 'visible') {
    refreshAutoThemeIfDateChanged();
  }
  syncFestivalTicker();
};

const isSolarOrFestivalLocked = computed(() => {
  const id = currentTheme.value || '';
  return id.startsWith('solar-') || id.startsWith('fest-') || id.startsWith('easter-');
});

const switchTheme = (themeId) => {
  theme.setPalette(themeId);
  showThemePicker.value = false;
};

const switchColorMode = (mode) => {
  theme.setMode(mode);
};

const switchTexture = (textureId) => {
  theme.setTexture(textureId);
};

const toggleMotion = () => {
  theme.manager.toggleMotion();
};

const setPreviewPalette = (paletteId) => {
  theme.setPreview(paletteId);
};

const clearPreviewPalette = () => {
  theme.clearPreview();
};

const syncAtmosphere = () => {
  const pluginActive = props.isPluginActive !== false;
  const activePalette = theme.activePalette.value;
  const shouldRun =
    motionEnabled.value &&
    pluginActive &&
    CURATED_ATMOSPHERE_IDS.has(activePalette?.cssId);

  if (!atmosphereCtrl) {
    if (!shouldRun || !atmosphereCanvasRef.value || atmosphereDisposed) return;
    if (!atmosphereLoading) {
      atmosphereLoading = import('@heshe/theme/atmosphere')
        .then(({ createAtmosphere }) => {
          if (atmosphereDisposed || !atmosphereCanvasRef.value) return;
          atmosphereCtrl = createAtmosphere(atmosphereCanvasRef.value, {
            enabled: motionEnabled.value && props.isPluginActive !== false,
          });
          syncAtmosphere();
        })
        .catch(() => {
          atmosphereLoading = null;
        });
    }
    return;
  }

  atmosphereCtrl.setEnabled(motionEnabled.value && pluginActive);
  atmosphereCtrl.setScene(activePalette, isDarkMode.value);
};

// Generate calendar days
const calendarDays = computed(() => {
  const startOfMonth = currentMonth.value.startOf('month');
  
  // Calculate the first day of the calendar grid
  const firstDayOfWeek = startOfMonth.day();
  const daysToSubtract = (firstDayOfWeek - weekStartDay.value + 7) % 7;
  const start = startOfMonth.subtract(daysToSubtract, 'day');
  
  const days = [];
  
  // Create 6 weeks (42 days)
  for (let i = 0; i < 42; i++) {
    const date = start.add(i, 'day');
    
    // 使用 tyme4ts API
    const solarDay = SolarDay.fromYmd(date.year(), date.month() + 1, date.date());
    const lunarDay = solarDay.getLunarDay();
    
    // 法定假日（始终获取，用于显示休/班标记）
    const legalHoliday = solarDay.getLegalHoliday();
    
    // 公历现代节日（含补充纪念日/主题日）
    const solarFestival = showSolarFestivals.value ? solarDay.getFestival() : null;
    const extraSolarFestival = showSolarFestivals.value ? extraSolarFestivals[`${date.month() + 1}-${date.date()}`] || null : null;
    
    // 农历传统节日（含补充民俗节日）
    const lunarFestival = showLunarFestivals.value ? lunarDay.getFestival() : null;
    const extraLunarFestival = showLunarFestivals.value ? getExtraLunarFestival(lunarDay) : null;
    
    // 国际节日（含补充国际主题日）
    const internationalFestivalList = showInternationalFestivals.value
      ? getInternationalFestivals(date.year(), date.month() + 1, date.date(), { includeMinor: true })
      : [];
    
    // 节气（只在节气日当天显示）
    const termDay = solarDay.getTermDay();
    const isTermDay = termDay.getDayIndex() === 0; // 第0天表示正好是节气日
    const solarTermName = isTermDay ? termDay.getSolarTerm().getName() : '';
    const displaySolarTerm = showSolarTerms.value ? solarTermName : '';
    
    // 获取农历月和日的中文名称（提前获取，用于节日详情）
    const lunarMonth = lunarDay.getLunarMonth();
    const lunarDayName = lunarDay.getName(); // 如 "初一"、"十五"
    const lunarMonthName = formatLunarMonthName(lunarMonth); // 如 "正月"、"冬月"、"腊月"
    const lunarDateDisplay = `${lunarMonthName}${lunarDayName}`;
    const solarDateDisplay = `${date.month() + 1}月${date.date()}日`;
    
    // 合并所有节日用于详情显示（去重）
    const allFestivalsForDetail = [];
    const addedNames = new Set();
    
    const addToDetail = (festival) => {
      const normalizedName = getNormalizedFestivalName(festival.name);
      if (!addedNames.has(normalizedName)) {
        addedNames.add(normalizedName);
        allFestivalsForDetail.push({ ...festival, name: normalizedName });
      }
    };
    
    if (lunarFestival) addToDetail({ name: lunarFestival.getName(), type: 'lunar', dateStr: lunarDateDisplay });
    if (extraLunarFestival) addToDetail({ name: extraLunarFestival.name, type: 'lunar', dateStr: lunarDateDisplay });
    if (solarFestival) addToDetail({ name: solarFestival.getName(), type: 'solar', dateStr: solarDateDisplay });
    if (extraSolarFestival) addToDetail({ name: extraSolarFestival, type: 'solar', dateStr: solarDateDisplay });
    if (solarTermName) addToDetail({ name: solarTermName, type: 'term', dateStr: solarDateDisplay });
    internationalFestivalList.forEach((name) => addToDetail({ name, type: 'international', dateStr: solarDateDisplay }));
    
    // 日历格子显示优先级：农历传统节日 > 公历现代节日 > 节气 > 国际节日 > 自定义纪念日
    // 当天命中多项时，在格子里按序轮播上下滑动切换
    const displayLabels = [];
    const seenDisplayNames = new Set();
    const pushFestivalLabel = (rawName) => {
      if (!rawName) return;
      const normalized = getNormalizedFestivalName(rawName);
      if (seenDisplayNames.has(normalized)) return;
      seenDisplayNames.add(normalized);
      displayLabels.push({
        text: festivalShortNames[normalized] || normalized,
        fullName: normalized,
        isCustom: false,
      });
    };

    if (showLunarFestivals.value && lunarFestival) pushFestivalLabel(lunarFestival.getName());
    if (showLunarFestivals.value && extraLunarFestival) pushFestivalLabel(extraLunarFestival.name);
    if (showSolarFestivals.value && solarFestival) pushFestivalLabel(solarFestival.getName());
    if (showSolarFestivals.value && extraSolarFestival) pushFestivalLabel(extraSolarFestival);
    if (showSolarTerms.value && solarTermName) pushFestivalLabel(solarTermName);
    if (showInternationalFestivals.value) {
      internationalFestivalList.forEach((name) => pushFestivalLabel(name));
    }

    // lunarText 用于日历格子显示
    const lunarText = lunarDayName === '初一' ? lunarMonthName : lunarDayName;
    const dayCustomEvents = getEventsForSolarDay(
      customEvents.value,
      date.year(),
      date.month() + 1,
      date.date(),
      lunarDay,
    );
    for (const item of dayCustomEvents) {
      const shortTitle = formatShortTitle(item.event.title, 4);
      displayLabels.push({
        text: shortTitle,
        fullName: item.event.title,
        isCustom: true,
      });
    }

    const displayFestival = displayLabels.find((l) => !l.isCustom)?.text || '';
    const displayCustomEvent = !displayFestival && dayCustomEvents.length > 0
      ? formatShortTitle(dayCustomEvents[0].event.title, 4)
      : '';
    const cellTooltip = (displayLabels.length > 1 || dayCustomEvents.length > 0)
      ? displayLabels.map((l) => l.fullName).join('、')
      : '';
    
    days.push({
      date,
      solarDay,
      lunarDay,
      isCurrentMonth: date.month() === currentMonth.value.month(),
      isToday: date.isSame(dayjs(), 'day'),
      isSelected: date.isSame(selectedDate.value, 'day'),
      lunarText: lunarText,
      displayFestival: displayFestival, // 日历格子显示的节日（按优先级）
      displayCustomEvent, // 无节日时底栏显示的纪念日简称（最多4字）
      displayLabels, // 当天可轮播的节日与纪念日列表
      customEvents: dayCustomEvents, // 当天命中的自定义纪念日
      customEventTooltip: cellTooltip,
      allFestivals: allFestivalsForDetail, // 所有节日（用于详情显示）
      holiday: legalHoliday ? { name: legalHoliday.getName(), isWork: legalHoliday.isWork() } : null,
    });
  }
  return days;
});

const baseWeekDays = ['日', '一', '二', '三', '四', '五', '六'];
const weekDays = computed(() => {
  const days = [...baseWeekDays];
  if (weekStartDay.value === 1) {
    const sun = days.shift();
    days.push(sun);
  }
  return days;
});

// 月份切换的过渡动画方向
// 'slide-up/down' 竖向翻页（滚轮），'slide-left/right' 横向翻页（箭头），'month-fade' 跳转
const transitionName = ref('slide-up');

// 统一的月份切换入口：delta 为月份增量，axis 决定滑动轴向（'v' 上下 / 'h' 左右）
const goMonth = (delta, axis = 'v') => {
  if (delta === 0) return;
  if (axis === 'h') {
    transitionName.value = delta > 0 ? 'slide-left' : 'slide-right';
  } else {
    transitionName.value = delta > 0 ? 'slide-up' : 'slide-down';
  }
  currentMonth.value = currentMonth.value.add(delta, 'month');
};

// 跳转到任意月份（无方向语义，使用淡入淡出）
const jumpMonth = (updater) => {
  transitionName.value = 'month-fade';
  updater();
};

const nextMonth = () => goMonth(1, 'h');
const prevMonth = () => goMonth(-1, 'h');

const goToday = () => {
  transitionName.value = 'month-fade';
  currentMonth.value = dayjs();
  selectedDate.value = dayjs();
};

const selectYear = (year) => {
  jumpMonth(() => { currentMonth.value = currentMonth.value.year(year); });
  showYearPicker.value = false;
  
  // 下次打开时，定位到选中年份的页，并且选中年份在中间
  // 不立即重置，等下次toggleYearPicker时再重新计算
};

const selectMonth = (monthValue) => {
  jumpMonth(() => { currentMonth.value = currentMonth.value.month(monthValue); });
  showMonthPicker.value = false;
};

const toggleYearPicker = () => {
  showYearPicker.value = !showYearPicker.value;
  showMonthPicker.value = false;
  showThemePicker.value = false;
  showSettings.value = false;
  showFestivalList.value = false;
  closeFestivalCard();
  
  if (showYearPicker.value) {
    // 打开时，让当前年份在页面中间（第6-7个位置）
    const currentYear = currentMonth.value.year();
    const baseYear = currentYear - 100; // 最小年份
    const totalOffset = currentYear - baseYear; // 当前年份相对位置
    
    // 让当前年份显示在第6个位置（中间位置）
    yearPickerOffset.value = Math.max(0, totalOffset - 5);
  }
};

const toggleMonthPicker = () => {
  showMonthPicker.value = !showMonthPicker.value;
  showYearPicker.value = false;
  showThemePicker.value = false;
  showSettings.value = false;
  showFestivalList.value = false;
  closeFestivalCard();
};

const setWeekStartDay = (day) => {
  weekStartDay.value = day;
  setStorageItem('calendar-week-start', day.toString());
};

// 节假日显示开关控制
const toggleSolarFestivals = () => {
  showSolarFestivals.value = !showSolarFestivals.value;
  setStorageItem('calendar-show-solar-festivals', showSolarFestivals.value.toString());
};

const toggleLunarFestivals = () => {
  showLunarFestivals.value = !showLunarFestivals.value;
  setStorageItem('calendar-show-lunar-festivals', showLunarFestivals.value.toString());
};

const toggleInternationalFestivals = () => {
  showInternationalFestivals.value = !showInternationalFestivals.value;
  setStorageItem('calendar-show-international-festivals', showInternationalFestivals.value.toString());
};

const toggleFestivalPanel = () => {
  showFestivalPanel.value = !showFestivalPanel.value;
};

const toggleSolarTerms = () => {
  showSolarTerms.value = !showSolarTerms.value;
  setStorageItem('calendar-show-solar-terms', showSolarTerms.value.toString());
};

// 天气开关
const toggleWeather = () => {
  showWeather.value = !showWeather.value;
  setStorageItem('calendar-show-weather', showWeather.value.toString());
  if (showWeather.value) {
    // 首次开启天气时先提示数据来源，用户确认后再发请求
    if (!weatherNoticeAck.value) {
      weatherNoticeVisible.value = true;
      return;
    }
    if (!weatherData.value) loadWeather();
    else refreshStaleWeather();
  } else {
    weatherNoticeVisible.value = false;
  }
};

// 天气数据（多城市支持）
const MAX_WEATHER_CITIES = 5
const weatherLocations = ref([])        // [{name, locationKey, lat, lon}]
const weatherDataMap = ref({})          // { [locKey]: mapWeatherData 结果 }
const weatherErrors = ref({})           // { [locKey]: 错误文案 }
const weatherPending = ref({})          // { [locKey]: true } 正在拉取
const weatherUpdatedAt = ref({})        // { [locKey]: 时间戳 } 最近一次成功时间
const activeLocationKey = ref('')       // 当前选中城市 key
const weatherLoading = ref(false)       // 全局加载（首次定位）
const weatherError = ref('')            // 全局错误（首屏加载失败）
const locationError = ref('')           // 定位类错误（仅设置面板内手动定位失败时展示）
const weatherNextRetryAt = ref({})      // { [locKey]: 时间戳 } 失败后的冷却时间，避免频繁重试
const weatherNoticeVisible = ref(false) // 首次开启天气时的数据来源轻提示
const weatherNoticeAck = ref(getStorageItem('calendar-weather-notice-ack', 'false') === 'true')
const savedCaiyunToken = ref(getUserCaiyunToken())
const savedAmapKey = ref(getUserAmapKey())
const caiyunTokenInput = ref(savedCaiyunToken.value)
const amapKeyInput = ref(savedAmapKey.value)
const hasCustomApiKeys = computed(() => !!(savedCaiyunToken.value || savedAmapKey.value))
const showApiSettings = ref(false)      // 接口设置折叠状态（默认收起）
const showSourceNote = ref(false)       // 关于区数据说明折叠状态（默认收起）
const apiHint = ref('')

const toggleApiSettings = () => {
  showApiSettings.value = !showApiSettings.value;
};

// 数据来源说明（界面标注 + 首次提示文案保持一致）
const WEATHER_SOURCE_LABEL = '彩云天气'
const WEATHER_SOURCE_DOMAIN = 'api.caiyunapp.com'
const GEO_SOURCE_LABEL = '高德地图'
const GEO_SOURCE_DOMAIN = 'restapi.amap.com'

// 显示层：切换城市时等新数据就绪再替换，避免卡片内容闪一下旧城市名字
const displayWeatherKey = ref('')       // 当前实际显示在卡片/摘要中的城市 key
const displayWeatherData = ref(null)

const showWeatherCard = ref(false);
let weatherCardTimer = null;

// 统一的城市 key（map 键一律字符串化）
const locKey = (loc) => String(loc?.locationKey ?? `${loc?.lat}_${loc?.lon}`);

// 当前激活城市的天气数据（模板中 weatherData.xxx 引用保持不变）
const weatherData = computed(() => weatherDataMap.value[activeLocationKey.value] || null);
// 当前激活城市（找不到时回退到第一个）
const activeLocation = computed(() => weatherLocations.value.find(l => locKey(l) === activeLocationKey.value) || weatherLocations.value[0] || null);
// 自动定位到的地点名称（优先取城市名，未拉到数据时也能显示）
const weatherLocatedName = computed(() => activeLocation.value?.name || weatherData.value?.locationName || '');
// 激活城市的错误 / 是否已达城市上限 / 城市提示（仅设置面板内展示）
const activeWeatherError = computed(() => weatherErrors.value[activeLocationKey.value] || '')
const weatherLimitReached = computed(() => weatherLocations.value.length >= MAX_WEATHER_CITIES)
const locationHint = ref('')

// 当前城市的最近更新时间（用于卡片底部标注数据时效）
const weatherUpdatedText = computed(() => {
  const ts = weatherUpdatedAt.value[activeLocationKey.value]
  return ts ? dayjs(ts).format('HH:mm') : ''
})

// 天气位置存储辅助函数（多城市：数组格式）
const getSavedWeatherLocations = () => {
  try {
    const raw = getStorageItem('calendar-weather-location', '')
    if (!raw) return []
    const parsed = JSON.parse(raw)
    // 兼容旧格式：单个对象自动升级为数组
    if (Array.isArray(parsed)) return parsed
    if (parsed && parsed.locationKey) return [parsed]
    return []
  } catch { return [] }
};

const saveWeatherLocations = (list) => {
  setStorageItem('calendar-weather-location', JSON.stringify(list || []))
};

// 激活城市 key 存储辅助函数（空/未保存返回 ''）
const getSavedActiveKey = () => {
  try {
    return getStorageItem('calendar-weather-active-key', '') || ''
  } catch { return '' }
};

const saveActiveKey = (key) => {
  setStorageItem('calendar-weather-active-key', key || '')
};

const startHideWeatherCard = () => {
  weatherCardTimer = setTimeout(() => {
    showWeatherCard.value = false;
  }, 200);
};

const cancelHideWeatherCard = () => {
  if (weatherCardTimer) {
    clearTimeout(weatherCardTimer);
    weatherCardTimer = null;
  }
};

const formatForecastDate = (dateStr) => {
  const today = dayjs().startOf('day');
  const target = dayjs(dateStr, 'YYYY-MM-DD');
  const diff = target.diff(today, 'day');
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === 2) return '后天';
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return weekdays[target.day()];
};

// 将显示层同步到当前激活城市（用于删除城市、初始化等场景）
const syncDisplayWeather = () => {
  const key = activeLocationKey.value;
  displayWeatherKey.value = key;
  displayWeatherData.value = weatherDataMap.value[key] || null;
};

// 监听当前激活城市的数据更新，保持显示层同步
watch(() => weatherDataMap.value[activeLocationKey.value], (data) => {
  if (data && activeLocationKey.value === displayWeatherKey.value) {
    displayWeatherData.value = data;
  }
});

// 数据转换：将 service 层返回的天气数据映射为组件内部格式
const mapWeatherData = (data) => ({
  temp: data.current?.temp,
  feelsLike: data.current?.feelsLike,
  humidity: data.current?.humidity,
  desc: data.current?.weather,
  windSpeed: data.current?.windSpeed,
  windDir: data.current?.windDir,
  icon: data.current?.icon,
  aqi: data.current?.aqi,
  locationName: data.locationName,
  sunRise: data.daily?.[0]?.sunRise || '',
  sunSet: data.daily?.[0]?.sunSet || '',
  forecast: data.daily?.slice(1, 4).map(d => ({
    date: d.date,
    maxTemp: d.maxTemp,
    minTemp: d.minTemp,
    desc: d.weatherDay,
    icon: d.icon
  })),
  hourly: data.hourly?.slice(0, 24).map(h => ({
    hour: h.hour,
    temp: h.temp,
    desc: h.weather,
    icon: h.icon
  }))
});

// 单城市请求去重：并发切换/刷新同一城市只发一次请求
const weatherInFlight = new Map()

// 天气数据有效期（毫秒）：超过后按需刷新
const WEATHER_TTL = 10 * 60 * 1000
// 失败后的冷却时间（毫秒），避免短时间内反复打第三方接口
const WEATHER_RETRY_COOLDOWN = 60 * 1000

const patchMap = (target, key, value) => {
  const next = { ...target.value }
  if (value === undefined) delete next[key]
  else next[key] = value
  target.value = next
}

// 拉取单个城市的天气并写入 weatherDataMap
const fetchWeatherFor = (location) => {
  const key = locKey(location)
  if (weatherInFlight.has(key)) return weatherInFlight.get(key)
  patchMap(weatherPending, key, true)
  const request = fetchWeatherData(location)
    .then(data => {
      const mapped = mapWeatherData(data)
      weatherDataMap.value[key] = mapped
      patchMap(weatherUpdatedAt, key, Date.now())
      patchMap(weatherErrors, key, undefined)
      weatherError.value = ''
      locationError.value = ''
      return mapped
    })
    .catch(err => {
      // 按失败原因给出可操作的提示，并进入冷却期，避免反复请求第三方接口
      patchMap(weatherErrors, key, describeWeatherError(err))
      patchMap(weatherNextRetryAt, key, Date.now() + WEATHER_RETRY_COOLDOWN)
      throw err
    })
    .finally(() => {
      weatherInFlight.delete(key)
      patchMap(weatherPending, key, undefined)
    })
  weatherInFlight.set(key, request)
  return request
}

const fetchWeather = async () => {
  if (!showWeather.value) return;
  weatherLoading.value = true;
  weatherError.value = '';
  try {
    if (weatherLocations.value.length === 0) {
      // 内存列表为空：先从存储恢复已保存城市，避免自动定位/空提示覆盖用户已保存的数据
      const saved = getSavedWeatherLocations()
      if (saved.length > 0) {
        weatherLocations.value = saved
        // 优先恢复持久化的激活城市；不存在则回退到第一个
        const savedActiveKey = getSavedActiveKey()
        const target = saved.find(l => locKey(l) === savedActiveKey) || saved[0]
        activeLocationKey.value = locKey(target)
        if (!saved.some(l => locKey(l) === savedActiveKey)) saveActiveKey(activeLocationKey.value)
        syncDisplayWeather()
      } else if (!isUtools.value) {
        // 没有已添加城市：网页版静默尝试自动定位；若失败/超时则安静回退至「搜索城市以开启天气」，不在顶栏报红
        try {
          const result = await autoLocateAndFetch()
          const location = result.location
          const key = locKey(location)
          weatherLocations.value = [{ ...location }]
          activeLocationKey.value = key
          saveWeatherLocations(weatherLocations.value)
          saveActiveKey(key)
          if (result.weatherData) {
            const mapped = mapWeatherData(result.weatherData)
            weatherDataMap.value[key] = mapped
            patchMap(weatherUpdatedAt, key, Date.now())
            patchMap(weatherErrors, key, undefined)
            weatherError.value = ''
            locationError.value = ''
            displayWeatherKey.value = key
            displayWeatherData.value = mapped
            return
          }
        } catch (autoErr) {
          console.warn('冷启动自动定位未成功，已静默回退至手动搜索:', autoErr)
          return
        }
      } else {
        return
      }
    }

    const target = activeLocation.value
    if (!target) return
    const key = locKey(target)
    if (!weatherDataMap.value[key]) {
      const mapped = await fetchWeatherFor(target)
      if (activeLocationKey.value === key) {
        displayWeatherKey.value = key
        displayWeatherData.value = mapped
      }
    }
  } catch (err) {
    console.warn('获取天气失败:', err)
    weatherError.value = describeWeatherError(err)
  } finally {
    weatherLoading.value = false;
  }
};

// 只刷新过期数据：插件激活、切换城市或手动重试时按需拉取当前城市
const refreshStaleWeather = async () => {
  if (!showWeather.value) return;
  const target = activeLocation.value;
  if (!target) return;
  const key = locKey(target);
  const now = Date.now();
  // 冷却期内不再请求
  if (now < (weatherNextRetryAt.value[key] || 0)) return;
  // 仍有新鲜数据则不重复请求
  if (weatherDataMap.value[key] && now - (weatherUpdatedAt.value[key] || 0) <= WEATHER_TTL) return;
  try {
    await fetchWeatherFor(target);
  } catch { /* 错误已记录在 weatherErrors */ }
};

// 首次加载：只拉当前激活城市，其余城市在切换时再取，避免一次性请求过多
const loadWeather = async () => {
  await fetchWeather()
};

// 天气位置搜索
const locationSearchQuery = ref('');
const locationSearchResults = ref([]);
const locationSearching = ref(false);
const locationSearchDone = ref(false);
const locationSearchRemoteUsed = ref(false);
const locationSearchError = ref('');
const locationInputFocused = ref(false);
let locationSearchTimer = null;
let locationSearchRequestId = 0;

const cancelPendingLocationSearch = () => {
  // 递增序号使已发出的请求失效，避免旧响应覆盖新关键词
  locationSearchRequestId++;
  if (locationSearchTimer) {
    clearTimeout(locationSearchTimer);
    locationSearchTimer = null;
  }
  locationSearching.value = false;
};

const handleLocationBlur = () => {
  locationInputFocused.value = false;
};

const runLocationSearch = async (query, { remote = false } = {}) => {
  const requestId = locationSearchRequestId;
  locationSearching.value = true;
  locationSearchError.value = '';
  try {
    const results = await searchLocations(query, { remote })
    if (requestId !== locationSearchRequestId) return;
    locationSearchResults.value = results.map(item => ({
      name: item.name,
      path: item.affiliation || '',
      affiliation: item.affiliation || '',
      adcode: item.adcode || '',
      locationKey: item.locationKey,
      lat: item.lat,
      lon: item.lon
    }))
    locationSearchRemoteUsed.value = remote || results.some(item => item._source === 'remote')
    locationSearchDone.value = true;
  } catch (e) {
    if (requestId === locationSearchRequestId) {
      locationSearchResults.value = [];
      locationSearchDone.value = false;
      locationSearchError.value = describeWeatherError(e);
    }
  } finally {
    if (requestId === locationSearchRequestId) locationSearching.value = false;
  }
};

const searchLocation = (query) => {
  cancelPendingLocationSearch();
  locationSearchQuery.value = query;
  locationInputFocused.value = true;
  locationSearchError.value = '';
  locationSearchDone.value = false;
  locationSearchRemoteUsed.value = false;
  if (!query || query.trim().length < 2) {
    locationSearchResults.value = [];
    return;
  }
  locationSearchTimer = setTimeout(() => {
    runLocationSearch(query, { remote: false })
  }, 350);
};

const searchLocationRemote = () => {
  const query = locationSearchQuery.value.trim();
  if (query.length < 2) return;
  cancelPendingLocationSearch();
  locationInputFocused.value = true;
  runLocationSearch(query, { remote: true });
};

const selectLocation = async (item) => {
  cancelPendingLocationSearch();
  locationSearchResults.value = []
  locationSearchQuery.value = ''
  locationSearchDone.value = false
  locationSearchError.value = ''
  locationInputFocused.value = false
  locationHint.value = ''
  weatherError.value = ''
  locationError.value = ''
  acknowledgeWeatherNotice()

  // 行政区划类结果可能没有坐标，选中时再解析一次
  let resolved = item
  if (!Number.isFinite(item.lat) || !Number.isFinite(item.lon)) {
    locationHint.value = '正在解析地点坐标…'
    try {
      resolved = await resolveLocation(item)
    } catch (err) {
      locationHint.value = describeWeatherError(err)
      return
    }
    locationHint.value = ''
  }

  const location = {
    name: resolved.name,
    locationKey: resolved.locationKey,
    lat: resolved.lat,
    lon: resolved.lon
  }
  const key = locKey(location)
  const exists = weatherLocations.value.some(l => locKey(l) === key)

  // 城市已存在则只切换激活；不存在时受数量上限约束（提示只在设置面板内出现）
  if (!exists && weatherLimitReached.value) {
    locationHint.value = `最多添加 ${MAX_WEATHER_CITIES} 个城市`
    return
  }

  if (!exists) {
    weatherLocations.value.push(location)
    saveWeatherLocations(weatherLocations.value)
  }
  await switchWeatherCity(key);
};

// 切换城市：有缓存立即切换显示；无缓存先拉数据，拿到后再替换，避免卡片闪空
const switchWeatherCity = async (key) => {
  if (!key) return
  if (activeLocationKey.value === key && displayWeatherKey.value === key && displayWeatherData.value) {
    weatherError.value = ''
    locationError.value = ''
    return
  }
  activeLocationKey.value = key
  saveActiveKey(key)
  weatherError.value = ''
  locationError.value = ''

  if (weatherDataMap.value[key]) {
    displayWeatherKey.value = key
    displayWeatherData.value = weatherDataMap.value[key]
    // 已有缓存先展示，过期则在后台按需刷新
    if (Date.now() - (weatherUpdatedAt.value[key] || 0) > WEATHER_TTL) {
      const stale = weatherLocations.value.find(l => locKey(l) === key)
      if (stale) fetchWeatherFor(stale).catch(() => {})
    }
    return
  }

  const target = weatherLocations.value.find(l => locKey(l) === key)
  if (!target) return
  const needLoading = !displayWeatherData.value
  if (needLoading) weatherLoading.value = true
  try {
    const mapped = await fetchWeatherFor(target)
    if (activeLocationKey.value !== key) return // 期间又切到别的城市，丢弃结果
    displayWeatherKey.value = key
    displayWeatherData.value = mapped
  } catch {
    // 失败文案已记入 weatherErrors，卡片内或顶栏展示并给出重试
  } finally {
    if (needLoading) weatherLoading.value = false
  }
};

// 重试当前城市（卡片内或顶栏错误条调用）
const retryActiveCity = async () => {
  const target = activeLocation.value
  if (!target) return
  const key = locKey(target)
  weatherError.value = ''
  patchMap(weatherNextRetryAt, key, undefined)
  const needLoading = !displayWeatherData.value
  if (needLoading) weatherLoading.value = true
  try {
    const mapped = await fetchWeatherFor(target)
    if (activeLocationKey.value === key) {
      displayWeatherKey.value = key
      displayWeatherData.value = mapped
    }
  } catch { /* 已记录在 weatherErrors */ }
  finally {
    if (needLoading) weatherLoading.value = false
  }
};

// 删除城市；若删除的是当前激活城市，则切到相邻城市
const removeWeatherLocation = (key) => {
  const idx = weatherLocations.value.findIndex(l => locKey(l) === key)
  if (idx === -1) return
  weatherLocations.value.splice(idx, 1)
  delete weatherDataMap.value[key]
  patchMap(weatherErrors, key, undefined)
  patchMap(weatherUpdatedAt, key, undefined)
  patchMap(weatherNextRetryAt, key, undefined)
  saveWeatherLocations(weatherLocations.value)
  locationHint.value = ''

  if (activeLocationKey.value !== key) return

  const next = weatherLocations.value[Math.min(idx, weatherLocations.value.length - 1)]
  if (!next) {
    activeLocationKey.value = ''
    saveActiveKey('')
    displayWeatherKey.value = ''
    displayWeatherData.value = null
    weatherError.value = ''
    return
  }
  activeLocationKey.value = locKey(next)
  saveActiveKey(activeLocationKey.value)
  if (weatherDataMap.value[activeLocationKey.value]) {
    syncDisplayWeather()
  } else {
    displayWeatherKey.value = ''
    displayWeatherData.value = null
    switchWeatherCity(activeLocationKey.value)
  }
};

// 网页版定位按钮：自动定位后加入列表（已存在则切换），并设为激活
const addCurrentLocation = async () => {
  if (isUtools.value) return;
  acknowledgeWeatherNotice();
  weatherLoading.value = true;
  weatherError.value = '';
  locationError.value = '';
  try {
    const result = await autoLocateAndFetch()
    const location = result.location
    const key = locKey(location)
    const exists = weatherLocations.value.some(l => locKey(l) === key)
    if (!exists && weatherLimitReached.value) {
      locationHint.value = `最多添加 ${MAX_WEATHER_CITIES} 个城市`
      return
    }
    locationHint.value = ''
    if (!exists) {
      weatherLocations.value.push(location)
      saveWeatherLocations(weatherLocations.value)
    }
    if (result.weatherData) {
      const mapped = mapWeatherData(result.weatherData)
      weatherDataMap.value[key] = mapped
      patchMap(weatherUpdatedAt, key, Date.now())
      patchMap(weatherErrors, key, undefined)
    }
    await switchWeatherCity(key);
  } catch (err) {
    console.warn('定位失败:', err)
    // 仅在设置面板内就地展示详细定位失败原因
    locationError.value = describeWeatherError(err)
  } finally {
    weatherLoading.value = false;
  }
};

// 天气区错误提示的统一点击重试：定位类错误重试定位，有城市则重试当前城市，否则重新初始化
const handleWeatherRetry = () => {
  if (locationError.value) {
    addCurrentLocation()
    return
  }
  weatherError.value = ''
  if (weatherLocations.value.length > 0) {
    retryActiveCity()
    return
  }
  fetchWeather()
};

const clearLocationSearch = () => {
  cancelPendingLocationSearch();
  locationSearchQuery.value = '';
  locationSearchResults.value = [];
  locationSearchDone.value = false;
  locationSearchError.value = '';
};

// 标记数据来源说明已确认（不自动发请求，供手动选城/定位复用）
const acknowledgeWeatherNotice = () => {
  weatherNoticeVisible.value = false;
  if (!weatherNoticeAck.value) {
    weatherNoticeAck.value = true;
    setStorageItem('calendar-weather-notice-ack', 'true');
  }
};

// 点击「知道了」：确认说明并按需开始加载天气
const dismissWeatherNotice = () => {
  acknowledgeWeatherNotice();
  if (showWeather.value && !weatherData.value) {
    loadWeather();
  }
};

// 从轻提示直接关闭天气功能
const disableWeatherFromNotice = () => {
  weatherNoticeVisible.value = false;
  showWeather.value = false;
  setStorageItem('calendar-show-weather', 'false');
};

// 保存用户自填的接口凭据（仅保存在本机，不进入同步数据库）
const saveApiKeys = () => {
  const nextToken = caiyunTokenInput.value.trim();
  const nextKey = amapKeyInput.value.trim();
  caiyunTokenInput.value = nextToken;
  amapKeyInput.value = nextKey;

  const changed = nextToken !== savedCaiyunToken.value || nextKey !== savedAmapKey.value;
  setUserCaiyunToken(nextToken);
  setUserAmapKey(nextKey);
  savedCaiyunToken.value = nextToken;
  savedAmapKey.value = nextKey;

  if (!nextToken && !nextKey) {
    apiHint.value = changed ? '已恢复内置服务' : '当前使用内置服务';
  } else {
    apiHint.value = '已保存（仅存本机）';
  }

  if (changed && activeLocation.value) {
    weatherNextRetryAt.value = {};
    retryActiveCity();
  }
};

// 清除用户自填的接口凭据，回退到插件内置服务
const clearApiKeys = () => {
  const hadSaved = !!(savedCaiyunToken.value || savedAmapKey.value);
  const hadInput = !!(caiyunTokenInput.value.trim() || amapKeyInput.value.trim());
  caiyunTokenInput.value = '';
  amapKeyInput.value = '';

  if (!hadSaved) {
    apiHint.value = hadInput ? '已清空输入' : '当前未配置自定义凭据';
    return;
  }

  setUserCaiyunToken('');
  setUserAmapKey('');
  savedCaiyunToken.value = '';
  savedAmapKey.value = '';
  apiHint.value = '已清除，恢复内置服务';

  if (activeLocation.value) {
    weatherNextRetryAt.value = {};
    retryActiveCity();
  }
};

// ===== 城市排序（拖动 / 键盘）=====
const cityDragKey = ref('')        // 正在拖动的城市
const cityJustDragged = ref(false) // 抑制拖动结束后误触发的点击切换
let cityDragStartY = 0
let cityDragActive = false
let cityDragRows = []              // 拖动开始时缓存的行元素
let cityDragStep = 0               // 行高 + 间距
let cityDragFromIdx = -1
let cityDragTargetIdx = -1

const persistCityOrder = () => {
  saveWeatherLocations(weatherLocations.value)
  // tab 顺序跟随城市列表，切换后无需额外处理激活城市
}

// 把城市移动到目标下标（列表已在内存中，保存顺序即可）
const moveCityToIndex = (key, toIdx) => {
  const list = weatherLocations.value
  const fromIdx = list.findIndex(l => locKey(l) === key)
  if (fromIdx === -1 || toIdx < 0 || toIdx >= list.length || fromIdx === toIdx) return false
  const [item] = list.splice(fromIdx, 1)
  list.splice(toIdx, 0, item)
  return true
}

const moveCityBy = (key, delta) => {
  const list = weatherLocations.value
  const idx = list.findIndex(l => locKey(l) === key)
  const next = idx + delta
  if (idx === -1 || next < 0 || next >= list.length) return
  if (moveCityToIndex(key, next)) persistCityOrder()
}

// 拖动中：被拖的行跟手，其余行按位让出空档（都不改数据，松手才提交顺序）
const renderCityDrag = (dy) => {
  const minDy = -cityDragFromIdx * cityDragStep
  const maxDy = (weatherLocations.value.length - 1 - cityDragFromIdx) * cityDragStep
  const clamped = Math.max(minDy, Math.min(maxDy, dy))
  cityDragTargetIdx = cityDragFromIdx + Math.round(clamped / cityDragStep)

  cityDragRows.forEach((row, i) => {
    if (i === cityDragFromIdx) {
      row.style.transform = `translateY(${clamped}px)`
      return
    }
    if (cityDragFromIdx < cityDragTargetIdx && i > cityDragFromIdx && i <= cityDragTargetIdx) {
      row.style.transform = `translateY(${-cityDragStep}px)`
    } else if (cityDragFromIdx > cityDragTargetIdx && i >= cityDragTargetIdx && i < cityDragFromIdx) {
      row.style.transform = `translateY(${cityDragStep}px)`
    } else {
      row.style.transform = ''
    }
  })
}

const clearCityDragStyles = () => {
  cityDragRows.forEach((row) => {
    row.style.transition = 'none'
    row.style.transform = ''
  })
  // 下一帧恢复过渡，避免影响后续点击/新增
  requestAnimationFrame(() => {
    cityDragRows.forEach((row) => { row.style.transition = '' })
  })
}

const onCityDragMove = (e) => {
  if (!cityDragKey.value || !cityDragStep) return
  if (!cityDragActive) {
    if (Math.abs(e.clientY - cityDragStartY) < 4) return
    cityDragActive = true
  }
  e.preventDefault()
  renderCityDrag(e.clientY - cityDragStartY)
}

const onCityDragEnd = () => {
  if (cityDragActive) {
    // 松开后浏览器还会补一个 click，这里短暂屏蔽，避免顺手切换城市
    cityJustDragged.value = true
    setTimeout(() => { cityJustDragged.value = false }, 300)
    if (cityDragTargetIdx !== cityDragFromIdx) {
      moveCityToIndex(cityDragKey.value, cityDragTargetIdx)
      persistCityOrder()
    }
  }
  clearCityDragStyles()
  cityDragKey.value = ''
  cityDragActive = false
  cityDragRows = []
  cityDragStep = 0
  cityDragFromIdx = -1
  cityDragTargetIdx = -1
  window.removeEventListener('pointermove', onCityDragMove)
  window.removeEventListener('pointerup', onCityDragEnd)
  window.removeEventListener('pointercancel', onCityDragEnd)
}

const onCityDragStart = (key, e) => {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  const list = weatherLocations.value
  if (list.length < 2) return
  const idx = list.findIndex(l => locKey(l) === key)
  if (idx === -1) return
  cityDragRows = [...document.querySelectorAll('.weather-city-item')]
  if (cityDragRows.length < 2) return
  const first = cityDragRows[0].getBoundingClientRect()
  const second = cityDragRows[1].getBoundingClientRect()
  cityDragStep = second.top - first.top || first.height
  cityDragFromIdx = idx
  cityDragTargetIdx = idx
  cityDragKey.value = key
  cityDragStartY = e.clientY
  cityDragActive = false
  window.addEventListener('pointermove', onCityDragMove, { passive: false })
  window.addEventListener('pointerup', onCityDragEnd)
  window.addEventListener('pointercancel', onCityDragEnd)
}

const onCityItemClick = (key) => {
  if (cityJustDragged.value) return
  switchWeatherCity(key)
}

const toggleSettings = () => {
  showSettings.value = !showSettings.value;
  if (showSettings.value) {
    showYearPicker.value = false;
    showMonthPicker.value = false;
    showThemePicker.value = false;
    showFestivalList.value = false;
    closeFestivalCard();
  }
};

const toggleThemePicker = () => {
  showThemePicker.value = !showThemePicker.value;
  if (showThemePicker.value) {
    showYearPicker.value = false;
    showMonthPicker.value = false;
    showSettings.value = false;
    showFestivalList.value = false;
    closeFestivalCard();
  } else {
    clearPreviewPalette();
  }
};

const closePickers = () => {
  showYearPicker.value = false;
  showMonthPicker.value = false;
  showSettings.value = false;
  showThemePicker.value = false;
  clearPreviewPalette();
  yearPickerOffset.value = 0;
};

// 打开外部链接的统一方法
const openExternalLink = (url) => {
  if (window.utools && window.utools.shellOpenExternal) {
    // uTools 环境下使用 shellOpenExternal API
    window.utools.shellOpenExternal(url);
  } else {
    // Web 环境下使用普通的 window.open
    window.open(url, '_blank');
  }
};

const selectDate = (day) => {
  selectedDate.value = day.date;
};

// 计算选中日期和今天的距离
 const dayDifference = computed(() => {
  const today = dayjs().startOf('day');
  const selected = selectedDate.value.startOf('day');
  const diff = selected.diff(today, 'day');
  
  if (diff === 0) return ''; // 今天不显示
  if (diff > 0) return `${diff}天后`;
  return `${Math.abs(diff)}天前`;
});

let lastScrollTime = 0;
let monthWheelAccumulator = 0;
let lastWheelTime = 0;
let lastMonthChangeTime = 0;

const handleScroll = (e) => {
  const now = Date.now();

  // 如果节日倒数面板或纪念日弹窗打开，不处理滚轮（让面板自己滚动）
  if (showFestivalList.value || showEventModal.value) {
    return;
  }

  // 如果年份选择器打开，滚轮切换年份页面（保留原有节流）
  if (showYearPicker.value) {
    if (now - lastScrollTime < 300) return;
    if (Math.abs(e.deltaY) < 10) return;

    const direction = e.deltaY > 0 ? 1 : -1;
    const newOffset = yearPickerOffset.value + direction * 6; // 每次翻6个年份（半页）

    // 限制范围：前100年到后20年
    const minOffset = 0;
    const maxOffset = 121 - 12; // 121个年份 - 12个可见 = 109

    if (newOffset >= minOffset && newOffset <= maxOffset) {
      yearPickerOffset.value = newOffset;
    }
    lastScrollTime = now;
    return;
  }

  // 如果月份选择器打开，不处理滚轮
  if (showMonthPicker.value) {
    return;
  }

  // 默认情况：滚轮切换月份
  // 采用「累加器 + 触发后固定冷却」双重机制：
  // - 累加器：归一化鼠标滚轮（大 delta、少事件）与触控板（小 delta、多事件）的差异
  // - 冷却期：触发月份切换后 500ms 内忽略所有滚轮，
  //   吃掉触控板惯性滚动，冷却从触发时刻算起，不会被后续事件重置

  // 触发后冷却期内，直接忽略
  if (now - lastMonthChangeTime < 500) return;

  // 事件间隔较大时重置累加器（新手势从零开始）
  if (now - lastWheelTime > 200) {
    monthWheelAccumulator = 0;
  }
  lastWheelTime = now;

  // 根据 deltaMode 归一化为像素单位
  let delta = e.deltaY;
  if (e.deltaMode === 1) delta *= 40;  // 行模式（Firefox）
  if (e.deltaMode === 2) delta *= 800; // 页模式

  monthWheelAccumulator += delta;

  // 累加量未达阈值，不触发
  if (Math.abs(monthWheelAccumulator) < 80) return;

  const direction = monthWheelAccumulator > 0 ? 1 : -1;
  monthWheelAccumulator = 0;
  lastMonthChangeTime = now;

  if (direction > 0) {
    goMonth(1, 'v');
  } else {
    goMonth(-1, 'v');
  }
};

const almanacInfo = computed(() => {
  const date = selectedDate.value;
  const solarDay = SolarDay.fromYmd(date.year(), date.month() + 1, date.date());
  const lunarDay = solarDay.getLunarDay();
  const lunarMonth = lunarDay.getLunarMonth();
  const lunarYear = lunarMonth.getLunarYear();
  
  // 获取干支信息
  const yearSixtyCycle = lunarDay.getYearSixtyCycle();
  const monthSixtyCycle = lunarDay.getMonthSixtyCycle();
  const daySixtyCycle = lunarDay.getSixtyCycle();
  
  // 获取彭祖百忌
  const pengZu = PengZu.fromSixtyCycle(daySixtyCycle);
  const pengZuText = pengZu.getPengZuHeavenStem().getName() + ' ' + pengZu.getPengZuEarthBranch().getName();
  
  // 获取胎神方位
  const fetusDay = FetusDay.fromLunarDay(lunarDay);
  const fetusText = fetusDay.getName();
  
  // 获取冲煎信息
  const dayEarthBranch = daySixtyCycle.getEarthBranch();
  const chongEarthBranch = dayEarthBranch.getOpposite();
  const sha = dayEarthBranch.getOminous();
  
  // 获取宜忌
  const recommends = lunarDay.getRecommends();
  const avoids = lunarDay.getAvoids();
  
  // 获取上一个和下一个节气
  const termDay = solarDay.getTermDay();
  const currentTerm = termDay.getSolarTerm();
  const nextTerm = currentTerm.next(1);
  
  return {
    solarDate: date.format('YYYY年MM月DD日'),
    weekDay: '星期' + baseWeekDays[date.day()],
    lunarDate: `${yearSixtyCycle.getName()}(${lunarYear.getSixtyCycle().getEarthBranch().getZodiac().getName()})年 ${formatLunarMonthName(lunarMonth)}${lunarDay.getName()}`,
    ganZhi: `${yearSixtyCycle.getName()}年 ${monthSixtyCycle.getName()}月 ${daySixtyCycle.getName()}日`,
    yi: recommends.map(t => t.getName()),
    ji: avoids.map(t => t.getName()),
    pengZu: pengZuText,
    wuXing: daySixtyCycle.getSound().getName(), // 五行纳音
    chong: `冲${chongEarthBranch.getZodiac().getName()}`,
    sha: sha.getName(),
    taiShen: fetusText, // 胎神方位
    jieQi: currentTerm.getName() + ' ' + nextTerm.getName(),
  };
});

// ============================================================
// 十二时辰吉凶
// ============================================================

const activeShichen = ref(-1);
const toggleShichen = (idx) => {
  activeShichen.value = activeShichen.value === idx ? -1 : idx;
};

const shichenNames = ['子时', '丑时', '寅时', '卯时', '辰时', '巳时', '午时', '未时', '申时', '酉时', '戌时', '亥时'];
const shichenTimeRanges = ['23:00-01:00', '01:00-03:00', '03:00-05:00', '05:00-07:00', '07:00-09:00', '09:00-11:00', '11:00-13:00', '13:00-15:00', '15:00-17:00', '17:00-19:00', '19:00-21:00', '21:00-23:00'];

// 黄道十二神（按固定顺序轮转）
const twelveGods = ['青龙', '明堂', '天刑', '朱雀', '金匮', '天德', '白虎', '玉堂', '天牢', '玄武', '司命', '勾陈'];
const yellowRoadGods = new Set(['青龙', '明堂', '金匮', '天德', '玉堂', '司命']); // 黄道吉神

// 根据当前小时获取所在时辰索引
const getCurrentShichenIndex = () => {
  const h = new Date().getHours();
  if (h >= 23 || h < 1) return 0; // 子时
  return Math.floor((h + 1) / 2);
};

// 计算选中日期的十二时辰吉凶
const shichenInfo = computed(() => {
  const date = selectedDate.value;
  const solarDay = SolarDay.fromYmd(date.year(), date.month() + 1, date.date());
  const lunarDay = solarDay.getLunarDay();
  // getHours() 可能返回13项（早子时+晚子时），只取前12个标准时辰
  const hours = lunarDay.getHours().slice(0, 12);

  // 日支决定黄道十二神起始位置：子午→0, 丑未→1, 寅申→2, 卯酉→3, 辰戌→4, 巳亥→5
  const dayBranchIndex = lunarDay.getSixtyCycle().getEarthBranch().getIndex();
  const godStartIndex = dayBranchIndex % 6;

  const isToday = date.isSame(dayjs(), 'day');
  const currentIdx = isToday ? getCurrentShichenIndex() : -1;

  return hours.map((hour, i) => {
    const godIndex = (godStartIndex + i) % 12;
    const god = twelveGods[godIndex];
    const isYellowRoad = yellowRoadGods.has(god);

    return {
      name: shichenNames[i],
      timeRange: shichenTimeRanges[i],
      ganZhi: hour.getSixtyCycle().getName(),
      god,
      luck: isYellowRoad ? '吉' : '凶',
      isYellowRoad,
      isCurrent: i === currentIdx,
      recommends: hour.getRecommends().map(r => r.getName()),
      avoids: hour.getAvoids().map(a => a.getName()),
    };
  });
});

// 获取选中日期的所有节日信息
const selectedDayFestivals = computed(() => {
  const day = calendarDays.value.find(d => d.isSelected);
  return day ? day.allFestivals : [];
});

// 打开百度百科
const openBaikeLink = (festivalName) => {
  const url = `https://baike.baidu.com/item/${encodeURIComponent(festivalName)}`;
  if (window.utools && window.utools.shellOpenExternal) {
    window.utools.shellOpenExternal(url);
  } else {
    window.open(url, '_blank');
  }
  showFestivalCard.value = false; // 关闭卡片
};

// 显示节日弹出卡片
const openFestivalCard = (festival, event) => {
  event.stopPropagation();
  
  // 如果点击的是同一个节日，则关闭卡片
  if (showFestivalCard.value && selectedFestival.value && selectedFestival.value.name === festival.name) {
    closeFestivalCard();
    return;
  }
  
  const rect = event.target.getBoundingClientRect();
  
  // 计算卡片位置，确保不超出视口
  const cardWidth = 200;
  const cardHeight = 200; // 预估卡片高度
  let x = rect.left + rect.width / 2;
  let y = rect.bottom + 8;
  let showAbove = false;
  
  // 确保卡片不超出右边
  if (x + cardWidth / 2 > window.innerWidth - 20) {
    x = window.innerWidth - cardWidth / 2 - 20;
  }
  // 确保卡片不超出左边
  if (x - cardWidth / 2 < 20) {
    x = cardWidth / 2 + 20;
  }
  // 确保卡片不超出底部，如果超出则显示在上方
  if (y + cardHeight > window.innerHeight - 20) {
    y = rect.top - 8;
    showAbove = true;
  }
  
  // 构建完整的节日信息
  const festivalDate = festival.date || selectedDate.value;
  const festivalInfo = {
    ...festival,
    dateStr: festival.dateStr || dayjs(festivalDate).format('YYYY年MM月DD日'),
    countdown: festival.countdown || getFestivalCountdown(festivalDate)
  };
  
  selectedFestival.value = festivalInfo;
  festivalCardPosition.value = { x, y, showAbove };
  showFestivalCard.value = true;
};

// 关闭节日弹出卡片
const closeFestivalCard = () => {
  showFestivalCard.value = false;
  selectedFestival.value = null;
};

// 计算节日倒数天数（返回对象用于分离数字和单位）
const getFestivalCountdown = (date) => {
  const today = dayjs().startOf('day');
  const targetDate = dayjs(date).startOf('day');
  const diff = targetDate.diff(today, 'day');
  
  if (diff === 0) return { text: '今天', num: '', unit: '' };
  if (diff === 1) return { text: '明天', num: '', unit: '' };
  if (diff > 0) return { text: '', num: diff, unit: '天后' };
  return { text: '', num: Math.abs(diff), unit: '天前' };
};

// 获取节日类型名称
const getFestivalTypeName = (type) => {
  const typeNames = {
    'lunar': '农历传统',
    'solar': '公历现代',
    'term': '节气',
    'international': '国际节日',
    'legal': '法定假日'
  };
  return typeNames[type] || '';
};

// 计算法定假日的连续休假天数
const getHolidayDuration = (startDate) => {
  const date = dayjs(startDate);
  
  // 找到假期的第一天（向前查找直到找到非休假日或非假日）
  let firstRestDay = date;
  while (true) {
    const prevDay = firstRestDay.subtract(1, 'day');
    const solarDay = SolarDay.fromYmd(prevDay.year(), prevDay.month() + 1, prevDay.date());
    const holiday = solarDay.getLegalHoliday();
    if (holiday && !holiday.isWork()) {
      firstRestDay = prevDay;
    } else {
      break;
    }
  }
  
  // 从第一天开始向后查找连续的休假日
  let restDays = 0;
  let checkDate = firstRestDay;
  while (true) {
    const solarDay = SolarDay.fromYmd(checkDate.year(), checkDate.month() + 1, checkDate.date());
    const holiday = solarDay.getLegalHoliday();
    if (holiday && !holiday.isWork()) {
      restDays++;
      checkDate = checkDate.add(1, 'day');
    } else {
      break;
    }
  }
  
  return restDays;
};

// 月份名称映射
const monthNames = ['一月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];

// 计算未来节日列表（按月分组）
const upcomingFestivals = computed(() => {
  const today = dayjs(todayStamp.value, 'YYYY-MM-DD').startOf('day');
  const festivals = [];
  
  // 遍历未来365天
  for (let i = 0; i < 365; i++) {
    const date = today.add(i, 'day');
    const solarDay = SolarDay.fromYmd(date.year(), date.month() + 1, date.date());
    const lunarDay = solarDay.getLunarDay();
    const lunarMonth = lunarDay.getLunarMonth();
    
    // 公历日期格式（不带前导零）
    const solarDateStr = `${date.month() + 1}月${date.date()}日`;
    // 农历日期格式
    const lunarDateStr = `${formatLunarMonthName(lunarMonth)}${lunarDay.getName()}`;
    // 星期几
    const weekDayStr = '周' + baseWeekDays[date.day()];
    
    // 收集当天的所有节日
    const dayFestivals = [];
    const addedFestivalNames = new Set(); // 用于当天节日去重
    
    // 辅助函数：添加节日（自动去重）
    const addFestival = (festival) => {
      const normalizedName = getNormalizedFestivalName(festival.name);
      // 检查是否已存在相同节日
      const existingIndex = dayFestivals.findIndex(f => 
        getNormalizedFestivalName(f.name) === normalizedName
      );
      if (existingIndex === -1) {
        // 不存在，直接添加
        dayFestivals.push({ ...festival, name: normalizedName });
        addedFestivalNames.add(normalizedName);
      } else if (festival.type === 'legal' && festival.isRest) {
        // 法定假日有休假信息，优先级更高，合并信息
        dayFestivals[existingIndex] = { 
          ...dayFestivals[existingIndex], 
          ...festival, 
          name: normalizedName 
        };
      }
    };
    
    // 农历传统节日（显示农历日期；冬至按节气公历日期展示更直观）
    const lunarFestival = lunarDay.getFestival();
    if (lunarFestival) {
      const normalizedLunarName = getNormalizedFestivalName(lunarFestival.getName());
      const dateStr = normalizedLunarName === '冬至'
        ? `${solarDateStr} | ${weekDayStr}`
        : `${lunarDateStr} | ${weekDayStr}`;
      addFestival({ name: normalizedLunarName, type: normalizedLunarName === '冬至' ? 'term' : 'lunar', dateStr });
    }

    // 补充农历节日（仅标记 inCountdown 的小年进入倒数）
    const extraLunar = getExtraLunarFestival(lunarDay);
    if (extraLunar && extraLunar.inCountdown) {
      addFestival({ name: extraLunar.name, type: 'lunar', dateStr: `${lunarDateStr} | ${weekDayStr}` });
    }
    
    // 公历现代节日（显示公历日期）
    const solarFestival = solarDay.getFestival();
    if (solarFestival) {
      addFestival({ name: solarFestival.getName(), type: 'solar', dateStr: `${solarDateStr} | ${weekDayStr}` });
    }
    
    // 节气（显示公历日期）- 清明节气会被合并到清明节
    const termDay = solarDay.getTermDay();
    if (termDay.getDayIndex() === 0) {
      addFestival({ name: termDay.getSolarTerm().getName(), type: 'term', dateStr: `${solarDateStr} | ${weekDayStr}` });
    }
    
    // 国际节日（仅核心国际节日进入倒数，主题日不进倒数）
    const countdownIntlFestivals = getInternationalFestivals(date.year(), date.month() + 1, date.date());
    countdownIntlFestivals.forEach((name) => {
      addFestival({ name, type: 'international', dateStr: `${solarDateStr} | ${weekDayStr}` });
    });
    
    // 法定假日（只在节日实际日期显示休假天数，不显示调休）
    const legalHoliday = solarDay.getLegalHoliday();
    if (legalHoliday) {
      // 检查当天是否有对应的节日/节气（兼容「国庆中秋」等合并假期名）
      const holidayName = legalHoliday.getName();
      const normalizedHolidayName = getNormalizedFestivalName(holidayName);
      const matchedIndexes = [];
      dayFestivals.forEach((f, idx) => {
        const fNorm = getNormalizedFestivalName(f.name);
        const fCore = fNorm.replace(/节$/, '');
        if (fNorm === normalizedHolidayName || (fCore.length >= 2 && holidayName.includes(fCore))) {
          matchedIndexes.push(idx);
        }
      });
      
      // 只有当天有对应节日时才添加假期信息（合并到已有的节日条目）
      if (matchedIndexes.length > 0) {
        const restDays = getHolidayDuration(date);
        if (restDays > 0) {
          matchedIndexes.forEach((idx) => {
            dayFestivals[idx] = {
              ...dayFestivals[idx],
              isRest: true,
              restDays
            };
          });
        }
      }
    }
    
    // 为每个节日添加完整信息
    dayFestivals.forEach(f => {
      festivals.push({
        ...f,
        date: date,
        month: date.month(),
        monthName: monthNames[date.month()],
        countdown: getFestivalCountdown(date)
      });
    });
  }
  
  // 拆分为今年和明年
  const thisYear = today.year();
  const thisYearFestivals = festivals.filter(f => f.date.year() === thisYear);
  const nextYearFestivals = festivals.filter(f => f.date.year() !== thisYear);
  
  // 按月分组函数
  const groupByMonth = (list) => {
    const grouped = {};
    list.forEach(f => {
      if (!grouped[f.monthName]) grouped[f.monthName] = [];
      grouped[f.monthName].push(f);
    });
    Object.keys(grouped).forEach(month => {
      grouped[month].sort((a, b) => a.date.valueOf() - b.date.valueOf());
    });
    return grouped;
  };
  
  // 按月排序函数（今年从当前月开始，明年从1月开始）
  const sortMonths = (grouped, startMonth) => {
    const sorted = [];
    for (let i = 0; i < 12; i++) {
      const monthIndex = (startMonth + i) % 12;
      const monthName = monthNames[monthIndex];
      if (grouped[monthName] && grouped[monthName].length > 0) {
        sorted.push({ month: monthName, festivals: grouped[monthName] });
      }
    }
    return sorted;
  };
  
  const thisYearGrouped = groupByMonth(thisYearFestivals);
  const nextYearGrouped = groupByMonth(nextYearFestivals);
  
  const thisYearSorted = sortMonths(thisYearGrouped, today.month());
  const nextYearSorted = sortMonths(nextYearGrouped, 0); // 明年从1月开始
  
  return [
    ...thisYearSorted.map(g => ({ ...g, yearLabel: '今年' })),
    ...nextYearSorted.map(g => ({ ...g, yearLabel: '明年' }))
  ];
});

// 选中日期的自定义纪念日
const selectedDayCustomEvents = computed(() => {
  const date = selectedDate.value;
  return getEventsForSolarDay(customEvents.value, date.year(), date.month() + 1, date.date());
});

// 自定义纪念日倒数（即将到来 & 已过去）
const customEventCountdowns = computed(() => {
  const today = dayjs(todayStamp.value, 'YYYY-MM-DD');
  return buildCustomEventCountdowns(customEvents.value, {
    year: today.year(),
    month: today.month() + 1,
    day: today.date(),
  });
});

// 「全部」视图：合并未来节日与自定义纪念日（按时间先后混排，同日纪念日优先）
const combinedCountdownGroups = computed(() => {
  const today = dayjs(todayStamp.value, 'YYYY-MM-DD').startOf('day');
  const thisYear = today.year();
  const nextYear = thisYear + 1;
  const maxBuiltinDate = today.add(364, 'day').valueOf();

  const allItems = [];
  for (const group of upcomingFestivals.value) {
    for (const f of group.festivals) {
      allItems.push({
        kind: 'festival',
        key: `fest_${f.date.format('YYYY-MM-DD')}_${f.name}`,
        name: f.name,
        date: f.date,
        dateTs: f.date.valueOf(),
        dateStr: f.dateStr,
        countdown: f.countdown,
        isRest: f.isRest,
        restDays: f.restDays,
        rawFestival: f,
      });
    }
  }

  for (const c of customEventCountdowns.value.upcoming) {
    const d = dayjs(c.dateKey, 'YYYY-MM-DD').startOf('day');
    allItems.push({
      kind: 'custom',
      key: `custom_${c.event.id}_${c.dateKey}`,
      name: c.event.title,
      eventType: c.event.type,
      milestoneLabel: c.milestoneLabel,
      date: d,
      dateTs: d.valueOf(),
      dateStr: c.dateStr,
      countdown: c.countdown,
      rawCustom: c,
    });
  }

  const sortDayItems = (list) =>
    list.sort((a, b) => {
      if (a.dateTs !== b.dateTs) return a.dateTs - b.dateTs;
      if (a.kind !== b.kind) return a.kind === 'custom' ? -1 : 1;
      return 0;
    });

  const thisYearItems = [];
  const nextYearItems = [];
  const farFutureItems = [];

  for (const item of allItems) {
    const y = item.date.year();
    if (item.dateTs > maxBuiltinDate || (y !== thisYear && y !== nextYear)) {
      farFutureItems.push(item);
    } else if (y === thisYear) {
      thisYearItems.push(item);
    } else {
      nextYearItems.push(item);
    }
  }

  const groupByMonth = (list, startMonth, yearLabel) => {
    const grouped = {};
    for (const item of list) {
      const mName = monthNames[item.date.month()];
      if (!grouped[mName]) grouped[mName] = [];
      grouped[mName].push(item);
    }
    const sorted = [];
    for (let i = 0; i < 12; i++) {
      const mName = monthNames[(startMonth + i) % 12];
      if (grouped[mName] && grouped[mName].length > 0) {
        sorted.push({
          key: `${yearLabel}_${mName}`,
          header: yearLabel === '明年' ? `明年${mName}` : mName,
          items: sortDayItems(grouped[mName]),
        });
      }
    }
    return sorted;
  };

  const groups = [
    ...groupByMonth(thisYearItems, today.month(), '今年'),
    ...groupByMonth(nextYearItems, 0, '明年'),
  ];

  if (farFutureItems.length > 0) {
    groups.push({
      key: 'far_future',
      header: '更远以后',
      items: sortDayItems(farFutureItems),
    });
  }

  return groups;
});

const normalizedFestivalQuery = computed(() => festivalSearchQuery.value.trim().toLowerCase());

const matchesFestivalItem = (festival, q) => {
  if (!q) return true;
  return (
    String(festival.name || '').toLowerCase().includes(q) ||
    String(festival.dateStr || '').toLowerCase().includes(q)
  );
};

const matchesCustomItem = (item, q) => {
  if (!q) return true;
  const evt = item.event;
  return (
    String(evt.title || '').toLowerCase().includes(q) ||
    String(evt.note || '').toLowerCase().includes(q) ||
    String(item.dateStr || '').toLowerCase().includes(q) ||
    String(item.ruleSummary || '').toLowerCase().includes(q) ||
    String(item.milestoneLabel || '').toLowerCase().includes(q) ||
    getEventTypeLabel(evt.type).toLowerCase().includes(q)
  );
};

const filteredCombinedCountdownGroups = computed(() => {
  const q = normalizedFestivalQuery.value;
  if (!q) return combinedCountdownGroups.value;
  return combinedCountdownGroups.value
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        item.kind === 'custom'
          ? matchesCustomItem(item.rawCustom, q)
          : matchesFestivalItem(item.rawFestival, q),
      ),
    }))
    .filter((group) => group.items.length > 0);
});

const filteredCustomEventCountdowns = computed(() => {
  const q = normalizedFestivalQuery.value;
  if (!q) return customEventCountdowns.value;
  return {
    upcoming: customEventCountdowns.value.upcoming.filter((item) => matchesCustomItem(item, q)),
    past: customEventCountdowns.value.past.filter((item) => matchesCustomItem(item, q)),
  };
});

const filteredUpcomingFestivals = computed(() => {
  const q = normalizedFestivalQuery.value;
  if (!q) return upcomingFestivals.value;
  return upcomingFestivals.value
    .map((group) => ({
      ...group,
      festivals: group.festivals.filter((f) => matchesFestivalItem(f, q)),
    }))
    .filter((group) => group.festivals.length > 0);
});

const openAddEventModal = () => {
  closePickers();
  showFestivalList.value = false;
  closeFestivalCard();
  pendingDeleteEventId.value = '';
  editingEvent.value = null;
  const d = selectedDate.value;
  eventModalInitialDate.value = {
    year: d.year(),
    month: d.month() + 1,
    day: d.date(),
  };
  showEventModal.value = true;
};

const openEditEventModal = (event) => {
  closePickers();
  showFestivalList.value = false;
  closeFestivalCard();
  pendingDeleteEventId.value = '';
  editingEvent.value = event;
  eventModalInitialDate.value = null;
  showEventModal.value = true;
};

const closeEventModal = () => {
  showEventModal.value = false;
  editingEvent.value = null;
};

const handleSaveCustomEvent = (savedEvent) => {
  const idx = customEvents.value.findIndex((item) => item.id === savedEvent.id);
  if (idx >= 0) {
    const next = [...customEvents.value];
    next[idx] = savedEvent;
    customEvents.value = next;
  } else {
    customEvents.value = [...customEvents.value, savedEvent];
  }
  persistCustomEvents();
  closeEventModal();
};

const handleDeleteCustomEvent = (id) => {
  customEvents.value = customEvents.value.filter((item) => item.id !== id);
  persistCustomEvents();
  pendingDeleteEventId.value = '';
  if (editingEvent.value && editingEvent.value.id === id) {
    closeEventModal();
  }
};

const jumpToCustomEvent = (countdownItem) => {
  if (!countdownItem?.dateKey) return;
  const target = dayjs(countdownItem.dateKey, 'YYYY-MM-DD');
  jumpMonth(() => {
    currentMonth.value = target.startOf('month');
    selectedDate.value = target;
  });
  showFestivalList.value = false;
  pendingDeleteEventId.value = '';
};

// 切换节日列表面板
const toggleFestivalList = () => {
  showFestivalList.value = !showFestivalList.value;
  if (showFestivalList.value) {
    showYearPicker.value = false;
    showMonthPicker.value = false;
    showThemePicker.value = false;
    showSettings.value = false;
    closeFestivalCard();
  } else {
    pendingDeleteEventId.value = '';
  }
};

// 全局点击监听，用于关闭弹出菜单
const handleGlobalClick = (e) => {
  if (showEventModal.value) return;

  // 如果点击的目标不在弹出菜单内，也不在触发按钮内，则关闭菜单
  const isClickInsideTheme = e.target.closest('.theme-picker');
  const isClickInsideSettings = e.target.closest('.settings-wrapper');
  const isClickInsideYearPicker = e.target.closest('.year-month');
  const isClickInsideFestivalCard = e.target.closest('.festival-card');
  const isClickInsideFestivalList = e.target.closest('.festival-list-wrapper');
  const isClickOnFestivalItem = e.target.closest('.festival-list-item') || e.target.closest('.festival-item');
  
  // 点击节日卡片外部时关闭卡片（包括点击节日列表的空白区域）
  if (!isClickInsideFestivalCard && !isClickOnFestivalItem) {
    closeFestivalCard();
  }
  
  if (!isClickInsideTheme && !isClickInsideSettings && !isClickInsideYearPicker && !isClickInsideFestivalCard && !isClickInsideFestivalList) {
    closePickers();
    showFestivalList.value = false;
  }
};

// 多节日/纪念日格子轮播状态（单一共享定时器，仅当前月存在多节日且页面可见时运行）
const FESTIVAL_TICKER_INTERVAL = 3200;
const festivalTickerStep = ref(0);
let festivalTickerTimer = null;

const hasMultiLabelDays = computed(() =>
  calendarDays.value.some((day) => day.displayLabels.length > 1),
);

const getActiveCellLabel = (day) => {
  const list = day.displayLabels;
  return list[festivalTickerStep.value % list.length];
};

const stopFestivalTicker = () => {
  if (festivalTickerTimer) {
    clearInterval(festivalTickerTimer);
    festivalTickerTimer = null;
  }
};

const syncFestivalTicker = () => {
  stopFestivalTicker();
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isVisible = typeof document === 'undefined' || document.visibilityState === 'visible';
  if (!hasMultiLabelDays.value || props.isPluginActive === false || !isVisible || prefersReduced) {
    return;
  }
  festivalTickerTimer = setInterval(() => {
    festivalTickerStep.value += 1;
  }, FESTIVAL_TICKER_INTERVAL);
};

watch(currentMonth, () => {
  festivalTickerStep.value = 0;
});

watch([hasMultiLabelDays, () => props.isPluginActive], () => {
  syncFestivalTicker();
});

watch(selectedDate, () => {
  pendingDeleteEventId.value = '';
});

watch(showFestivalList, (open) => {
  if (!open) {
    festivalSearchQuery.value = '';
    pendingDeleteEventId.value = '';
  }
});

watch([() => theme.activePalette.value, isDarkMode, motionEnabled, () => props.isPluginActive], () => {
  syncAtmosphere();
});

watch(showSettings, (open) => {
  if (!open) {
    locationError.value = '';
    locationSearchError.value = '';
    locationInputFocused.value = false;
    apiHint.value = '';
  }
});

watch(() => props.isPluginActive, (active) => {
  if (active) {
    refreshAutoThemeIfDateChanged();
  }
  // 插件重新激活时按需刷新当前城市（需先完成首次说明确认）
  if (active && showWeather.value && weatherNoticeAck.value) {
    if (!weatherData.value) loadWeather();
    else refreshStaleWeather();
  }
});

onMounted(() => {
  atmosphereDisposed = false;
  syncAtmosphere();
  syncFestivalTicker();
  scheduleMidnightThemeRefresh();
  document.addEventListener('visibilitychange', handleThemeVisibilityChange);

  if (props.enterAction && props.enterAction.code === 'calendar') {
    // Already set by default ref
  }

  // 网页版添加全局点击监听
  window.addEventListener('click', handleGlobalClick);

  // 获取天气数据（多城市）
  if (showWeather.value) {
    weatherLocations.value = getSavedWeatherLocations();
    if (weatherLocations.value.length > 0) {
      // 优先恢复持久化的激活城市；不存在（如已删除/失效）则回退到第一个并持久化回退值
      const savedActiveKey = getSavedActiveKey()
      const activeExists = weatherLocations.value.some(l => locKey(l) === savedActiveKey)
      activeLocationKey.value = activeExists ? savedActiveKey : locKey(weatherLocations.value[0])
      if (!activeExists) saveActiveKey(activeLocationKey.value)
    }
    // 初始化天气显示层，确保与激活 key 同步，避免初始闪烁
    displayWeatherKey.value = activeLocationKey.value;
    displayWeatherData.value = weatherDataMap.value[activeLocationKey.value] || null;
    // 首次使用天气时先展示轻提示，待用户确认（或手动选城）后再发外部请求
    if (!weatherNoticeAck.value) {
      weatherNoticeVisible.value = true;
    } else {
      loadWeather();
    }
  }
});

onUnmounted(() => {
  window.removeEventListener('click', handleGlobalClick);
  document.removeEventListener('visibilitychange', handleThemeVisibilityChange);
  stopFestivalTicker();
  if (midnightThemeTimer) {
    clearTimeout(midnightThemeTimer);
    midnightThemeTimer = null;
  }
  atmosphereDisposed = true;
  if (atmosphereCtrl) {
    atmosphereCtrl.destroy();
    atmosphereCtrl = null;
  }
  onCityDragEnd();
  cancelHideWeatherCard();
  cancelPendingLocationSearch();
});
</script>

<template>
  <div
    class="calendar-container"
    :class="['theme-' + currentTheme, 'texture-' + currentTexture, isDarkMode ? 'dark-mode' : 'light-mode']"
    :data-mode="isDarkMode ? 'dark' : 'light'"
    :data-texture="currentTexture"
  >
    <!-- 墨印模式顶丝点睛 -->
    <div class="he-ribbon" aria-hidden="true"></div>
    <!-- 精选节气与岁时天象微景画布 -->
    <canvas ref="atmosphereCanvasRef" class="calendar-atmosphere" aria-hidden="true"></canvas>
    <!-- Header -->
    <header class="calendar-header">
      <div class="current-info" @click.stop>
        <span class="year-month" @click="toggleYearPicker" :class="{ active: showYearPicker }">
          {{ currentMonth.format('YYYY年') }}
        </span>
        <span class="year-month" @click="toggleMonthPicker" :class="{ active: showMonthPicker }">
          {{ currentMonth.format('MM月') }}
        </span>
        <span v-if="dayDifference" class="day-diff">{{ dayDifference }}</span>
        
        <!-- 天气摘要入口（严格单槽互斥：加载中 / 天气数据 / 错误重试 / 空状态提示） -->
        <template v-if="showWeather">
          <div v-if="weatherLoading && !displayWeatherData" class="weather-brief weather-brief-loading">
            <span class="weather-brief-icon">⏳</span>
            <span class="weather-brief-desc">加载天气中...</span>
          </div>
          <div v-else-if="displayWeatherData" class="weather-brief"
               @mouseenter="showWeatherCard = true"
               @mouseleave="startHideWeatherCard()">
            <span class="weather-brief-icon">{{ displayWeatherData.icon }}</span>
            <span class="weather-brief-temp">{{ displayWeatherData.temp }}°C</span>
            <span class="weather-brief-desc">{{ displayWeatherData.desc }}</span>
            <span v-if="displayWeatherData.locationName" class="weather-brief-city" :title="displayWeatherData.locationName">· {{ displayWeatherData.locationName }}</span>

            <!-- 悬停详情卡片 -->
            <div v-if="showWeatherCard" class="weather-card"
                 @mouseenter="cancelHideWeatherCard()"
                 @mouseleave="startHideWeatherCard()">
              <!-- 城市切换 Tab（多城市时显示） -->
              <div v-if="weatherLocations.length > 1" class="weather-city-tabs" role="tablist" aria-label="已添加城市">
                <button
                  v-for="loc in weatherLocations" :key="locKey(loc)"
                  class="weather-city-tab"
                  :class="{ active: activeLocationKey === locKey(loc) }"
                  role="tab"
                  :aria-selected="activeLocationKey === locKey(loc)"
                  :title="loc.name"
                  @click.stop="switchWeatherCity(locKey(loc))"
                >
                  <span class="weather-city-tab-name">{{ loc.name }}</span>
                  <span v-if="weatherPending[locKey(loc)]" class="weather-city-tab-dot" aria-hidden="true"></span>
                </button>
              </div>
              <!-- 内容区：按城市 key 重绘，进入时做轻微淡入 -->
              <div v-if="displayWeatherData" :key="displayWeatherKey" class="weather-card-body">
                <div v-if="activeWeatherError" class="weather-card-error">
                  <span>⚠️ {{ activeWeatherError }}</span>
                  <span class="weather-card-retry" @click.stop="retryActiveCity">重试</span>
                </div>
                <!-- 当前天气 -->
                <div class="weather-card-current">
                  <div class="weather-card-main">
                    <span class="weather-card-icon">{{ displayWeatherData.icon }}</span>
                    <div class="weather-card-temp-wrap">
                      <span class="weather-card-temp" :style="{ color: getTempColor(displayWeatherData.temp) }">{{ displayWeatherData.temp }}°C</span>
                      <span class="weather-card-desc">{{ displayWeatherData.desc }}</span>
                    </div>
                  </div>
                  <div
                    class="weather-card-detail"
                    :class="{ 'is-four-col': displayWeatherData.aqi != null && !displayWeatherData.sunRise && !displayWeatherData.sunSet }"
                  >
                    <div class="detail-cell">
                      <span class="detail-label">体感</span>
                      <span class="detail-value">{{ displayWeatherData.feelsLike }}°C</span>
                    </div>
                    <div class="detail-cell">
                      <span class="detail-label">湿度</span>
                      <span class="detail-value">{{ displayWeatherData.humidity }}%</span>
                    </div>
                    <div class="detail-cell">
                      <span class="detail-label">风速</span>
                      <span class="detail-value">{{ displayWeatherData.windSpeed }}km/h</span>
                    </div>
                    <div v-if="displayWeatherData.aqi != null" class="detail-cell">
                      <span class="detail-label">空气</span>
                      <span class="detail-value">AQI {{ displayWeatherData.aqi }}</span>
                    </div>
                    <template v-if="displayWeatherData.aqi != null && (displayWeatherData.sunRise || displayWeatherData.sunSet)">
                      <div v-if="displayWeatherData.sunRise" class="detail-cell">
                        <span class="detail-label">🌅 日出</span>
                        <span class="detail-value">{{ displayWeatherData.sunRise }}</span>
                      </div>
                      <div v-if="displayWeatherData.sunSet" class="detail-cell">
                        <span class="detail-label">🌇 日落</span>
                        <span class="detail-value">{{ displayWeatherData.sunSet }}</span>
                      </div>
                    </template>
                  </div>
                  <!-- 无 AQI 时的日出日落（2列居中） -->
                  <div v-if="displayWeatherData.aqi == null && (displayWeatherData.sunRise || displayWeatherData.sunSet)" class="weather-card-sun">
                    <div v-if="displayWeatherData.sunRise" class="detail-cell">
                      <span class="detail-label">🌅 日出</span>
                      <span class="detail-value">{{ displayWeatherData.sunRise }}</span>
                    </div>
                    <div v-if="displayWeatherData.sunSet" class="detail-cell">
                      <span class="detail-label">🌇 日落</span>
                      <span class="detail-value">{{ displayWeatherData.sunSet }}</span>
                    </div>
                  </div>
                  <div v-if="displayWeatherData.locationName && weatherLocations.length <= 1" class="weather-card-location">
                    📍 {{ displayWeatherData.locationName }}
                  </div>
                </div>
                <!-- 逐小时预报 -->
                <div v-if="displayWeatherData.hourly && displayWeatherData.hourly.length" class="weather-hourly">
                  <div class="weather-hourly-scroll">
                    <div v-for="(item, idx) in displayWeatherData.hourly" :key="idx" class="weather-hourly-item">
                      <span class="hourly-time">{{ item.hour }}</span>
                      <span class="hourly-icon">{{ item.icon }}</span>
                      <span class="hourly-temp" :style="{ color: getTempColor(item.temp) }">{{ item.temp }}°</span>
                    </div>
                  </div>
                </div>
                <!-- 未来预报 -->
                <div v-if="displayWeatherData.forecast && displayWeatherData.forecast.length" class="weather-card-forecast">
                  <div v-for="(day, idx) in displayWeatherData.forecast" :key="idx" class="weather-card-forecast-item">
                    <span class="forecast-date">{{ formatForecastDate(day.date) }}</span>
                    <span class="forecast-icon">{{ day.icon }}</span>
                    <span class="forecast-desc">{{ day.desc }}</span>
                    <span class="forecast-temp">
                      <span :style="{ color: getTempColor(day.minTemp) }">{{ day.minTemp }}°</span>
                      <span class="forecast-temp-divider">~</span>
                      <span :style="{ color: getTempColor(day.maxTemp) }">{{ day.maxTemp }}°</span>
                    </span>
                  </div>
                </div>
                <!-- 数据来源与更新时间 -->
                <div class="weather-card-source">
                  数据来源：{{ WEATHER_SOURCE_LABEL }}<span v-if="weatherUpdatedText"> · 更新于 {{ weatherUpdatedText }}</span>
                </div>
              </div>
              <!-- 无数据（切换中/删除后）：轻量占位，保持卡片结构不跳动 -->
              <div v-else class="weather-card-body weather-card-placeholder">
                <span class="weather-card-desc">正在获取{{ activeLocation?.name || '' }}天气…</span>
              </div>
            </div>
          </div>
          <div v-else-if="weatherError || activeWeatherError" class="weather-brief weather-brief-error"
               :title="weatherError || activeWeatherError"
               @click="handleWeatherRetry">
            <span class="weather-brief-icon">⚠️</span>
            <span class="weather-brief-desc">{{ weatherError || activeWeatherError }}</span>
            <span class="weather-brief-retry">重试</span>
          </div>
          <div v-else class="weather-brief weather-brief-hint"
               @click="toggleSettings">
            <span class="weather-brief-icon">🌤️</span>
            <span class="weather-brief-desc">搜索城市以开启天气</span>
          </div>
        </template>
        
        <!-- Year Picker Dropdown -->
        <div v-if="showYearPicker" class="picker-dropdown year-picker" @click.stop @wheel.prevent="handleScroll">
          <div 
            v-for="year in years" 
            :key="year" 
            class="picker-item"
            :class="{ active: year === currentMonth.year() }"
            @click="selectYear(year)"
          >
            {{ year }}年
          </div>
        </div>
        
        <!-- Month Picker Dropdown -->
        <div v-if="showMonthPicker" class="picker-dropdown month-picker" @click.stop>
          <div 
            v-for="month in months" 
            :key="month.value" 
            class="picker-item"
            :class="{ active: month.value === currentMonth.month() }"
            @click="selectMonth(month.value)"
          >
            {{ month.label }}
          </div>
        </div>
      </div>
      <div class="actions">
        <button @click="prevMonth" class="icon-btn" title="上个月" aria-label="上个月"><ChevronLeft :size="20" /></button>
        <button @click="goToday" class="text-btn">今天</button>
        <button @click="nextMonth" class="icon-btn" title="下个月" aria-label="下个月"><ChevronRight :size="20" /></button>
        
        <div class="festival-list-wrapper">
          <button @click.stop="toggleFestivalList" class="icon-btn" :class="{ active: showFestivalList }"
                  title="节日 · 纪念日倒数" aria-label="节日与纪念日倒数">
            <CalendarDays :size="20" />
          </button>
          
          <!-- 节日与纪念日倒数面板 -->
          <div v-if="showFestivalList" class="festival-list-panel shadow-lg" @click.stop @wheel.stop>
            <div class="festival-list-header">
              <div class="festival-list-title-row">
                <span class="festival-list-title">节日 · 纪念日</span>
                <button
                  type="button"
                  class="festival-list-add-btn"
                  title="添加纪念日"
                  aria-label="添加纪念日"
                  @click.stop="openAddEventModal()"
                >
                  <Plus :size="14" />
                </button>
              </div>
              <div class="festival-filter-tabs" role="tablist" aria-label="倒数筛选">
                <button
                  type="button"
                  role="tab"
                  class="festival-filter-tab"
                  :class="{ active: festivalListFilter === 'all' }"
                  :aria-selected="festivalListFilter === 'all'"
                  @click="festivalListFilter = 'all'"
                >全部</button>
                <button
                  type="button"
                  role="tab"
                  class="festival-filter-tab"
                  :class="{ active: festivalListFilter === 'custom' }"
                  :aria-selected="festivalListFilter === 'custom'"
                  @click="festivalListFilter = 'custom'"
                >
                  <span>纪念日</span>
                  <span v-if="customEvents.length > 0" class="festival-filter-count">{{ customEvents.length }}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  class="festival-filter-tab"
                  :class="{ active: festivalListFilter === 'festival' }"
                  :aria-selected="festivalListFilter === 'festival'"
                  @click="festivalListFilter = 'festival'"
                >节日</button>
              </div>
              <div class="festival-search-box">
                <Search :size="12" class="festival-search-icon" aria-hidden="true" />
                <input
                  v-model="festivalSearchQuery"
                  type="text"
                  class="festival-search-input"
                  placeholder="搜索节日或纪念日"
                  aria-label="搜索节日或纪念日"
                  autocomplete="off"
                  @keydown.esc.stop="festivalSearchQuery = ''"
                />
                <button
                  v-if="festivalSearchQuery"
                  type="button"
                  class="festival-search-clear"
                  aria-label="清空搜索"
                  @click="festivalSearchQuery = ''"
                >
                  <X :size="11" />
                </button>
              </div>
            </div>

            <div class="festival-list-content">
              <!-- 全部：节日与纪念日按月混排 -->
              <template v-if="festivalListFilter === 'all'">
                <div v-if="filteredCombinedCountdownGroups.length === 0" class="festival-search-empty">
                  <p>未找到「{{ festivalSearchQuery.trim() }}」</p>
                  <button type="button" class="festival-search-reset" @click="festivalSearchQuery = ''">清空搜索</button>
                </div>
                <div v-for="group in filteredCombinedCountdownGroups" :key="group.key" class="festival-month-group">
                  <div class="festival-month-header">{{ group.header }}</div>
                  <div class="festival-month-card">
                    <div
                      v-for="item in group.items"
                      :key="item.key"
                      class="festival-list-item"
                      :class="{ 'is-custom-item': item.kind === 'custom' }"
                      @click="item.kind === 'custom' ? jumpToCustomEvent(item.rawCustom) : openFestivalCard(item.rawFestival, $event)"
                    >
                      <div class="festival-item-left">
                        <div class="festival-item-row">
                          <span v-if="item.kind === 'custom'" class="festival-custom-icon" :class="'is-' + item.eventType">
                            <Heart v-if="item.eventType === 'anniversary'" :size="11" />
                            <Cake v-else-if="item.eventType === 'birthday'" :size="11" />
                            <Flag v-else :size="11" />
                          </span>
                          <span class="festival-item-name">{{ item.name }}</span>
                          <span v-if="item.kind === 'custom' && item.milestoneLabel" class="festival-milestone-badge">
                            {{ item.milestoneLabel }}
                          </span>
                          <span v-else-if="item.isRest && item.restDays > 0" class="festival-rest-badge">
                            休{{ item.restDays }}天
                          </span>
                        </div>
                        <span class="festival-item-date">{{ item.dateStr }}</span>
                      </div>
                      <div class="festival-item-countdown">
                        <template v-if="item.countdown.text">{{ item.countdown.text }}</template>
                        <template v-else>
                          <span class="countdown-num">{{ item.countdown.num }}</span>
                          <span class="countdown-unit">{{ item.countdown.unit }}</span>
                        </template>
                      </div>
                    </div>
                  </div>
                </div>
              </template>

              <!-- 纪念日管理视图 -->
              <template v-else-if="festivalListFilter === 'custom'">
                <div v-if="customEvents.length === 0" class="custom-list-empty">
                  <p class="custom-list-empty-title">还没有纪念日</p>
                  <p class="custom-list-empty-desc">记下家人生日与重要日子，支持公历与农历</p>
                  <button type="button" class="custom-list-empty-btn" @click.stop="openAddEventModal()">
                    <Plus :size="13" />
                    <span>添加第一条纪念日</span>
                  </button>
                </div>

                <div
                  v-else-if="filteredCustomEventCountdowns.upcoming.length === 0 && filteredCustomEventCountdowns.past.length === 0"
                  class="festival-search-empty"
                >
                  <p>未找到「{{ festivalSearchQuery.trim() }}」</p>
                  <button type="button" class="festival-search-reset" @click="festivalSearchQuery = ''">清空搜索</button>
                </div>

                <template v-else>
                  <div v-if="filteredCustomEventCountdowns.upcoming.length > 0" class="festival-month-group">
                    <div class="festival-month-header">即将到来</div>
                    <div class="festival-month-card">
                      <div
                        v-for="item in filteredCustomEventCountdowns.upcoming"
                        :key="item.event.id"
                        class="festival-list-item is-custom-item is-manageable"
                        @click="jumpToCustomEvent(item)"
                      >
                        <div class="festival-item-left">
                          <div class="festival-item-row">
                            <span class="festival-custom-icon" :class="'is-' + item.event.type">
                              <Heart v-if="item.event.type === 'anniversary'" :size="11" />
                              <Cake v-else-if="item.event.type === 'birthday'" :size="11" />
                              <Flag v-else :size="11" />
                            </span>
                            <span class="festival-item-name">{{ item.event.title }}</span>
                            <span v-if="item.milestoneLabel" class="festival-milestone-badge">{{ item.milestoneLabel }}</span>
                          </div>
                          <span class="festival-item-date">{{ item.dateStr }}</span>
                        </div>
                        <div class="festival-item-right">
                          <div class="festival-item-countdown">
                            <template v-if="item.countdown.text">{{ item.countdown.text }}</template>
                            <template v-else>
                              <span class="countdown-num">{{ item.countdown.num }}</span>
                              <span class="countdown-unit">{{ item.countdown.unit }}</span>
                            </template>
                          </div>
                          <div class="festival-item-manage" :class="{ 'is-confirming': pendingDeleteEventId === item.event.id }" @click.stop>
                            <template v-if="pendingDeleteEventId === item.event.id">
                              <button type="button" class="custom-event-confirm-del" @click="handleDeleteCustomEvent(item.event.id)">删</button>
                              <button type="button" class="custom-event-cancel-del" @click="pendingDeleteEventId = ''">取消</button>
                            </template>
                            <template v-else>
                              <button type="button" class="custom-event-act-btn" title="编辑" aria-label="编辑纪念日" @click="openEditEventModal(item.event)">
                                <Pencil :size="11" />
                              </button>
                              <button type="button" class="custom-event-act-btn is-danger" title="删除" aria-label="删除纪念日" @click="pendingDeleteEventId = item.event.id">
                                <Trash2 :size="11" />
                              </button>
                            </template>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div v-if="filteredCustomEventCountdowns.past.length > 0" class="festival-month-group">
                    <div class="festival-month-header">已过去</div>
                    <div class="festival-month-card">
                      <div
                        v-for="item in filteredCustomEventCountdowns.past"
                        :key="item.event.id"
                        class="festival-list-item is-custom-item is-past-item is-manageable"
                        @click="jumpToCustomEvent(item)"
                      >
                        <div class="festival-item-left">
                          <div class="festival-item-row">
                            <span class="festival-custom-icon" :class="'is-' + item.event.type">
                              <Heart v-if="item.event.type === 'anniversary'" :size="11" />
                              <Cake v-else-if="item.event.type === 'birthday'" :size="11" />
                              <Flag v-else :size="11" />
                            </span>
                            <span class="festival-item-name">{{ item.event.title }}</span>
                          </div>
                          <span class="festival-item-date">{{ item.dateStr }}</span>
                        </div>
                        <div class="festival-item-right">
                          <div class="festival-item-countdown is-past">
                            <span class="countdown-num">{{ item.countdown.num }}</span>
                            <span class="countdown-unit">{{ item.countdown.unit }}</span>
                          </div>
                          <div class="festival-item-manage" :class="{ 'is-confirming': pendingDeleteEventId === item.event.id }" @click.stop>
                            <template v-if="pendingDeleteEventId === item.event.id">
                              <button type="button" class="custom-event-confirm-del" @click="handleDeleteCustomEvent(item.event.id)">删</button>
                              <button type="button" class="custom-event-cancel-del" @click="pendingDeleteEventId = ''">取消</button>
                            </template>
                            <template v-else>
                              <button type="button" class="custom-event-act-btn" title="编辑" aria-label="编辑纪念日" @click="openEditEventModal(item.event)">
                                <Pencil :size="11" />
                              </button>
                              <button type="button" class="custom-event-act-btn is-danger" title="删除" aria-label="删除纪念日" @click="pendingDeleteEventId = item.event.id">
                                <Trash2 :size="11" />
                              </button>
                            </template>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </template>
              </template>

              <!-- 仅内置节日 -->
              <template v-else>
                <div v-if="filteredUpcomingFestivals.length === 0" class="festival-search-empty">
                  <p>未找到「{{ festivalSearchQuery.trim() }}」</p>
                  <button type="button" class="festival-search-reset" @click="festivalSearchQuery = ''">清空搜索</button>
                </div>
                <div v-for="group in filteredUpcomingFestivals" :key="group.month + group.yearLabel" class="festival-month-group">
                  <div class="festival-month-header">{{ group.yearLabel === '明年' ? '明年' + group.month : group.month }}</div>
                  <div class="festival-month-card">
                    <div v-for="(festival, idx) in group.festivals" :key="idx" 
                         class="festival-list-item"
                         @click="openFestivalCard(festival, $event)">
                      <div class="festival-item-left">
                        <div class="festival-item-row">
                          <span class="festival-item-name">{{ festival.name }}</span>
                          <span v-if="festival.isRest && festival.restDays > 0" class="festival-rest-badge">
                            休{{ festival.restDays }}天
                          </span>
                        </div>
                        <span class="festival-item-date">{{ festival.dateStr }}</span>
                      </div>
                      <div class="festival-item-countdown">
                        <template v-if="festival.countdown.text">{{ festival.countdown.text }}</template>
                        <template v-else>
                          <span class="countdown-num">{{ festival.countdown.num }}</span>
                          <span class="countdown-unit">{{ festival.countdown.unit }}</span>
                        </template>
                      </div>
                    </div>
                  </div>
                </div>
              </template>
            </div>
          </div>
        </div>
        
        <div class="theme-picker">
          <button @click.stop="toggleThemePicker" class="icon-btn theme-trigger" :class="{ active: showThemePicker }"
                  title="合社色谱 · 主题与质感" aria-label="合社色谱 · 主题与质感">
            <Palette :size="20" class="theme-icon" />
          </button>
          <div v-if="showThemePicker" class="theme-options shadow-lg" @click.stop @wheel.stop @mouseleave="clearPreviewPalette">
            <!-- 当前色签 + 天象微景开关 -->
            <div class="theme-popover-head">
              <span class="theme-current-label" :title="activePaletteName">{{ activePaletteName }}</span>
              <button
                type="button"
                class="motion-chip"
                :class="{ active: motionEnabled }"
                @click="toggleMotion"
                title="精选节气与节令天象动效开关"
              >
                <Sparkles :size="12" />
                <span>{{ motionEnabled ? '天象·开' : '天象·关' }}</span>
              </button>
            </div>

            <!-- 第一轴：明暗 -->
            <div class="color-mode-switch" role="group" aria-label="明暗模式">
              <button
                type="button"
                class="mode-btn"
                :class="{ active: colorMode === 'light' }"
                @click="switchColorMode('light')"
                title="日间模式"
              >
                <Sun :size="14" />
                <span>昼</span>
              </button>
              <button
                type="button"
                class="mode-btn"
                :class="{ active: colorMode === 'dark' }"
                @click="switchColorMode('dark')"
                title="夜间模式"
              >
                <Moon :size="14" />
                <span>夜</span>
              </button>
              <button
                type="button"
                class="mode-btn"
                :class="{ active: colorMode === 'auto' }"
                @click="switchColorMode('auto')"
                title="跟随系统"
              >
                <Monitor :size="14" />
                <span>随天</span>
              </button>
            </div>

            <!-- 第二轴：三境质感 -->
            <div class="texture-switch" role="group" aria-label="三境材质">
              <button
                v-for="tex in availableTextures"
                :key="tex.id"
                type="button"
                class="texture-btn"
                :class="{ active: currentTexture === tex.id }"
                :title="tex.subtitle"
                @click="switchTexture(tex.id)"
              >
                {{ tex.name }}
              </button>
            </div>

            <div class="settings-separator"></div>

            <!-- 第三轴：传统九色（四时流转 + 8 套经典色） -->
            <div class="palette-grid" role="group" aria-label="传统色谱">
              <button
                v-for="t in builtinPalettes"
                :key="t.id"
                type="button"
                class="palette-tile"
                :class="{ active: currentTheme === t.id }"
                :title="t.id === 'auto' ? `四时流转 · ${dynamicThemeName}` : `${t.displayName}${t.note ? ' · ' + t.note : ''}`"
                @click="switchTheme(t.id)"
                @mouseenter="setPreviewPalette(t.id)"
                @mouseleave="clearPreviewPalette"
              >
                <span class="palette-dot" :style="{ background: t.swatch }">
                  <span v-if="t.seal" class="palette-seal" :style="{ background: t.seal }"></span>
                </span>
                <span class="palette-tile-name">{{ t.id === 'auto' ? '四时流转' : (t.id === 'ink' ? '水墨' : t.displayName) }}</span>
              </button>
            </div>

            <div class="settings-separator"></div>

            <!-- 折叠抽屉：二十四节气与岁时节令直选 -->
            <button
              type="button"
              class="solar-drawer-toggle"
              :class="{ active: isSolarOrFestivalLocked }"
              @click="showSolarPaletteDrawer = !showSolarPaletteDrawer"
            >
              <span>二十四节气与岁时节令</span>
              <span class="solar-drawer-meta">{{ isSolarOrFestivalLocked ? activePaletteName : '' }}</span>
              <span class="expand-icon">{{ showSolarPaletteDrawer ? '▲' : '▼' }}</span>
            </button>

            <div v-if="showSolarPaletteDrawer" class="solar-drawer-body">
              <div v-for="group in solarPalettesBySeason" :key="group.season" class="solar-season-group">
                <div class="solar-season-label">{{ group.season }} · 六气</div>
                <div class="solar-chip-grid">
                  <button
                    v-for="item in group.items"
                    :key="item.id"
                    type="button"
                    class="solar-chip"
                    :class="{ active: currentTheme === item.id }"
                    :title="`${item.name} · ${item.phenology}`"
                    @click="switchTheme(item.id)"
                    @mouseenter="setPreviewPalette(item.id)"
                    @mouseleave="clearPreviewPalette"
                  >
                    <span class="solar-chip-dot" :style="{ background: item.swatch }"></span>
                    <span class="solar-chip-name">{{ item.term }}</span>
                  </button>
                </div>
              </div>

              <div v-if="festivalPalettes.length" class="solar-season-group">
                <div class="solar-season-label">岁时节令</div>
                <div class="festival-chip-grid">
                  <button
                    v-for="fest in festivalPalettes"
                    :key="fest.id"
                    type="button"
                    class="solar-chip"
                    :class="{ active: currentTheme === fest.id }"
                    :title="`${fest.name} · ${fest.note}`"
                    @click="switchTheme(fest.id)"
                    @mouseenter="setPreviewPalette(fest.id)"
                    @mouseleave="clearPreviewPalette"
                  >
                    <span class="solar-chip-dot" :style="{ background: fest.swatch }"></span>
                    <span class="solar-chip-name">{{ fest.name.split('·')[0] }}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="settings-wrapper">
          <button @click.stop="toggleSettings" class="icon-btn" :class="{ active: showSettings }"
                  title="设置" aria-label="设置">
            <Settings :size="20" />
          </button>
          
          <div v-if="showSettings" class="settings-panel shadow-lg" @click.stop>
            <div class="settings-section">
              <div class="section-title">周起始日</div>
              <div class="setting-options">
                <button 
                  class="option-btn" 
                  :class="{ active: weekStartDay === 0 }"
                  @click="setWeekStartDay(0)"
                >周日</button>
                <button 
                  class="option-btn" 
                  :class="{ active: weekStartDay === 1 }"
                  @click="setWeekStartDay(1)"
                >周一</button>
              </div>
            </div>
            
            <div class="settings-separator"></div>
            
            <div class="settings-section">
              <div class="section-title festival-header" @click="toggleFestivalPanel">
                <span>节日显示</span>
                <span class="festival-count">{{ selectedFestivalCount }}/4</span>
                <span class="expand-icon">{{ showFestivalPanel ? '▲' : '▼' }}</span>
              </div>
              <div v-if="showFestivalPanel" class="festival-tags">
                <span 
                  class="festival-tag" 
                  :class="{ active: showLunarFestivals }" 
                  @click="toggleLunarFestivals"
                >农历</span>
                <span 
                  class="festival-tag" 
                  :class="{ active: showSolarFestivals }" 
                  @click="toggleSolarFestivals"
                >公历</span>
                <span 
                  class="festival-tag" 
                  :class="{ active: showSolarTerms }" 
                  @click="toggleSolarTerms"
                >节气</span>
                <span 
                  class="festival-tag" 
                  :class="{ active: showInternationalFestivals }" 
                  @click="toggleInternationalFestivals"
                >国际</span>
              </div>
            </div>
            
            <div class="settings-separator"></div>
            
            <div class="settings-section">
              <div class="section-title weather-header">
                <CloudSun :size="14" class="weather-title-icon" />
                <span>天气显示</span>
                <span class="weather-toggle" :class="{ active: showWeather }" @click="toggleWeather">
                  {{ showWeather ? '开' : '关' }}
                </span>
              </div>
              <div v-if="showWeather" class="weather-location-input">
                <div class="location-search-box">
                  <Search :size="12" class="location-search-icon" aria-hidden="true" />
                  <input 
                    type="text" 
                    :value="locationSearchQuery" 
                    @input="e => searchLocation(e.target.value)"
                    @keydown.enter.prevent="searchLocationRemote"
                    @focus="e => { locationInputFocused = true; if (e.target.value.trim().length >= 2 && !locationSearchResults.length && !locationSearchDone) searchLocation(e.target.value) }"
                    @blur="handleLocationBlur"
                    placeholder="搜索并添加城市"
                    class="location-input"
                  />
                  <span v-if="!isUtools" class="location-auto-btn" title="定位当前城市" aria-label="定位当前城市" @click="addCurrentLocation()">
                    <LocateFixed :size="12" />
                  </span>
                  <div
                    v-if="locationInputFocused && (locationSearching || locationSearchResults.length > 0 || (locationSearchDone && locationSearchQuery.trim().length >= 2))"
                    class="location-results"
                  >
                    <div v-if="locationSearching" class="location-result-item location-searching">搜索中...</div>
                    <template v-else-if="locationSearchResults.length > 0">
                      <div 
                        v-for="(item, idx) in locationSearchResults" 
                        :key="item.locationKey || idx"
                        class="location-result-item"
                        @mousedown.prevent="selectLocation(item)"
                      >
                        <span class="result-name">{{ item.name }}</span>
                        <span class="result-path">{{ item.path }}</span>
                      </div>
                      <div
                        v-if="!locationSearchRemoteUsed"
                        class="location-result-item location-remote-more"
                        @mousedown.prevent="searchLocationRemote"
                      >
                        联网搜更多（乡镇/街道）
                      </div>
                    </template>
                    <div v-else class="location-result-item location-empty">未找到匹配城市</div>
                  </div>
                </div>
                <!-- 定位失败提示：仅手动定位失败时在设置面板内就地展示 -->
                <p v-if="locationError" class="location-error">
                  <span class="location-error-text">⚠️ {{ locationError }}</span>
                  <button type="button" class="location-error-retry" @click="addCurrentLocation">重试</button>
                </p>
                <!-- 已添加城市列表（可拖动排序） -->
                <div
                  v-if="weatherLocations.length > 0"
                  class="weather-city-list"
                  :class="{ 'is-sorting': !!cityDragKey }"
                >
                  <div
                    v-for="loc in weatherLocations" :key="locKey(loc)"
                    class="weather-city-item"
                    :class="{
                      active: activeLocationKey === locKey(loc),
                      dragging: cityDragKey === locKey(loc)
                    }"
                    :data-city-key="locKey(loc)"
                    :title="weatherErrors[locKey(loc)] || loc.name"
                    @click="onCityItemClick(locKey(loc))"
                  >
                    <button
                      type="button"
                      class="city-item-grip"
                      title="拖动排序（或用 ↑ ↓ 键）"
                      aria-label="拖动排序"
                      :disabled="weatherLocations.length < 2"
                      @pointerdown="onCityDragStart(locKey(loc), $event)"
                      @click.stop
                      @keydown.up.prevent="moveCityBy(locKey(loc), -1)"
                      @keydown.down.prevent="moveCityBy(locKey(loc), 1)"
                    >
                      <GripVertical :size="12" />
                    </button>
                    <span class="city-item-name">{{ loc.name }}</span>
                    <span class="city-item-temp" :class="{ error: weatherErrors[locKey(loc)] }">
                      <template v-if="weatherPending[locKey(loc)]">…</template>
                      <template v-else-if="weatherDataMap[locKey(loc)]">{{ weatherDataMap[locKey(loc)].temp }}°</template>
                      <template v-else>—</template>
                    </span>
                    <button
                      class="city-item-del"
                      type="button"
                      :aria-label="`删除 ${loc.name}`"
                      title="删除"
                      @click.stop="removeWeatherLocation(locKey(loc))"
                    >
                      <X :size="12" />
                    </button>
                  </div>
                </div>
                <p v-if="locationSearchError" class="location-error">
                  <span class="location-error-text">⚠️ {{ locationSearchError }}</span>
                </p>
                <p v-if="weatherLimitReached || locationHint" class="city-list-hint">
                  {{ locationHint || `最多添加 ${MAX_WEATHER_CITIES} 个城市` }}
                </p>

                <!-- 接口凭据：默认折叠，按需展开 -->
                <div class="weather-api-settings">
                  <div class="api-settings-toggle" @click="toggleApiSettings">
                    <span>接口设置</span>
                    <span v-if="hasCustomApiKeys" class="api-custom-badge">已自定义</span>
                    <span class="expand-icon">{{ showApiSettings ? '▲' : '▼' }}</span>
                  </div>
                  <div v-if="showApiSettings" class="api-settings-body">
                    <input
                      type="password"
                      v-model="caiyunTokenInput"
                      class="api-key-input"
                      placeholder="彩云 token（可选）"
                      aria-label="彩云天气 token"
                      autocomplete="off"
                    />
                    <input
                      type="password"
                      v-model="amapKeyInput"
                      class="api-key-input"
                      placeholder="高德 key（可选）"
                      aria-label="高德 Web 服务 key"
                      autocomplete="off"
                    />
                    <div class="api-settings-actions">
                      <button type="button" class="api-save-btn" @click="saveApiKeys">保存</button>
                      <button type="button" class="api-clear-btn" @click="clearApiKeys">清除</button>
                    </div>
                    <p class="api-settings-hint" :class="{ saved: !!apiHint }">
                      {{ apiHint || '留空使用内置服务，凭据仅存本机' }}
                    </p>
                  </div>
                </div>
              </div>
            </div>
            
            <div class="settings-separator"></div>
            
            <div class="settings-section">
              <div class="section-title">
                关于{{ projectConfig.name }}
                <span class="version-badge">v{{ projectConfig.version }}</span>
              </div>
              <div class="about-info">
                <div class="about-item link-item" @click="openExternalLink(projectConfig.github)">
                  <Github :size="14" class="about-icon" />
                  <span class="link-text">GitHub 源码</span>
                </div>
                <div class="about-item link-item" @click="openExternalLink(projectConfig.website)">
                  <ExternalLink :size="14" class="about-icon" />
                  <span class="link-text">网页版地址</span>
                </div>
                <div class="about-item">
                  <User :size="14" class="about-icon" />
                  <span>作者: {{ projectConfig.author }}</span>
                </div>
                <div class="about-source-row" @click="showSourceNote = !showSourceNote" title="点击查看数据说明">
                  <span>数据来源：{{ WEATHER_SOURCE_LABEL }} / {{ GEO_SOURCE_LABEL }}</span>
                  <span class="expand-icon">{{ showSourceNote ? '▲' : '▼' }}</span>
                </div>
                <div v-if="showSourceNote" class="about-source-detail">
                  {{ WEATHER_SOURCE_LABEL }}（{{ WEATHER_SOURCE_DOMAIN }}）与{{ GEO_SOURCE_LABEL }}（{{ GEO_SOURCE_DOMAIN }}），默认经 cal.heshe.tech 转发，仅发送城市名与经纬度；填自有凭据后 uTools 内直连。
                </div>
              </div>
            </div>
            
            <div class="settings-footer">
              <div class="slogan">{{ projectConfig.description }}</div>
            </div>
          </div>
        </div>
      </div>
    </header>

    <div class="main-content">
      <!-- Calendar Grid -->
      <div class="calendar-grid-wrapper" @wheel.prevent="handleScroll">
        <div class="week-header">
          <div v-for="w in weekDays" :key="w" class="week-day">{{ w }}</div>
        </div>
        <div class="grid-stage">
          <Transition :name="transitionName">
            <div class="grid" :key="currentMonth.format('YYYY-MM')">
              <div 
                v-for="day in calendarDays" 
                :key="day.date.toString()" 
                class="day-cell"
                :class="{ 
                  'other-month': !day.isCurrentMonth, 
                  'today': day.isToday,
                  'selected': day.isSelected,
                  'weekend': day.date.day() === 0 || day.date.day() === 6,
                  'has-custom-event': day.customEvents.length > 0
                }"
                :title="day.customEventTooltip || undefined"
                @click="selectDate(day)"
              >
                <span v-if="day.customEvents.length > 0" class="custom-event-dot" aria-hidden="true"></span>
                <div class="solar-day">{{ day.date.date() }}</div>
                <div v-if="day.displayLabels.length > 1" class="lunar-day-slot">
                  <Transition name="festival-ticker">
                    <div
                      :key="festivalTickerStep % day.displayLabels.length"
                      class="lunar-day"
                      :class="getActiveCellLabel(day).isCustom ? 'custom-event-label' : 'festival'"
                    >
                      {{ getActiveCellLabel(day).text }}
                    </div>
                  </Transition>
                </div>
                <div
                  v-else-if="day.displayLabels.length === 1"
                  class="lunar-day"
                  :class="day.displayLabels[0].isCustom ? 'custom-event-label' : 'festival'"
                >
                  {{ day.displayLabels[0].text }}
                </div>
                <div v-else class="lunar-day">
                  {{ day.lunarText }}
                </div>
                <div v-if="day.holiday" class="holiday-tag" :class="day.holiday.isWork ? 'work' : 'rest'">
                  {{ day.holiday.isWork ? '班' : '休' }}
                </div>
              </div>
            </div>
          </Transition>
        </div>
      </div>

      <!-- Almanac Details -->
      <aside class="almanac-panel">
        <div class="almanac-header">
          <div class="big-day">{{ selectedDate.date() }}</div>
          <div class="detail-info">
            <div class="solar-full">{{ almanacInfo.solarDate }}</div>
            <div class="lunar-full">{{ almanacInfo.lunarDate }}</div>
          </div>
          <button
            type="button"
            class="almanac-add-event-btn"
            title="添加纪念日"
            aria-label="添加纪念日"
            @click="openAddEventModal()"
          >
            <Plus :size="15" />
          </button>
        </div>

        <!-- 当日自定义纪念日 -->
        <div v-if="selectedDayCustomEvents.length > 0" class="custom-events-section">
          <div
            v-for="item in selectedDayCustomEvents"
            :key="item.event.id"
            class="custom-event-card"
          >
            <div class="custom-event-card-head">
              <span class="custom-event-icon" :class="'is-' + item.event.type">
                <Heart v-if="item.event.type === 'anniversary'" :size="12" />
                <Cake v-else-if="item.event.type === 'birthday'" :size="12" />
                <Flag v-else :size="12" />
              </span>
              <span class="custom-event-title" :title="item.event.title">{{ item.event.title }}</span>
              <span v-if="item.milestoneLabel" class="custom-event-milestone">{{ item.milestoneLabel }}</span>
              <div class="custom-event-actions" :class="{ 'is-confirming': pendingDeleteEventId === item.event.id }">
                <template v-if="pendingDeleteEventId === item.event.id">
                  <button type="button" class="custom-event-confirm-del" @click.stop="handleDeleteCustomEvent(item.event.id)">删</button>
                  <button type="button" class="custom-event-cancel-del" @click.stop="pendingDeleteEventId = ''">取消</button>
                </template>
                <template v-else>
                  <button type="button" class="custom-event-act-btn" title="编辑" aria-label="编辑纪念日" @click.stop="openEditEventModal(item.event)">
                    <Pencil :size="12" />
                  </button>
                  <button type="button" class="custom-event-act-btn is-danger" title="删除" aria-label="删除纪念日" @click.stop="pendingDeleteEventId = item.event.id">
                    <Trash2 :size="12" />
                  </button>
                </template>
              </div>
            </div>
            <div class="custom-event-meta">{{ item.ruleSummary }}</div>
            <div v-if="item.event.note" class="custom-event-note" :title="item.event.note">{{ item.event.note }}</div>
          </div>
        </div>
        
        <!-- 节日显示区域 -->
        <div v-if="selectedDayFestivals.length > 0" class="festival-section">
          <div class="festival-list">
            <span 
              v-for="(festival, index) in selectedDayFestivals" 
              :key="index"
              class="festival-item"
              :class="'festival-' + festival.type"
              @click="openFestivalCard(festival, $event)"
              title="点击查看详情"
            >
              {{ festival.name }}
            </span>
          </div>
        </div>
        
        <div class="almanac-body">
          <div class="yi-ji">
            <div class="item yi">
              <span class="label">宜</span>
              <div class="content">{{ almanacInfo.yi.join(' ') }}</div>
            </div>
            <div class="item ji">
              <span class="label">忌</span>
              <div class="content">{{ almanacInfo.ji.join(' ') }}</div>
            </div>
          </div>

          <div class="almanac-board">
            <dl class="other-details">
              <div class="detail-card detail-card-full detail-card-ganzhi">
                <dt class="detail-card-label">干支</dt>
                <dd class="detail-card-value">{{ almanacInfo.ganZhi }}</dd>
              </div>
              <div class="detail-card is-compact">
                <dt class="detail-card-label">胎神方位</dt>
                <dd class="detail-card-value">{{ almanacInfo.taiShen }}</dd>
              </div>
              <div class="detail-card is-compact">
                <dt class="detail-card-label">五行</dt>
                <dd class="detail-card-value">{{ almanacInfo.wuXing }}</dd>
              </div>
              <div class="detail-card detail-card-full is-highlighted">
                <dt class="detail-card-label">彭祖百忌</dt>
                <dd class="detail-card-value">{{ almanacInfo.pengZu }}</dd>
              </div>
              <div class="detail-card detail-card-full is-highlighted">
                <dt class="detail-card-label">冲煞</dt>
                <dd class="detail-card-value">{{ almanacInfo.chong }} (煞{{ almanacInfo.sha }})</dd>
              </div>
            </dl>
          </div>
          
          <!-- 十二时辰吉凶 -->
          <div class="shichen-section">
            <div class="shichen-compact">
              <span 
                v-for="(sc, idx) in shichenInfo" 
                :key="sc.name" 
                class="shichen-tag"
                :class="{ 'is-ji': sc.isYellowRoad, 'is-xiong': !sc.isYellowRoad, 'is-current': sc.isCurrent, 'is-active': activeShichen === idx }"
                @click="toggleShichen(idx)"
              >{{ sc.name[0] }}{{ sc.luck }}</span>
            </div>
            <transition name="shichen-detail-fade" mode="out-in">
              <div v-if="activeShichen >= 0" class="shichen-detail" :key="activeShichen">
                <div class="shichen-detail-header">
                  <span class="shichen-detail-name">{{ shichenInfo[activeShichen].name }}</span>
                  <span class="shichen-detail-time">{{ shichenInfo[activeShichen].timeRange }}</span>
                  <span class="shichen-detail-luck" :class="{ 'is-ji': shichenInfo[activeShichen].isYellowRoad, 'is-xiong': !shichenInfo[activeShichen].isYellowRoad }">{{ shichenInfo[activeShichen].isYellowRoad ? '黄道' : '黑道' }}</span>
                </div>
                <div class="shichen-detail-body">
                  <span class="shichen-detail-item"><span class="shichen-detail-label">干支</span>{{ shichenInfo[activeShichen].ganZhi }}</span>
                  <span class="shichen-detail-item"><span class="shichen-detail-label">神煞</span>{{ shichenInfo[activeShichen].god }}</span>
                </div>
                <div v-if="shichenInfo[activeShichen].recommends.length" class="shichen-detail-row is-yi">
                  <span class="shichen-detail-label">宜</span>
                  <span>{{ shichenInfo[activeShichen].recommends.join(' ') }}</span>
                </div>
                <div v-if="shichenInfo[activeShichen].avoids.length" class="shichen-detail-row is-ji">
                  <span class="shichen-detail-label">忌</span>
                  <span>{{ shichenInfo[activeShichen].avoids.join(' ') }}</span>
                </div>
              </div>
            </transition>
          </div>
        </div>
      </aside>
    </div>

    <!-- 节日弹出卡片 -->
    <Teleport to="body">
      <div v-if="showFestivalCard && selectedFestival" 
           class="festival-card" 
           :class="{ 'show-above': festivalCardPosition.showAbove }"
           :style="{ left: festivalCardPosition.x + 'px', top: festivalCardPosition.y + 'px' }"
           @click.stop
      >
        <div class="festival-card-name">{{ selectedFestival.name }}</div>
        <div class="festival-card-date">{{ selectedFestival.dateStr }}</div>
        <div v-if="getFestivalDescription(selectedFestival.name)" class="festival-card-desc">
          {{ getFestivalDescription(selectedFestival.name) }}
        </div>
        <div class="festival-card-countdown">
          <template v-if="selectedFestival.countdown.text">{{ selectedFestival.countdown.text }}</template>
          <template v-else>
            <span class="countdown-num">{{ selectedFestival.countdown.num }}</span>
            <span class="countdown-unit">{{ selectedFestival.countdown.unit }}</span>
          </template>
        </div>
        <button class="festival-card-btn" @click="openBaikeLink(selectedFestival.name)">
          <ExternalLink :size="14" />
          查看百度百科
        </button>
      </div>
    </Teleport>

    <!-- 自定义纪念日新增/编辑弹窗 -->
    <CustomEventModal
      :visible="showEventModal"
      :event="editingEvent"
      :initial-date="eventModalInitialDate"
      @close="closeEventModal"
      @save="handleSaveCustomEvent"
      @delete="handleDeleteCustomEvent"
    />

    <!-- 首次开启天气时的非阻塞轻提示 -->
    <div v-if="weatherNoticeVisible" class="weather-notice-toast" role="status" aria-live="polite">
      <p class="weather-notice-text">
        天气与乡镇搜索来自{{ WEATHER_SOURCE_LABEL }}（{{ WEATHER_SOURCE_DOMAIN }}）、{{ GEO_SOURCE_LABEL }}（{{ GEO_SOURCE_DOMAIN }}），默认经 cal.heshe.tech 转发，仅发送所选城市与经纬度。
      </p>
      <div class="weather-notice-actions">
        <button type="button" class="weather-notice-close" @click="disableWeatherFromNotice">关闭天气</button>
        <button type="button" class="weather-notice-btn" @click="dismissWeatherNotice">知道了</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.calendar-container {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  background-color: var(--bg-color);
  color: var(--text-color);
  font-family: var(--he-font-body, "PingFang SC", "Microsoft YaHei", sans-serif);
  overflow: hidden;
  user-select: none;
  --rest-color: #ef4444;
  --work-color: #6b7280;
  transition: background-color 0.25s ease, color 0.25s ease;
}

.he-ribbon {
  height: var(--he-ribbon-height, 0px);
  background: var(--he-ink, var(--primary-color));
  flex-shrink: 0;
  position: relative;
  z-index: 12;
  transition: height 0.2s ease, background-color 0.25s ease;
}

.calendar-atmosphere {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 2;
}

.calendar-header {
  position: relative;
  z-index: 10;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  background-color: var(--header-bg);
  border-bottom: var(--he-border-width, 1px) solid var(--border-color);
  backdrop-filter: var(--he-backdrop, none);
  -webkit-backdrop-filter: var(--he-backdrop, none);
  box-shadow: var(--he-surface-highlight, none), var(--he-shadow-sm, 0 2px 4px rgba(0,0,0,0.02));
  transition: background-color 0.25s ease, border-color 0.25s ease;
}

.year-month {
  font-family: var(--he-font-display, var(--he-font-body));
  font-size: 1.25rem;
  font-weight: 600;
  color: var(--he-ink, var(--primary-color));
  cursor: pointer;
  padding: 4px 8px;
  border-radius: var(--he-radius-sm, 6px);
  border: 1px solid transparent;
  transition: all 0.2s;
  margin-right: 4px;
  white-space: nowrap;
  flex-shrink: 0;
}

.year-month:hover {
  background-color: var(--hover-bg);
}

.year-month.active {
  background-color: var(--primary-color);
  color: var(--on-primary, #ffffff);
  border-color: var(--he-primary-border, transparent);
}

.day-diff {
  font-size: 0.85rem;
  color: var(--accent-color);
  margin-left: 8px;
  padding: 2px 8px;
  background-color: var(--hover-bg);
  border-radius: var(--he-radius-sm, 4px);
  white-space: nowrap;
  flex-shrink: 0;
}

.current-info {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
  flex: 1 1 auto;
}

.picker-dropdown {
  position: absolute;
  top: calc(100% + 8px);
  left: 0;
  background: var(--panel-bg);
  border-radius: var(--he-radius-md, 8px);
  box-shadow: var(--he-surface-highlight, none), var(--he-shadow-lg, 0 4px 12px rgba(0,0,0,0.15));
  backdrop-filter: var(--he-backdrop, none);
  -webkit-backdrop-filter: var(--he-backdrop, none);
  z-index: 200;
  min-width: 120px;
  border: var(--he-border-width, 1px) solid var(--border-color);
}

.year-picker {
  display: grid;
  grid-template-columns: repeat(3, auto);
  gap: 4px;
  padding: 8px;
  overflow: hidden;
}

.month-picker {
  display: grid;
  grid-template-columns: repeat(3, auto);
  gap: 4px;
  padding: 8px;
}

.picker-item {
  padding: 8px 10px;
  text-align: center;
  cursor: pointer;
  border-radius: var(--he-radius-sm, 6px);
  border: 1px solid transparent;
  transition: all 0.2s;
  font-size: 0.9rem;
  color: var(--text-color);
  white-space: nowrap;
}

.picker-item:hover {
  background-color: var(--hover-bg);
}

.picker-item.active {
  background-color: var(--primary-color);
  color: var(--on-primary, #ffffff);
  border-color: var(--he-primary-border, transparent);
  font-weight: 600;
}

.actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.icon-btn, .text-btn {
  background: none;
  border: var(--he-border-width, 1px) solid var(--border-color);
  border-radius: var(--he-radius-sm, 6px);
  padding: 4px 8px;
  cursor: pointer;
  color: var(--he-ink, var(--primary-color));
  transition: all 0.2s;
  display: flex;
  align-items: center;
  justify-content: center;
  white-space: nowrap;
  flex-shrink: 0;
}

.icon-btn:hover, .text-btn:hover {
  background-color: var(--hover-bg);
  border-color: var(--he-ink, var(--primary-color));
}

.icon-btn.active, .icon-btn:hover {
  background-color: var(--hover-bg);
  border-color: var(--he-ink, var(--primary-color));
}

/* .theme-trigger 统一使用 .icon-btn 的颜色定义，无需额外样式 */

.theme-picker {
  position: relative;
  display: flex;
  align-items: center;
}

.theme-options {
  position: absolute;
  top: calc(100% + 12px);
  right: 0;
  width: 276px;
  max-height: min(calc(100vh - 140px), 520px);
  overflow-y: auto;
  scrollbar-gutter: stable;
  background: var(--panel-bg);
  padding: 12px;
  border-radius: var(--he-radius-md, 12px);
  box-shadow: var(--he-surface-highlight, none), var(--he-shadow-lg, 0 8px 24px rgba(0,0,0,0.16));
  backdrop-filter: var(--he-backdrop, none);
  -webkit-backdrop-filter: var(--he-backdrop, none);
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 300;
  border: var(--he-border-width, 1px) solid var(--border-color);
}

.theme-options::-webkit-scrollbar {
  width: 4px;
}

.theme-options::-webkit-scrollbar-thumb {
  background: var(--scrollbar-thumb, rgba(0, 0, 0, 0.14));
  border-radius: 2px;
}

.theme-options::-webkit-scrollbar-track {
  background: transparent;
}

.theme-popover-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.theme-current-label {
  font-family: var(--he-font-display, var(--he-font-body));
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--he-ink, var(--text-color));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.motion-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  border-radius: var(--he-radius-badge, 999px);
  border: 1px solid var(--border-color);
  background: var(--hover-bg);
  color: var(--secondary-text);
  font-size: 0.68rem;
  line-height: 1.2;
  cursor: pointer;
  flex-shrink: 0;
  transition: all 0.2s;
}

.motion-chip:hover {
  border-color: var(--he-ink, var(--primary-color));
  color: var(--text-color);
}

.motion-chip.active {
  background: var(--he-primary-soft, var(--hover-bg));
  border-color: var(--he-ink, var(--primary-color));
  color: var(--he-ink, var(--primary-color));
  font-weight: 500;
}

.color-mode-switch,
.texture-switch {
  display: flex;
  gap: 4px;
  padding: 3px;
  background: var(--hover-bg);
  border-radius: var(--he-radius-sm, 8px);
}

.mode-btn,
.texture-btn {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 5px 6px;
  border: 1px solid transparent;
  background: none;
  border-radius: var(--he-radius-sm, 6px);
  cursor: pointer;
  font-size: 0.76rem;
  color: var(--secondary-text);
  transition: all 0.2s;
}

.mode-btn:hover,
.texture-btn:hover {
  color: var(--text-color);
  background: var(--he-primary-soft, rgba(255,255,255,0.08));
}

.mode-btn.active,
.texture-btn.active {
  background: var(--panel-bg);
  color: var(--he-ink, var(--primary-color));
  border-color: var(--border-color);
  font-weight: 600;
  box-shadow: var(--he-shadow-sm, 0 1px 3px rgba(0,0,0,0.08));
}

.palette-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}

.palette-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 7px 4px 6px;
  border-radius: var(--he-radius-sm, 8px);
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  transition: background-color 0.18s, border-color 0.18s, transform 0.18s;
}

.palette-tile:hover {
  background: var(--hover-bg);
  transform: translateY(-1px);
}

.palette-tile.active {
  background: var(--he-primary-soft, var(--hover-bg));
  border-color: var(--he-ink, var(--primary-color));
}

.palette-dot {
  position: relative;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1px solid var(--border-color);
  box-shadow: inset 0 1px 2px rgba(255, 255, 255, 0.35);
  flex-shrink: 0;
}

.palette-seal {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  border: 1.5px solid var(--panel-bg);
}

.palette-tile-name {
  font-size: 0.72rem;
  line-height: 1.2;
  color: var(--text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

.palette-tile.active .palette-tile-name {
  color: var(--he-ink, var(--primary-color));
  font-weight: 600;
}

.solar-drawer-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 5px 6px;
  border: none;
  border-radius: var(--he-radius-sm, 6px);
  background: transparent;
  color: var(--secondary-text);
  font-size: 0.74rem;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}

.solar-drawer-toggle:hover,
.solar-drawer-toggle.active {
  background: var(--hover-bg);
  color: var(--he-ink, var(--text-color));
}

.solar-drawer-meta {
  margin-left: auto;
  font-size: 0.68rem;
  color: var(--he-ink, var(--primary-color));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 96px;
}

.solar-drawer-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 2px;
}

.solar-season-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.solar-season-label {
  font-size: 0.66rem;
  font-weight: 600;
  color: var(--secondary-text);
  letter-spacing: 0.04em;
}

.solar-chip-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
}

.festival-chip-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px;
}

.solar-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 6px;
  border-radius: var(--he-radius-sm, 6px);
  border: 1px solid var(--border-color);
  background: var(--cell-bg);
  color: var(--text-color);
  font-size: 0.7rem;
  cursor: pointer;
  transition: border-color 0.15s, background-color 0.15s;
  min-width: 0;
}

.solar-chip:hover {
  border-color: var(--he-ink, var(--primary-color));
  background: var(--hover-bg);
}

.solar-chip.active {
  border-color: var(--he-ink, var(--primary-color));
  background: var(--he-primary-soft, var(--hover-bg));
  color: var(--he-ink, var(--primary-color));
  font-weight: 600;
}

.solar-chip-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
  border: 1px solid rgba(0, 0, 0, 0.12);
}

.solar-chip-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.settings-wrapper {
  position: relative;
}

.settings-panel {
  position: absolute;
  top: calc(100% + 12px);
  right: 0;
  width: 232px;
  max-height: min(calc(100vh - 140px), 520px);
  overflow-y: auto;
  /* 预留滚动条位置，避免内容出现/消失时面板整体晃动 */
  scrollbar-gutter: stable;
  background: var(--panel-bg);
  border-radius: var(--he-radius-md, 12px);
  padding: 14px;
  z-index: 300;
  border: var(--he-border-width, 1px) solid var(--border-color);
  box-shadow: var(--he-surface-highlight, none), var(--he-shadow-lg, 0 10px 15px -3px rgba(0, 0, 0, 0.1));
  backdrop-filter: var(--he-backdrop, none);
  -webkit-backdrop-filter: var(--he-backdrop, none);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.settings-panel::-webkit-scrollbar {
  width: 4px;
}

.settings-panel::-webkit-scrollbar-thumb {
  background: var(--scrollbar-thumb, rgba(0, 0, 0, 0.12));
  border-radius: 2px;
}

.settings-panel::-webkit-scrollbar-track {
  background: transparent;
}

.settings-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-title {
  font-size: 0.75rem;
  font-weight: 600;
  color: #9ca3af;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.version-badge {
  font-size: 0.65rem;
  font-weight: 500;
  padding: 1px 6px;
  background: var(--bg-color);
  border: 1px solid var(--accent-color);
  border-radius: 4px;
  color: var(--accent-color);
  letter-spacing: 0;
}

.settings-footer {
  margin-top: 4px;
  padding-top: 12px;
  border-top: 1px dashed var(--bg-color);
  text-align: center;
}

.slogan {
  font-size: 0.75rem;
  color: var(--accent-color);
  font-style: italic;
  opacity: 0.8;
  position: relative;
  display: inline-block;
}

.slogan::before, .slogan::after {
  content: '"';
  font-family: serif;
  opacity: 0.5;
  font-size: 1.2rem;
  line-height: 1;
  vertical-align: middle;
  color: var(--primary-color);
}

.slogan::before { margin-right: 2px; }
.slogan::after { margin-left: 2px; }

.setting-options {
  display: flex;
  background: var(--hover-bg);
  padding: 3px;
  border-radius: 8px;
}

.option-btn {
  flex: 1;
  border: none;
  background: none;
  padding: 6px;
  font-size: 0.85rem;
  cursor: pointer;
  border-radius: 6px;
  color: var(--secondary-text);
  transition: all 0.2s;
}

.option-btn.active {
  background: var(--panel-bg);
  color: var(--he-ink, var(--primary-color));
  box-shadow: var(--he-shadow-sm, 0 1px 3px rgba(0,0,0,0.1));
}

.settings-separator {
  height: 1px;
  background: var(--border-color);
  margin: 4px 0;
}

.about-info {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.about-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.85rem;
  color: var(--text-color);
  opacity: 0.8;
}

.about-icon {
  color: var(--accent-color);
  opacity: 0.8;
}

.about-item.link-item {
  cursor: pointer;
  transition: opacity 0.2s;
}

.about-item.link-item:hover {
  opacity: 0.8;
}

.about-item.link-item:hover .link-text {
  color: var(--he-ink, var(--primary-color));
  text-decoration: underline;
}

.link-text {
  transition: color 0.2s;
}

.icon-btn.active {
  background-color: var(--hover-bg);
  border-color: var(--he-ink, var(--primary-color));
  color: var(--he-ink, var(--primary-color));
}

.shadow-lg {
  box-shadow: var(--he-shadow-lg, 0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05));
}

.main-content {
  position: relative;
  z-index: 1;
  display: flex;
  flex: 1;
  overflow: hidden;
}

.calendar-grid-wrapper {
  flex: 1;
  padding: 16px;
  display: flex;
  flex-direction: column;
}

.week-header {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  text-align: center;
  margin-bottom: 8px;
  font-weight: 600;
  color: var(--he-ink, var(--primary-color));
}

.grid-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.grid {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  grid-template-rows: repeat(6, 1fr);
  gap: 4px;
}

/* 月份翻页过渡：仿 macOS 日历的滑动翻页 */
/* 竖向（滚轮）：更柔和、稍长，留出起势与回落 */
.slide-up-enter-active,
.slide-up-leave-active,
.slide-down-enter-active,
.slide-down-leave-active {
  transition: transform 0.5s cubic-bezier(0.22, 0.61, 0.36, 1);
  will-change: transform;
}

/* 横向（箭头）：略快，离散操作更利落 */
.slide-left-enter-active,
.slide-left-leave-active,
.slide-right-enter-active,
.slide-right-leave-active {
  transition: transform 0.4s cubic-bezier(0.22, 0.61, 0.36, 1);
  will-change: transform;
}

/* 竖向：下一月向上滑出 */
.slide-up-enter-from { transform: translateY(100%); }
.slide-up-leave-to { transform: translateY(-100%); }

/* 竖向：上一月向下滑出 */
.slide-down-enter-from { transform: translateY(-100%); }
.slide-down-leave-to { transform: translateY(100%); }

/* 横向：下一月向左滑出 */
.slide-left-enter-from { transform: translateX(100%); }
.slide-left-leave-to { transform: translateX(-100%); }

/* 横向：上一月向右滑出 */
.slide-right-enter-from { transform: translateX(-100%); }
.slide-right-leave-to { transform: translateX(100%); }

/* 跳转（年份/月份选择器、今天按钮）：淡入淡出 */
.month-fade-enter-active,
.month-fade-leave-active {
  transition: opacity 0.2s ease;
}
.month-fade-enter-from,
.month-fade-leave-to {
  opacity: 0;
}

.day-cell {
  background-color: var(--cell-bg);
  border-radius: var(--he-radius-sm, 8px);
  padding: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  position: relative;
  transition: all 0.2s;
  border: var(--he-border-width, 1px) solid transparent;
  box-shadow: var(--he-surface-highlight, none);
}

.texture-seal .day-cell {
  border-color: var(--border-color);
}

.texture-porcelain .day-cell {
  border-color: var(--border-color);
  backdrop-filter: var(--he-backdrop, none);
  -webkit-backdrop-filter: var(--he-backdrop, none);
}

.day-cell:hover {
  background-color: var(--hover-bg);
  transform: translateY(-2px);
  box-shadow: var(--he-surface-highlight, none), var(--he-shadow-sm, 0 4px 8px rgba(0,0,0,0.05));
}

.day-cell.selected {
  border-color: var(--he-ink, var(--primary-color));
  background-color: var(--he-primary-soft, var(--hover-bg));
}

.day-cell.today {
  background-color: var(--primary-color);
  border-color: var(--he-primary-border, var(--primary-color));
  box-shadow: var(--he-shadow-md, 0 4px 12px var(--he-primary-soft));
  z-index: 1;
}

.day-cell.today .solar-day,
.day-cell.today .lunar-day {
  color: var(--on-primary, #ffffff) !important;
}

.day-cell.today .custom-event-dot {
  background-color: var(--on-primary, #ffffff);
}

.custom-event-dot {
  position: absolute;
  top: 6px;
  left: 6px;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background-color: var(--primary-color);
  pointer-events: none;
}

.day-cell.other-month {
  opacity: 0.3;
}

.solar-day {
  font-size: 1.1rem;
  font-weight: 500;
  margin-bottom: 2px;
}

.day-cell.weekend .solar-day {
  color: var(--rest-color);
}

.lunar-day {
  font-size: 0.75rem;
  line-height: 1.25;
  color: var(--secondary-text);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lunar-day-slot {
  position: relative;
  width: 100%;
  height: 1.25em;
  line-height: 1.25;
  font-size: 0.75rem;
  overflow: hidden;
}

.lunar-day-slot .lunar-day {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: inherit;
}

.festival-ticker-enter-active,
.festival-ticker-leave-active {
  transition: transform 0.42s cubic-bezier(0.22, 0.61, 0.36, 1), opacity 0.34s ease;
  will-change: transform, opacity;
}

.festival-ticker-enter-from {
  transform: translateY(100%);
  opacity: 0;
}

.festival-ticker-leave-to {
  transform: translateY(-100%);
  opacity: 0;
}

.lunar-day.festival {
  color: var(--accent-color);
  font-weight: 500;
}

.lunar-day.custom-event-label {
  color: var(--primary-color);
  font-weight: 500;
}

.holiday-tag {
  position: absolute;
  top: 4px;
  right: 4px;
  font-size: 0.65rem;
  padding: 1px 3px;
  border-radius: 3px;
  line-height: 1;
}

.holiday-tag.rest {
  background-color: var(--rest-color);
  color: white;
}

.holiday-tag.work {
  background-color: var(--work-color);
  color: white;
}

.almanac-panel {
  width: 280px;
  background-color: var(--panel-bg);
  border-left: var(--he-border-width, 1px) solid var(--almanac-soft-line);
  box-shadow: var(--he-surface-highlight, none);
  backdrop-filter: var(--he-backdrop, none);
  -webkit-backdrop-filter: var(--he-backdrop, none);
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  overflow-x: hidden;
  min-height: 0;
  scrollbar-gutter: stable;
  overflow-anchor: none;
  --almanac-shadow: 0 2px 6px var(--almanac-shadow-color);
}

/* 黄历面板滚动条样式 */
.almanac-panel::-webkit-scrollbar {
  width: 4px;
}
.almanac-panel::-webkit-scrollbar-thumb {
  background: var(--scrollbar-thumb, rgba(0,0,0,0.12));
  border-radius: 2px;
}
.almanac-panel::-webkit-scrollbar-track {
  background: transparent;
}

.almanac-header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--almanac-line);
  position: relative;
}

.big-day {
  font-family: var(--he-font-display, var(--he-font-body));
  font-size: 3rem;
  font-weight: 700;
  line-height: 1;
  color: var(--almanac-gold);
  text-shadow: 0 2px 12px var(--almanac-text-shadow-color);
}

.detail-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.almanac-add-event-btn {
  margin-left: auto;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border-radius: var(--he-radius-sm, 7px);
  border: 1px solid var(--almanac-soft-line);
  background: var(--almanac-board-bg);
  color: var(--almanac-gold);
  cursor: pointer;
  transition: background-color 0.15s, border-color 0.15s, color 0.15s;
}

.almanac-add-event-btn:hover {
  background: var(--hover-bg);
  border-color: var(--primary-color);
  color: var(--primary-color);
}

/* 右侧当日自定义纪念日卡片 */
.custom-events-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.custom-event-card {
  position: relative;
  padding: 8px 10px 8px 11px;
  border-radius: var(--he-radius-sm, 8px);
  background: var(--event-card-bg, var(--almanac-board-bg));
  border: 1px solid var(--event-card-border, var(--almanac-soft-line));
  border-left: 3px solid var(--primary-color);
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: background-color 0.15s ease;
}

.custom-event-card:hover {
  background: var(--event-card-hover-bg, var(--hover-bg));
}

.custom-event-card-head {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.custom-event-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--primary-color);
  flex-shrink: 0;
}

.custom-event-title {
  font-size: 0.84rem;
  font-weight: 600;
  color: var(--text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}

.custom-event-milestone {
  flex-shrink: 0;
  font-size: 0.66rem;
  font-weight: 500;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--event-badge-bg, var(--hover-bg));
  color: var(--almanac-gold, var(--accent-color));
  white-space: nowrap;
}

.custom-event-actions {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.custom-event-card:hover .custom-event-actions,
.custom-event-card:focus-within .custom-event-actions,
.custom-event-actions.is-confirming {
  opacity: 1;
}

.custom-event-act-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--secondary-text);
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
}

.custom-event-act-btn:hover {
  background: var(--hover-bg);
  color: var(--primary-color);
}

.custom-event-act-btn.is-danger:hover {
  color: var(--error-color, #dc2626);
}

.custom-event-confirm-del {
  padding: 1px 6px;
  border: none;
  border-radius: 4px;
  background: var(--error-color, #dc2626);
  color: #ffffff;
  font-size: 0.66rem;
  cursor: pointer;
}

.custom-event-cancel-del {
  padding: 1px 4px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--secondary-text);
  font-size: 0.66rem;
  cursor: pointer;
}

.custom-event-cancel-del:hover {
  color: var(--text-color);
}

.custom-event-meta {
  font-size: 0.7rem;
  color: var(--secondary-text);
  line-height: 1.3;
}

.custom-event-note {
  font-size: 0.74rem;
  color: var(--text-color);
  opacity: 0.85;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.solar-full {
  font-weight: 600;
  font-size: 0.95rem;
  color: var(--text-color);
}

.lunar-full {
  font-size: 0.88rem;
  color: var(--secondary-text);
}

.almanac-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.almanac-board {
  display: flex;
  flex-direction: column;
  gap: 0;
  border-radius: var(--he-radius-md, 12px);
  border: var(--he-border-width, 1px) solid var(--almanac-soft-line);
  overflow: hidden;
  background: var(--almanac-board-bg);
  box-shadow: var(--he-surface-highlight, none);
}

.yi-ji {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin: 0;
  padding-bottom: 8px;
  border-bottom: none;
}

.yi-ji .item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0;
  min-height: 70px;
  background: transparent;
}

.yi-ji .item + .item {
  border-left: none;
}

.yi-ji .label { 
  width: 20px;
  height: 20px;
  border-radius: 999px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--almanac-gold);
  flex-shrink: 0;
  font-weight: 600;
  border: 1px solid currentColor;
  background: transparent;
  padding: 0;
  font-size: 0.72rem;
  line-height: 1;
  margin-bottom: 2px;
}

.yi .label {
  color: var(--almanac-gold);
}

.ji .label {
  color: var(--secondary-text);
}

.yi-ji .content {
  font-size: 0.78rem;
  line-height: 1.4;
  color: var(--text-color);
  letter-spacing: 0.01em;
  writing-mode: horizontal-tb;
  display: block;
  max-height: none;
  overflow: visible;
  align-self: stretch;
}

.yi .content {
  color: var(--almanac-gold);
}

.ji .content {
  color: var(--text-color);
}

.other-details {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px 8px;
  font-size: 0.85rem;
  margin: 0;
}

.detail-card {
  display: flex;
  flex-direction: column;
  gap: 3px;
  justify-content: center;
  min-height: auto;
  padding: 6px 9px 7px;
  background: transparent;
  border: none;
}

.detail-card.is-compact {
  min-height: 56px;
}

.detail-card.is-highlighted {
  background: transparent;
  box-shadow: inset 1px 0 0 var(--almanac-gold-soft);
}

.detail-card-full {
  grid-column: 1 / -1;
}

.detail-card-ganzhi {
  min-height: 50px;
  background: var(--almanac-ganzhi-bg);
}

.detail-card:nth-child(odd):not(.detail-card-full) {
  background: var(--almanac-ganzhi-bg);
  border-radius: 8px;
}

.detail-card-label {
  font-size: 0.72rem;
  line-height: 1.2;
  color: var(--almanac-gold-soft);
  letter-spacing: 0.04em;
}

.detail-card-value {
  margin: 0;
  color: var(--secondary-text);
  font-weight: 500;
  font-size: 0.84rem;
  line-height: 1.34;
  word-break: break-word;
}

/* 十二时辰吉凶 */
.shichen-section {
  padding-top: 10px;
  border-top: none;
  border-radius: 0;
  overflow: visible;
  background: transparent;
  margin-top: 6px;
}

.shichen-compact {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 2px;
  padding: 0;
  background: transparent;
}

.shichen-tag {
  display: block;
  font-size: 0.74rem;
  text-align: center;
  padding: 6px 0 7px;
  border-radius: 0;
  line-height: 1.28;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
  border: none;
  background: var(--panel-bg);
}

.shichen-tag.is-ji {
  color: var(--almanac-gold);
  background-color: var(--almanac-luck-ji-bg);
  font-weight: 600;
}

.shichen-tag.is-xiong {
  color: var(--secondary-text);
  background-color: var(--almanac-board-bg);
}

.shichen-tag.is-current {
  font-weight: 700;
  background-color: var(--almanac-board-bg);
  outline: 1px solid var(--almanac-gold);
  outline-offset: -1px;
}

.shichen-tag.is-active {
  font-weight: 700;
}

.shichen-tag.is-active.is-ji {
  background-color: var(--almanac-board-bg);
}

.shichen-tag.is-active.is-xiong {
  background-color: var(--panel-bg);
}

/* 时辰详情面板 */
.shichen-detail {
  margin-top: 0;
  padding: 7px 9px;
  background: var(--almanac-detail-bg);
  border-top: none;
  border-radius: 0;
  font-size: 0.8rem;
  line-height: 1.4;
  color: var(--text-color, #374151);
}

.shichen-detail-header {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 5px;
  padding-bottom: 4px;
  border-bottom: 1px solid var(--almanac-soft-line);
}

.shichen-detail-name {
  font-weight: 600;
}

.shichen-detail-time {
  font-size: 0.72rem;
  color: var(--secondary-text, #9ca3af);
}

.shichen-detail-luck {
  font-size: 0.7rem;
  padding: 0 5px;
  border-radius: 3px;
  margin-left: auto;
}

.shichen-detail-luck.is-ji {
  color: var(--almanac-gold);
  background: var(--almanac-luck-ji-bg);
}

.shichen-detail-luck.is-xiong {
  color: var(--text-color);
  background: var(--almanac-luck-xiong-bg);
}

.shichen-detail-body {
  display: flex;
  gap: 12px;
  margin-bottom: 2px;
}

.shichen-detail-item {
  display: flex;
  gap: 4px;
}

.shichen-detail-label {
  color: var(--secondary-text, #9ca3af);
  flex-shrink: 0;
}

.shichen-detail-row {
  display: flex;
  gap: 4px;
  margin-top: 2px;
}

.shichen-detail-row.is-yi {
  color: var(--almanac-gold);
}

.shichen-detail-row.is-ji {
  color: var(--text-color);
}

/* 时辰详情展开动画 */
.shichen-detail-fade-enter-active,
.shichen-detail-fade-leave-active {
  transition: opacity 0.15s ease;
}

.shichen-detail-fade-enter-from,
.shichen-detail-fade-leave-to {
  opacity: 0;
}

/* 节日显示标签式开关 */
.festival-header {
  cursor: pointer;
  user-select: none;
}

.festival-count {
  font-size: 0.7rem;
  padding: 1px 6px;
  background: var(--hover-bg);
  border-radius: 10px;
  color: var(--accent-color);
  margin-left: auto;
}

.expand-icon {
  font-size: 0.6rem;
  color: var(--secondary-text);
  margin-left: 6px;
}

.festival-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.festival-tag {
  padding: 4px 10px;
  font-size: 0.75rem;
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.2s;
  background: var(--hover-bg);
  color: var(--secondary-text);
  border: 1px solid transparent;
}

.festival-tag:hover {
  border-color: var(--he-ink, var(--primary-color));
}

.festival-tag.active {
  background: var(--primary-color);
  color: var(--on-primary, #ffffff);
  border-color: var(--he-primary-border, var(--primary-color));
}

/* 天气显示样式 */
.weather-header {
  display: flex;
  align-items: center;
  gap: 4px;
}

.weather-title-icon {
  color: var(--accent-color);
}

.weather-toggle {
  margin-left: auto;
  font-size: 0.7rem;
  padding: 2px 8px;
  border-radius: 10px;
  cursor: pointer;
  background: var(--hover-bg);
  color: var(--secondary-text);
  transition: all 0.2s;
}

.weather-toggle.active {
  background: var(--primary-color);
  color: var(--on-primary, #ffffff);
}

.weather-location-input {
  margin-top: 8px;
}

.location-search-box {
  position: relative;
  display: flex;
  align-items: center;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  background: var(--hover-bg);
  transition: border-color 0.2s;
}

.location-search-box:focus-within {
  border-color: var(--primary-color);
}

.location-search-icon {
  position: absolute;
  left: 8px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--secondary-text);
  opacity: 0.7;
  pointer-events: none;
}

.location-input {
  flex: 1;
  border: none;
  background: transparent;
  padding: 5px 8px;
  font-size: 0.75rem;
  color: var(--text-color);
  outline: none;
  min-width: 60px;
  padding-left: 26px;
}

.location-input::placeholder {
  color: var(--secondary-text);
  opacity: 0.7;
}

.location-auto-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2px 6px;
  cursor: pointer;
  color: var(--secondary-text);
  opacity: 0.6;
  flex-shrink: 0;
  transition: color 0.2s, opacity 0.2s;
}

.location-auto-btn:hover {
  color: var(--primary-color);
  opacity: 1;
}

.location-results {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  background: var(--panel-bg);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  overflow: hidden;
  z-index: 400;
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  max-height: 180px;
  overflow-y: auto;
}

.location-result-item {
  padding: 6px 10px;
  font-size: 0.7rem;
  color: var(--text-color);
  cursor: pointer;
  transition: background 0.15s;
  border-bottom: 1px solid var(--border-color);
  display: flex;
  align-items: center;
  gap: 6px;
}

.location-result-item:last-child {
  border-bottom: none;
}

.location-result-item:hover {
  background: var(--hover-bg);
}

.result-name {
  font-weight: 500;
  white-space: nowrap;
}

.result-path {
  font-size: 0.6rem;
  color: var(--secondary-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.location-result-item.location-searching,
.location-result-item.location-empty {
  color: var(--secondary-text);
  cursor: default;
  text-align: center;
  justify-content: center;
}

.location-result-item.location-searching:hover,
.location-result-item.location-empty:hover {
  background: transparent;
}

.location-result-item.location-remote-more {
  color: var(--secondary-text);
  font-size: 0.65rem;
  justify-content: center;
  border-top: 1px dashed var(--border-color);
}

/* 天气摘要入口（保持单行不折行，不裁剪悬浮详情卡片） */
.weather-brief {
  position: relative;
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  font-size: 0.8rem;
  line-height: 1.25;
  color: var(--secondary-text);
  cursor: default;
  padding: 4px 10px;
  border-radius: 16px;
  transition: background 0.2s;
  margin-left: 8px;
  white-space: nowrap;
  min-width: 0;
  flex-shrink: 1;
}

.weather-brief-hint {
  cursor: pointer;
}

.weather-brief:hover {
  background: var(--hover-bg);
}

.weather-brief-icon {
  font-size: 1rem;
  line-height: 1;
  align-self: center;
  flex-shrink: 0;
}

.weather-brief-temp {
  font-weight: 600;
  color: var(--text-color);
  flex-shrink: 0;
  white-space: nowrap;
}

.weather-brief-desc {
  color: var(--secondary-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 145px;
}

.weather-brief-city {
  color: var(--secondary-text);
  opacity: 0.7;
  font-size: 0.75rem;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 84px;
}

/* 天气 / 定位异常提示 */
.weather-brief-error {
  cursor: pointer;
  color: var(--error-color);
}

.weather-brief-error .weather-brief-desc,
.weather-brief-error .weather-brief-icon {
  color: var(--error-color);
}

.weather-brief-error .weather-brief-desc {
  max-width: 155px;
}

.weather-brief-retry {
  color: var(--error-color);
  text-decoration: underline;
  font-size: 0.75rem;
  opacity: 0.85;
  flex-shrink: 0;
  white-space: nowrap;
}

/* 悬停详情卡片 */
.weather-card {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  width: 300px;
  max-height: 480px;
  overflow-y: auto;
  background: var(--panel-bg);
  border: 1px solid var(--almanac-line);
  border-radius: 12px;
  padding: 14px 16px 16px;
  box-shadow: 0 8px 24px rgba(0,0,0,0.12);
  z-index: 500;
  white-space: normal;
  opacity: 0;
  animation: weatherCardIn 0.2s ease forwards;
}

@keyframes weatherCardIn {
  from { opacity: 0; transform: translateX(-50%) translateY(-4px); }
  to { opacity: 1; transform: translateX(-50%) translateY(0); }
}

.weather-card {
  scrollbar-gutter: stable;
}

.weather-card::-webkit-scrollbar {
  width: 4px;
}

.weather-card::-webkit-scrollbar-thumb {
  background: var(--scrollbar-thumb, rgba(0,0,0,0.1));
  border-radius: 2px;
}

/* 多城市切换 Tab */
.weather-city-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 7px 8px;
  margin: -14px -16px 10px -16px;
  overflow-x: auto;
  border-bottom: 1px solid var(--almanac-line);
  scrollbar-width: none;
}

.weather-city-tabs::-webkit-scrollbar {
  display: none;
}

.weather-city-tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  max-width: 84px;
  padding: 3px 9px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: var(--secondary-text);
  font-size: 0.7rem;
  line-height: 1.5;
  cursor: pointer;
  transition: background 0.18s, color 0.18s;
}

.weather-city-tab:hover {
  background: var(--hover-bg);
  color: var(--text-color);
}

.weather-city-tab.active {
  background: var(--primary-color);
  color: var(--on-primary, #ffffff);
  font-weight: 600;
}

.weather-city-tab-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 切换中：当前 tab 末尾的小圆点，避免用户误以为没响应 */
.weather-city-tab-dot {
  flex-shrink: 0;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: currentColor;
  animation: weatherDotPulse 0.9s ease-in-out infinite;
}

@keyframes weatherDotPulse {
  0%, 100% { opacity: 0.2; }
  50% { opacity: 0.9; }
}

/* 卡片内容：切换城市时轻微淡入，不使用 out-in，避免卡片瞬间塌陷 */
.weather-card-body {
  animation: weatherBodyIn 0.2s ease;
}

@keyframes weatherBodyIn {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
}

.weather-card-placeholder {
  padding: 20px 0;
  text-align: center;
}

.weather-card-error {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(231, 76, 60, 0.08);
  color: #e74c3c;
  font-size: 0.7rem;
}

.weather-card-retry {
  margin-left: auto;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* 已添加城市列表 */
.weather-city-list {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.weather-city-item {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border-radius: 8px;
  background: var(--hover-bg);
  border: 1px solid transparent;
  cursor: pointer;
  transition: background 0.18s, border-color 0.18s, opacity 0.18s;
}

.weather-city-item:hover {
  background: var(--border-color);
}

.weather-city-item.active {
  border-color: var(--primary-color);
}

/* 拖动排序 */
.city-item-grip {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: 3px;
  background: transparent;
  color: var(--secondary-text);
  opacity: 0.4;
  cursor: grab;
  touch-action: none;
  transition: opacity 0.15s, background 0.15s;
}

.city-item-grip:hover,
.city-item-grip:focus-visible {
  opacity: 0.9;
  background: var(--border-color);
}

.city-item-grip:active {
  cursor: grabbing;
}

.city-item-grip:disabled {
  opacity: 0.2;
  cursor: default;
  background: transparent;
}

.weather-city-item.dragging {
  position: relative;
  z-index: 2;
  border-color: var(--primary-color);
  border-style: dashed;
  background: var(--panel-bg);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.12);
}

/* 排序中：被拖的行跟手（无过渡），其余行平滑让位 */
.weather-city-list.is-sorting {
  cursor: grabbing;
}

.weather-city-list.is-sorting .weather-city-item {
  cursor: grabbing;
  transition: transform 0.18s cubic-bezier(0.2, 0.8, 0.3, 1);
  will-change: transform;
}

.weather-city-list.is-sorting .weather-city-item.dragging {
  transition: none;
}

/* 排序时不让 hover 背景跳来跳去，减少视觉抖动 */
.weather-city-list.is-sorting .weather-city-item:hover {
  background: var(--hover-bg);
}

.city-item-name {
  flex: 1;
  min-width: 0;
  font-size: 0.72rem;
  color: var(--text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.city-item-temp {
  flex-shrink: 0;
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
  color: var(--secondary-text);
}

.weather-city-item.active .city-item-temp {
  color: var(--primary-color);
}

.city-item-temp.error {
  color: #e74c3c;
}

.city-item-del {
  flex-shrink: 0;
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
  opacity: 0;
  cursor: pointer;
  transition: opacity 0.15s, color 0.15s, background 0.15s;
}

.weather-city-item:hover .city-item-del,
.weather-city-item.active .city-item-del,
.city-item-del:focus-visible {
  opacity: 0.65;
}

.city-item-del:hover {
  opacity: 1;
  color: #e74c3c;
  background: rgba(231, 76, 60, 0.1);
}

.city-list-hint {
  margin: 0;
  font-size: 0.65rem;
  color: var(--secondary-text);
  opacity: 0.75;
  text-align: center;
  padding: 2px 0;
}

/* 定位失败提示（设置面板内就地展示） */
.location-error {
  margin: 6px 0 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.68rem;
  color: var(--error-color);
  line-height: 1.4;
}

.location-error-text {
  flex: 1;
}

.location-error-retry {
  flex-shrink: 0;
  border: 1px solid var(--error-color);
  background: none;
  color: var(--error-color);
  border-radius: 4px;
  font-size: 0.65rem;
  padding: 1px 6px;
  cursor: pointer;
}

.location-error-retry:hover {
  background: var(--hover-bg);
}

.weather-card-current {
  padding-bottom: 12px;
  border-bottom: 1px solid var(--almanac-line);
}

.weather-card-main {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.weather-card-icon {
  font-size: 2.2rem;
  line-height: 1;
}

.weather-card-temp-wrap {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.weather-card-temp {
  font-size: 2rem;
  font-weight: 700;
  line-height: 1;
  color: var(--text-color);
}

.weather-card-desc {
  font-size: 0.85rem;
  color: var(--secondary-text);
}

.weather-card-detail {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px 6px;
  margin-bottom: 8px;
}

.weather-card-detail.is-four-col {
  grid-template-columns: repeat(4, 1fr);
}

.weather-card-sun {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
  margin-bottom: 8px;
}

.detail-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  align-items: center;
  text-align: center;
}

.detail-label {
  font-size: 0.7rem;
  color: var(--secondary-text);
  opacity: 0.8;
}

.detail-value {
  font-size: 0.8rem;
  font-weight: 500;
  color: var(--text-color);
}

.weather-card-location {
  font-size: 0.7rem;
  color: var(--secondary-text);
  opacity: 0.7;
}

.weather-card-forecast {
  padding-top: 10px;
}

.weather-card-forecast-item {
  display: grid;
  grid-template-columns: 54px 28px 1fr 60px;
  align-items: center;
  gap: 6px;
  padding: 5px 0;
  font-size: 0.8rem;
}

.forecast-date {
  color: var(--text-color);
  font-weight: 500;
}

.forecast-icon {
  font-size: 1rem;
  text-align: center;
}

.forecast-desc {
  color: var(--secondary-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.forecast-temp {
  text-align: right;
  font-weight: 500;
  color: var(--text-color);
  white-space: nowrap;
}

.forecast-temp-divider {
  color: var(--secondary-text);
  opacity: 0.5;
  margin: 0 1px;
}

.weather-hourly {
  padding: 12px 0;
  border-bottom: 1px solid var(--almanac-line);
}

.weather-hourly-scroll {
  display: flex;
  overflow-x: auto;
  gap: 10px;
  padding: 4px 2px;
}

.weather-hourly-scroll::-webkit-scrollbar {
  height: 4px;
}

.weather-hourly-scroll::-webkit-scrollbar-thumb {
  background: var(--scrollbar-thumb, rgba(0,0,0,0.1));
  border-radius: 2px;
}

.weather-hourly-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  min-width: 38px;
  flex-shrink: 0;
}

.hourly-time {
  font-size: 0.65rem;
  color: var(--secondary-text);
  white-space: nowrap;
}

.hourly-icon {
  font-size: 1rem;
  line-height: 1.2;
}

.hourly-temp {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--text-color);
}

/* 黄历详情中的节日显示 */
.festival-section {
  padding: 12px 0;
  border-bottom: none;
}

.festival-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.festival-item {
  padding: 4px 12px;
  font-size: 0.85rem;
  border-radius: 14px;
  cursor: pointer;
  transition: all 0.2s;
  border: 1px solid var(--primary-color);
  background: var(--festival-item-bg);
  color: var(--accent-color);
}

.festival-item:hover {
  transform: scale(1.05);
  box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  background: var(--festival-item-hover-bg);
}

/* 节日类型标签 - 统一使用主题色（在 .festival-item 中定义） */

/* 节日倒数面板 */
.festival-list-wrapper {
  position: relative;
}

.festival-list-panel {
  position: absolute;
  top: calc(100% + 12px);
  right: 0;
  width: 268px;
  max-height: 430px;
  background: var(--panel-bg);
  border-radius: var(--he-radius-md, 12px);
  z-index: 300;
  border: var(--he-border-width, 1px) solid var(--border-color);
  box-shadow: var(--he-surface-highlight, none), var(--he-shadow-lg, 0 8px 24px rgba(0,0,0,0.14));
  backdrop-filter: var(--he-backdrop, none);
  -webkit-backdrop-filter: var(--he-backdrop, none);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.festival-list-header {
  padding: 10px 12px 9px;
  border-bottom: 1px solid var(--border-color);
  background: var(--panel-bg);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.festival-list-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.festival-list-title {
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--text-color);
}

.festival-list-add-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: transparent;
  color: var(--he-ink, var(--primary-color));
  cursor: pointer;
  transition: background-color 0.15s, border-color 0.15s;
}

.festival-list-add-btn:hover {
  background: var(--hover-bg);
  border-color: var(--primary-color);
}

.festival-filter-tabs {
  display: flex;
  gap: 4px;
  padding: 2px;
  border-radius: 8px;
  background: var(--hover-bg);
}

.festival-filter-tab {
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 4px 6px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--secondary-text);
  font-size: 0.72rem;
  cursor: pointer;
  transition: background-color 0.15s, color 0.15s;
  font-family: inherit;
}

.festival-filter-tab:hover {
  color: var(--text-color);
}

.festival-filter-tab.active {
  background: var(--primary-color);
  color: var(--on-primary, #ffffff);
  font-weight: 500;
}

.festival-filter-count {
  font-size: 0.64rem;
  opacity: 0.85;
}

.festival-search-box {
  position: relative;
  display: flex;
  align-items: center;
  height: 25px;
  border-radius: 6px;
  background: var(--almanac-board-bg, var(--hover-bg));
  border: 1px solid var(--almanac-soft-line, transparent);
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.festival-search-box:focus-within {
  border-color: var(--primary-color);
  background: var(--bg-color);
}

.festival-search-icon {
  position: absolute;
  left: 7px;
  color: var(--secondary-text);
  opacity: 0.55;
  pointer-events: none;
  flex-shrink: 0;
}

.festival-search-input {
  width: 100%;
  height: 100%;
  border: none;
  background: transparent;
  padding: 0 22px 0 23px;
  font-size: 0.72rem;
  color: var(--text-color);
  outline: none;
  font-family: inherit;
}

.festival-search-input::placeholder {
  color: var(--secondary-text);
  opacity: 0.6;
}

.festival-search-clear {
  position: absolute;
  right: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 17px;
  height: 17px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--secondary-text);
  opacity: 0.7;
  cursor: pointer;
  transition: opacity 0.15s, background-color 0.15s;
}

.festival-search-clear:hover {
  opacity: 1;
  background: var(--hover-bg);
  color: var(--text-color);
}

.festival-search-empty {
  padding: 22px 12px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.festival-search-empty p {
  margin: 0;
  font-size: 0.76rem;
  color: var(--secondary-text);
}

.festival-search-reset {
  padding: 3px 10px;
  border: 1px solid var(--border-color);
  border-radius: 999px;
  background: transparent;
  color: var(--secondary-text);
  font-size: 0.7rem;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
  font-family: inherit;
}

.festival-search-reset:hover {
  border-color: var(--primary-color);
  color: var(--primary-color);
}

.festival-list-content {
  flex: 1;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.festival-month-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.festival-month-header {
  padding: 0 4px;
  font-size: 0.7rem;
  font-weight: 600;
  color: var(--secondary-text);
}

.festival-year-divider {
  padding: 8px 16px 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary, #999);
  text-align: center;
  letter-spacing: 2px;
  border-top: 1px solid var(--border-color, #eee);
  margin-top: 8px;
}

.festival-year-divider:first-child {
  border-top: none;
  margin-top: 0;
}

.festival-month-card {
  background: var(--cell-bg);
  border-radius: 8px;
  border: 1px solid var(--border-color);
  overflow: hidden;
}

.festival-list-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 10px;
  cursor: pointer;
  transition: background-color 0.2s;
  border-top: 1px solid var(--border-color);
}

.festival-list-item:first-child {
  border-top: none;
}

.festival-list-item:hover {
  background: var(--hover-bg);
}

.festival-list-item.is-custom-item {
  border-left: 2px solid var(--primary-color);
  padding-left: 8px;
  background: var(--event-card-bg, transparent);
}

.festival-list-item.is-custom-item:hover {
  background: var(--event-card-hover-bg, var(--hover-bg));
}

.festival-list-item.is-past-item {
  opacity: 0.72;
}

.festival-item-left {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}

.festival-item-row {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.festival-custom-icon {
  display: inline-flex;
  align-items: center;
  color: var(--primary-color);
  flex-shrink: 0;
}

.festival-item-name {
  font-size: 0.86rem;
  font-weight: 500;
  color: var(--text-color);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.festival-milestone-badge {
  flex-shrink: 0;
  font-size: 0.62rem;
  padding: 1px 5px;
  border-radius: 999px;
  background: var(--event-badge-bg, var(--hover-bg));
  color: var(--almanac-gold, var(--accent-color));
  white-space: nowrap;
}

.festival-item-date {
  font-size: 0.72rem;
  color: var(--secondary-text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.festival-item-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
  flex-shrink: 0;
  margin-left: 8px;
}

.festival-item-manage {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.festival-list-item.is-manageable:hover .festival-item-manage,
.festival-list-item.is-manageable:focus-within .festival-item-manage,
.festival-item-manage.is-confirming {
  opacity: 1;
}

@media (hover: none) {
  .custom-event-actions,
  .festival-item-manage {
    opacity: 1;
  }
}

.festival-item-countdown.is-past {
  color: var(--secondary-text);
}

.custom-list-empty {
  padding: 26px 14px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.custom-list-empty-title {
  margin: 0;
  font-size: 0.86rem;
  font-weight: 600;
  color: var(--text-color);
}

.custom-list-empty-desc {
  margin: 0 0 6px;
  font-size: 0.74rem;
  color: var(--secondary-text);
  line-height: 1.45;
}

.custom-list-empty-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border: 1px solid var(--he-primary-border, var(--primary-color));
  border-radius: var(--he-radius-sm, 7px);
  background: var(--primary-color);
  color: var(--on-primary, #ffffff);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.15s;
  font-family: inherit;
}

.custom-list-empty-btn:hover {
  opacity: 0.9;
}

.festival-rest-badge {
  font-size: 0.6rem;
  padding: 1px 5px;
  border-radius: 3px;
  background: #3b82f6;
  color: white;
}

.festival-item-countdown {
  font-size: 1rem;
  font-weight: 600;
  color: var(--accent-color);
  min-width: 45px;
  text-align: right;
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
}

.countdown-num {
  font-size: 1rem;
  font-weight: 600;
}

.countdown-unit {
  font-size: 0.7rem;
  font-weight: 400;
  margin-left: 1px;
  opacity: 0.8;
}

.festival-item-type {
  font-size: 0.65rem;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--festival-item-type-bg);
  color: var(--accent-color);
}

/* 节日类型标签样式 - 统一使用主题色（在 .festival-item-type 中定义） */

/* 尊重系统「减少动效」设置 */
@media (prefers-reduced-motion: reduce) {
  .weather-card-body,
  .weather-city-tab-dot {
    animation: none;
  }
}

/* 天气卡片：数据来源与更新时间 */
.weather-card-source {
  margin-top: 8px;
  padding: 8px 0 2px;
  border-top: 1px solid var(--almanac-soft-line, var(--border-color));
  font-size: 0.65rem;
  line-height: 1.4;
  color: var(--secondary-text);
  text-align: right;
}

/* 接口设置（默认收起的可折叠行） */
.weather-api-settings {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed var(--border-color);
}

.api-settings-toggle {
  display: flex;
  align-items: center;
  font-size: 0.72rem;
  color: var(--secondary-text);
  cursor: pointer;
  user-select: none;
  padding: 2px 0;
  transition: color 0.15s;
}

.api-settings-toggle:hover {
  color: var(--text-color);
}

.api-custom-badge {
  margin-left: auto;
  font-size: 0.62rem;
  padding: 1px 6px;
  border-radius: 10px;
  background: var(--hover-bg);
  color: var(--almanac-gold);
}

.api-settings-toggle .expand-icon {
  margin-left: auto;
}

.api-custom-badge + .expand-icon {
  margin-left: 6px;
}

.api-settings-body {
  margin-top: 8px;
}

.api-key-input {
  width: 100%;
  box-sizing: border-box;
  margin-bottom: 6px;
  padding: 5px 8px;
  font-size: 0.72rem;
  border: 1px solid var(--border-color);
  border-radius: 6px;
  background: var(--bg-color);
  color: var(--text-color);
}

.api-key-input::placeholder {
  color: var(--secondary-text);
  opacity: 0.75;
}

.api-key-input:focus {
  outline: none;
  border-color: var(--primary-color);
}

.api-settings-actions {
  display: flex;
  gap: 6px;
}

.api-save-btn {
  flex: 1;
  padding: 5px 0;
  font-size: 0.72rem;
  font-weight: 500;
  border-radius: 6px;
  border: 1px solid var(--primary-color);
  background: var(--primary-color);
  color: var(--on-primary, #ffffff);
  cursor: pointer;
  transition: opacity 0.15s;
}

.api-save-btn:hover {
  opacity: 0.88;
}

.api-clear-btn {
  flex: 1;
  padding: 5px 0;
  font-size: 0.72rem;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: var(--hover-bg);
  color: var(--text-color);
  cursor: pointer;
  transition: border-color 0.15s;
}

.api-clear-btn:hover {
  border-color: var(--secondary-text);
}

.api-settings-hint {
  margin: 6px 0 0;
  font-size: 0.64rem;
  line-height: 1.4;
  color: var(--secondary-text);
}

.api-settings-hint.saved {
  color: var(--almanac-gold);
}

/* 关于区：弱化可折叠的数据来源说明 */
.about-source-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 0.68rem;
  color: var(--secondary-text);
  opacity: 0.85;
  cursor: pointer;
  user-select: none;
  padding-top: 2px;
  transition: opacity 0.15s;
}

.about-source-row:hover {
  opacity: 1;
}

.about-source-detail {
  font-size: 0.64rem;
  line-height: 1.45;
  color: var(--secondary-text);
  opacity: 0.8;
  padding: 4px 6px;
  border-radius: 6px;
  background: var(--hover-bg);
}

/* 首次开启天气时的非阻塞轻提示（右下角悬浮卡片） */
.weather-notice-toast {
  position: fixed;
  right: 16px;
  bottom: 16px;
  width: 288px;
  max-width: calc(100vw - 32px);
  background: var(--panel-bg);
  color: var(--text-color);
  border: 1px solid var(--border-color);
  border-radius: 10px;
  padding: 10px 12px;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.18);
  z-index: 600;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.weather-notice-text {
  margin: 0;
  font-size: 0.72rem;
  line-height: 1.5;
  color: var(--secondary-text);
}

.weather-notice-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.weather-notice-close {
  padding: 4px 8px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--secondary-text);
  font-size: 0.72rem;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.weather-notice-close:hover {
  background: var(--hover-bg);
  color: var(--text-color);
}

.weather-notice-btn {
  padding: 4px 12px;
  border-radius: 6px;
  border: none;
  background: var(--primary-color);
  color: var(--on-primary, #ffffff);
  font-size: 0.72rem;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 0.15s;
}

.weather-notice-btn:hover {
  opacity: 0.88;
}

/* 移动端与窄屏网页自适应（不影响桌面端与 uTools 窗口） */
@media (max-width: 760px) {
  .calendar-container {
    overflow-y: auto;
  }

  .calendar-header {
    flex-wrap: wrap;
    padding: 10px 12px;
    gap: 8px;
  }

  .current-info {
    flex: 1 1 auto;
    min-width: 0;
  }

  .year-month {
    font-size: 1.05rem;
    padding: 3px 6px;
  }

  .actions {
    gap: 6px;
    margin-left: auto;
  }

  .icon-btn,
  .text-btn {
    padding: 4px 7px;
    font-size: 0.82rem;
  }

  .main-content {
    flex-direction: column;
    overflow: visible;
    flex: 1 0 auto;
  }

  .calendar-grid-wrapper {
    padding: 10px 10px 12px;
    flex: 0 0 auto;
  }

  .grid-stage {
    min-height: 330px;
    height: 360px;
    flex: none;
  }

  .day-cell {
    padding: 4px 2px;
  }

  .solar-day {
    font-size: 0.96rem;
  }

  .lunar-day,
  .lunar-day-slot {
    font-size: 0.66rem;
  }

  .almanac-panel {
    width: auto;
    border-left: none;
    border-top: var(--he-border-width, 1px) solid var(--almanac-soft-line);
    overflow: visible;
    padding: 14px 12px 24px;
  }

  .theme-options {
    right: -36px;
    width: min(276px, calc(100vw - 24px));
    max-height: min(72vh, 500px);
  }

  .festival-list-panel {
    right: -68px;
    width: min(276px, calc(100vw - 24px));
  }

  .custom-event-actions,
  .festival-item-manage {
    opacity: 1;
  }

  .settings-panel {
    right: 0;
    width: min(244px, calc(100vw - 24px));
  }
}
</style>

<style>
/* 节日弹出卡片样式（非scoped，因为使用了Teleport） */
.festival-card {
  position: fixed;
  transform: translateX(-50%);
  background: var(--panel-bg, #ffffff);
  border-radius: var(--he-radius-md, 12px);
  padding: 16px;
  box-shadow: var(--he-surface-highlight, none), var(--he-shadow-lg, 0 8px 24px rgba(0,0,0,0.15));
  backdrop-filter: var(--he-backdrop, none);
  -webkit-backdrop-filter: var(--he-backdrop, none);
  z-index: 1000;
  min-width: 180px;
  max-width: 240px;
  border: var(--he-border-width, 1px) solid var(--border-color, rgba(0,0,0,0.06));
  animation: festivalCardIn 0.2s ease-out;
  font-family: var(--he-font-body, "PingFang SC", "Microsoft YaHei", sans-serif);
}

@keyframes festivalCardIn {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(-8px);
  }
  to {
    opacity: 1;
    transform: translateX(-50%) translateY(0);
  }
}

.festival-card::before {
  content: '';
  position: absolute;
  top: -6px;
  left: 50%;
  transform: translateX(-50%);
  border-left: 6px solid transparent;
  border-right: 6px solid transparent;
  border-bottom: 6px solid var(--panel-bg, #ffffff);
}

/* 向上弹出时的样式 */
.festival-card.show-above {
  transform: translateX(-50%) translateY(-100%);
}

.festival-card.show-above::before {
  top: auto;
  bottom: -6px;
  border-bottom: none;
  border-top: 6px solid var(--panel-bg, #ffffff);
}

.festival-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.festival-card-name {
  font-size: 1.1rem;
  font-weight: 600;
  color: var(--text-color, #1f2937);
}

.festival-card-type {
  font-size: 0.65rem;
  padding: 2px 6px;
  border-radius: 8px;
  white-space: nowrap;
  background: var(--festival-card-type-bg);
  color: var(--accent-color);
}

.festival-card-date {
  font-size: 0.85rem;
  color: var(--secondary-text, #6b7280);
  margin-bottom: 4px;
}

.festival-card-desc {
  font-size: 0.8rem;
  color: var(--secondary-text, #6b7280);
  line-height: 1.5;
  margin: 8px 0;
  padding: 8px;
  background: var(--hover-bg, rgba(0,0,0,0.03));
  border-radius: 6px;
}

.festival-card-countdown {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--accent-color, #b45309);
  margin-bottom: 12px;
  display: flex;
  align-items: baseline;
}

.festival-card-countdown .countdown-num {
  font-size: 1.1rem;
  font-weight: 600;
}

.festival-card-countdown .countdown-unit {
  font-size: 0.75rem;
  font-weight: 400;
  margin-left: 2px;
  opacity: 0.8;
}

.festival-card-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
  padding: 8px 12px;
  background: var(--primary-color, #2E6F7D);
  color: var(--on-primary, #ffffff);
  border: 1px solid var(--he-primary-border, transparent);
  border-radius: var(--he-radius-sm, 8px);
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s;
}

.festival-card-btn:hover {
  opacity: 0.9;
  transform: scale(1.02);
}
</style>
