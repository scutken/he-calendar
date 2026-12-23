import { SolarDay, LunarDay, LunarMonth, LunarYear } from 'tyme4ts';

export const CUSTOM_EVENTS_STORAGE_KEY = 'calendar-custom-events';
export const CUSTOM_EVENTS_SCHEMA_VERSION = 1;
export const MIN_EVENT_YEAR = 1900;
export const MAX_EVENT_YEAR = 2100;
export const MAX_EVENT_TITLE_LEN = 20;
export const MAX_EVENT_NOTE_LEN = 60;

export const EVENT_TYPES = [
  { id: 'anniversary', label: '纪念日', defaultRepeat: 'yearly' },
  { id: 'birthday', label: '生日', defaultRepeat: 'yearly' },
  { id: 'countdown', label: '倒数', defaultRepeat: 'once' },
];

const EVENT_TYPE_SET = new Set(EVENT_TYPES.map((t) => t.id));
const WEEK_DAY_SHORT = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

const LUNAR_MONTH_NAMES = [
  '', '正月', '二月', '三月', '四月', '五月', '六月',
  '七月', '八月', '九月', '十月', '冬月', '腊月',
];

const LUNAR_DAY_NAMES = [
  '',
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
];

export function formatLunarMonthLabel(month, isLeap = false) {
  const base = LUNAR_MONTH_NAMES[month] || `${month}月`;
  return isLeap ? `闰${base}` : base;
}

export function formatLunarDayLabel(day) {
  return LUNAR_DAY_NAMES[day] || `${day}日`;
}

export function daysInSolarMonth(year, month) {
  return new Date(year, month, 0).getDate();
}

export function clampYear(year) {
  const n = Number.parseInt(year, 10);
  if (!Number.isFinite(n)) return new Date().getFullYear();
  return Math.max(MIN_EVENT_YEAR, Math.min(MAX_EVENT_YEAR, n));
}

export function formatYmd(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseYmd(dateStr) {
  if (typeof dateStr !== 'string') return null;
  const m = dateStr.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < MIN_EVENT_YEAR || year > MAX_EVENT_YEAR) return null;
  if (month < 1 || month > 12) return null;
  const maxDay = daysInSolarMonth(year, month);
  if (day < 1 || day > maxDay) return null;
  return { year, month, day };
}

function utcDayTs(year, month, day) {
  return Date.UTC(year, month - 1, day);
}

export function formatShortTitle(title, maxLen = 4) {
  const chars = Array.from(String(title || '').trim());
  if (chars.length <= maxLen) return chars.join('');
  return chars.slice(0, maxLen).join('');
}

export function getEventTypeLabel(type) {
  return EVENT_TYPES.find((t) => t.id === type)?.label || '纪念日';
}

export function solarToLunarParts(year, month, day) {
  const y = clampYear(year);
  const m = Math.max(1, Math.min(12, Number(month) || 1));
  const d = Math.max(1, Math.min(daysInSolarMonth(y, m), Number(day) || 1));
  const solarDay = SolarDay.fromYmd(y, m, d);
  const lunarDay = solarDay.getLunarDay();
  const lunarMonth = lunarDay.getLunarMonth();
  const lunarYear = lunarMonth.getLunarYear().getYear();
  const monthNum = lunarMonth.getMonth();
  const isLeapMonth = lunarMonth.isLeap();
  const dayNum = lunarDay.getDay();

  return {
    lunarYear,
    lunarMonth: monthNum,
    lunarDay: dayNum,
    isLeapMonth,
    monthName: formatLunarMonthLabel(monthNum, isLeapMonth),
    dayName: formatLunarDayLabel(dayNum),
    yearGanZhi: lunarDay.getYearSixtyCycle().getName(),
  };
}

export function getLunarMonthOptions(lunarYear) {
  const y = clampYear(lunarYear);
  const leapMonth = LunarYear.fromYear(y).getLeapMonth();
  const options = [];
  for (let m = 1; m <= 12; m++) {
    const normalMonth = LunarMonth.fromYm(y, m);
    options.push({
      key: `${m}:0`,
      month: m,
      isLeap: false,
      label: formatLunarMonthLabel(m, false),
      dayCount: normalMonth.getDayCount(),
    });
    if (leapMonth === m) {
      const leapObj = LunarMonth.fromYm(y, -m);
      options.push({
        key: `${m}:1`,
        month: m,
        isLeap: true,
        label: formatLunarMonthLabel(m, true),
        dayCount: leapObj.getDayCount(),
      });
    }
  }
  return options;
}

export function getLunarDayCount(lunarYear, lunarMonth, isLeapMonth = false) {
  const y = clampYear(lunarYear);
  const m = Math.max(1, Math.min(12, Number(lunarMonth) || 1));
  const leapMonth = LunarYear.fromYear(y).getLeapMonth();
  const monthWithLeap = isLeapMonth && leapMonth === m ? -m : m;
  return LunarMonth.fromYm(y, monthWithLeap).getDayCount();
}

export function lunarToSolarParts(lunarYear, lunarMonth, lunarDay, isLeapMonth = false) {
  const y = clampYear(lunarYear);
  const m = Math.max(1, Math.min(12, Number(lunarMonth) || 1));
  const leapMonth = LunarYear.fromYear(y).getLeapMonth();
  const useLeap = Boolean(isLeapMonth) && leapMonth === m;
  const adjustedLeap = Boolean(isLeapMonth) && !useLeap;
  const monthWithLeap = useLeap ? -m : m;
  const maxDay = LunarMonth.fromYm(y, monthWithLeap).getDayCount();
  const rawDay = Math.max(1, Math.min(30, Number(lunarDay) || 1));
  const clampedDay = Math.min(rawDay, maxDay);
  const adjustedDay = clampedDay !== rawDay;

  const solarDay = LunarDay.fromYmd(y, monthWithLeap, clampedDay).getSolarDay();
  return {
    year: solarDay.getYear(),
    month: solarDay.getMonth(),
    day: solarDay.getDay(),
    lunarYear: y,
    lunarMonth: m,
    lunarDay: clampedDay,
    isLeapMonth: useLeap,
    adjustedLeap,
    adjustedDay,
    lunarMonthName: formatLunarMonthLabel(m, useLeap),
    lunarDayName: formatLunarDayLabel(clampedDay),
  };
}

export function createEventId() {
  return `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeCustomEvent(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const title = Array.from(String(raw.title || '').trim()).slice(0, MAX_EVENT_TITLE_LEN).join('');
  if (!title) return null;

  const type = EVENT_TYPE_SET.has(raw.type) ? raw.type : 'anniversary';
  const calendar = raw.calendar === 'lunar' ? 'lunar' : 'solar';
  const repeat = raw.repeat === 'once' ? 'once' : 'yearly';
  const note = Array.from(String(raw.note || '').trim()).slice(0, MAX_EVENT_NOTE_LEN).join('');
  const now = Date.now();
  const createdAt = Number.isFinite(raw.createdAt) ? raw.createdAt : now;
  const updatedAt = Number.isFinite(raw.updatedAt) ? raw.updatedAt : createdAt;
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : createEventId();

  if (calendar === 'solar') {
    const hasYearInput = raw.solarYear !== undefined || (typeof raw.solarDate === 'string' && raw.solarDate.trim() !== '');
    const parsedFromStr = parseYmd(raw.solarDate);
    let solarYear = null;
    let solarMonth = null;
    let solarDay = null;

    if (parsedFromStr) {
      solarYear = parsedFromStr.year;
      solarMonth = parsedFromStr.month;
      solarDay = parsedFromStr.day;
    } else if (hasYearInput) {
      const m = Number.parseInt(raw.solarMonth, 10);
      const d = Number.parseInt(raw.solarDay, 10);
      if (!Number.isFinite(m) || m < 1 || m > 12) return null;
      if (!Number.isFinite(d) || d < 1 || d > 31) return null;
      const rawYear = raw.solarYear === null || raw.solarYear === '' || raw.solarYear === undefined
        ? null
        : clampYear(raw.solarYear);
      if (repeat === 'once' && rawYear === null) return null;
      const refYear = rawYear ?? 2024; // 2024 为闰年，允许无年份时保留 2 月 29 日
      solarYear = rawYear;
      solarMonth = m;
      solarDay = Math.min(d, daysInSolarMonth(refYear, m));
    } else {
      return null;
    }

    if (repeat === 'once' && solarYear === null) return null;

    return {
      id,
      title,
      type,
      calendar: 'solar',
      repeat,
      solarYear,
      solarMonth,
      solarDay,
      solarDate: solarYear !== null ? formatYmd(solarYear, solarMonth, solarDay) : '',
      note,
      createdAt,
      updatedAt,
    };
  }

  const rawLunarYear = raw.lunarYear === null || raw.lunarYear === '' || raw.lunarYear === undefined
    ? null
    : clampYear(raw.lunarYear);
  if (repeat === 'once' && rawLunarYear === null) return null;

  const lunarMonth = Number.parseInt(raw.lunarMonth, 10);
  const lunarDay = Number.parseInt(raw.lunarDay, 10);
  if (!Number.isFinite(lunarMonth) || lunarMonth < 1 || lunarMonth > 12) return null;
  if (!Number.isFinite(lunarDay) || lunarDay < 1 || lunarDay > 30) return null;

  let isLeapMonth = Boolean(raw.isLeapMonth);
  let clampedLunarDay = lunarDay;
  if (rawLunarYear !== null) {
    const leapInOriginYear = LunarYear.fromYear(rawLunarYear).getLeapMonth();
    isLeapMonth = isLeapMonth && leapInOriginYear === lunarMonth;
    const maxOriginDay = getLunarDayCount(rawLunarYear, lunarMonth, isLeapMonth);
    clampedLunarDay = Math.min(lunarDay, maxOriginDay);
  }

  return {
    id,
    title,
    type,
    calendar: 'lunar',
    repeat,
    lunarYear: rawLunarYear,
    lunarMonth,
    lunarDay: clampedLunarDay,
    isLeapMonth,
    note,
    createdAt,
    updatedAt,
  };
}

export function parseCustomEventsStorage(raw) {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.items) ? parsed.items : []);
    const seen = new Set();
    const result = [];
    for (const item of list) {
      const normalized = normalizeCustomEvent(item);
      if (normalized && !seen.has(normalized.id)) {
        seen.add(normalized.id);
        result.push(normalized);
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function serializeCustomEventsStorage(events) {
  const items = Array.isArray(events)
    ? events.map(normalizeCustomEvent).filter(Boolean)
    : [];
  return JSON.stringify({
    version: CUSTOM_EVENTS_SCHEMA_VERSION,
    items,
  });
}

export function resolveSolarOccurrence(event, targetYear) {
  const parsed = event.solarDate ? parseYmd(event.solarDate) : null;
  const originYear = Number.isFinite(event.solarYear) ? event.solarYear : (parsed?.year ?? null);
  const month = Number.isFinite(event.solarMonth) ? event.solarMonth : parsed?.month;
  const rawDay = Number.isFinite(event.solarDay) ? event.solarDay : parsed?.day;
  if (!Number.isFinite(month) || !Number.isFinite(rawDay)) return null;

  if (event.repeat === 'once') {
    if (originYear === null || targetYear !== originYear) return null;
  } else if (originYear !== null && targetYear < originYear) {
    return null;
  }
  if (targetYear < MIN_EVENT_YEAR || targetYear > MAX_EVENT_YEAR) return null;

  const maxDay = daysInSolarMonth(targetYear, month);
  const day = Math.min(rawDay, maxDay);
  return {
    year: targetYear,
    month,
    day,
    occurrenceYear: targetYear,
    originYear,
    adjustedDay: day !== rawDay,
    adjustedLeap: false,
  };
}

export function resolveLunarOccurrence(event, targetLunarYear) {
  const originYear = Number.isFinite(event.lunarYear) ? event.lunarYear : null;
  if (event.repeat === 'once') {
    if (originYear === null || targetLunarYear !== originYear) return null;
  } else if (originYear !== null && targetLunarYear < originYear) {
    return null;
  }
  if (targetLunarYear < MIN_EVENT_YEAR || targetLunarYear > MAX_EVENT_YEAR) return null;

  const resolved = lunarToSolarParts(
    targetLunarYear,
    event.lunarMonth,
    event.lunarDay,
    event.isLeapMonth,
  );
  return {
    year: resolved.year,
    month: resolved.month,
    day: resolved.day,
    occurrenceYear: targetLunarYear,
    originYear,
    lunarMonthName: resolved.lunarMonthName,
    lunarDayName: resolved.lunarDayName,
    adjustedDay: resolved.adjustedDay,
    adjustedLeap: resolved.adjustedLeap,
  };
}

export function formatMilestoneLabel(event, occurrenceYear) {
  if (event.repeat !== 'yearly') return '';
  const originYear = event.calendar === 'lunar'
    ? (Number.isFinite(event.lunarYear) ? event.lunarYear : null)
    : (Number.isFinite(event.solarYear) ? event.solarYear : (parseYmd(event.solarDate)?.year ?? null));
  if (originYear === null) return '';
  const diff = occurrenceYear - originYear;
  if (diff <= 0) return '';
  if (event.type === 'birthday') return `满${diff}岁`;
  if (event.type === 'anniversary') return `第${diff}周年`;
  return `第${diff}年`;
}

export function formatEventRuleSummary(event) {
  const repeatText = event.repeat === 'yearly' ? '每年' : '仅一次';
  if (event.calendar === 'lunar') {
    const lunarLabel = `${formatLunarMonthLabel(event.lunarMonth, event.isLeapMonth)}${formatLunarDayLabel(event.lunarDay)}`;
    return event.repeat === 'once' && Number.isFinite(event.lunarYear)
      ? `农历${event.lunarYear}年${lunarLabel} · ${repeatText}`
      : `农历${lunarLabel} · ${repeatText}`;
  }
  const parsed = event.solarDate ? parseYmd(event.solarDate) : null;
  const year = Number.isFinite(event.solarYear) ? event.solarYear : parsed?.year;
  const month = Number.isFinite(event.solarMonth) ? event.solarMonth : parsed?.month;
  const day = Number.isFinite(event.solarDay) ? event.solarDay : parsed?.day;
  if (!Number.isFinite(month) || !Number.isFinite(day)) return repeatText;
  return event.repeat === 'once' && Number.isFinite(year)
    ? `公历${year}年${month}月${day}日 · ${repeatText}`
    : `公历${month}月${day}日 · ${repeatText}`;
}

export function getEventsForSolarDay(events, year, month, day, precomputedLunarDay = null) {
  if (!Array.isArray(events) || events.length === 0) return [];

  let lunarDayObj = precomputedLunarDay;
  let targetLunarYear = null;

  const matches = [];
  for (const event of events) {
    if (event.calendar === 'solar') {
      const occ = resolveSolarOccurrence(event, year);
      if (occ && occ.month === month && occ.day === day) {
        matches.push({
          event,
          occurrenceYear: occ.occurrenceYear,
          milestoneLabel: formatMilestoneLabel(event, occ.occurrenceYear),
          ruleSummary: formatEventRuleSummary(event),
          adjustedDay: occ.adjustedDay,
          adjustedLeap: false,
        });
      }
      continue;
    }

    if (!lunarDayObj) {
      lunarDayObj = SolarDay.fromYmd(year, month, day).getLunarDay();
    }
    if (targetLunarYear === null) {
      targetLunarYear = lunarDayObj.getLunarMonth().getLunarYear().getYear();
    }

    const occ = resolveLunarOccurrence(event, targetLunarYear);
    if (occ && occ.year === year && occ.month === month && occ.day === day) {
      matches.push({
        event,
        occurrenceYear: occ.occurrenceYear,
        milestoneLabel: formatMilestoneLabel(event, occ.occurrenceYear),
        ruleSummary: formatEventRuleSummary(event),
        adjustedDay: occ.adjustedDay,
        adjustedLeap: occ.adjustedLeap,
      });
    }
  }

  return matches;
}

export function formatCountdownParts(diffDays) {
  if (diffDays === 0) return { text: '今天', num: '', unit: '' };
  if (diffDays === 1) return { text: '明天', num: '', unit: '' };
  if (diffDays > 0) return { text: '', num: diffDays, unit: '天后' };
  return { text: '', num: Math.abs(diffDays), unit: '天前' };
}

function getTodayParts(todayParts) {
  if (todayParts && Number.isFinite(todayParts.year)) return todayParts;
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate(),
  };
}

export function resolveEventCountdown(event, todayInput = null) {
  const today = getTodayParts(todayInput);
  const todayTs = utcDayTs(today.year, today.month, today.day);
  let occ = null;

  if (event.calendar === 'solar') {
    const parsed = event.solarDate ? parseYmd(event.solarDate) : null;
    const originYear = Number.isFinite(event.solarYear) ? event.solarYear : (parsed?.year ?? null);
    if (event.repeat === 'once') {
      if (originYear === null) return null;
      occ = resolveSolarOccurrence(event, originYear);
    } else {
      const startYear = originYear !== null ? Math.max(today.year, originYear) : today.year;
      for (let y = startYear; y <= Math.min(startYear + 2, MAX_EVENT_YEAR); y++) {
        const candidate = resolveSolarOccurrence(event, y);
        if (candidate && utcDayTs(candidate.year, candidate.month, candidate.day) >= todayTs) {
          occ = candidate;
          break;
        }
      }
      if (!occ) occ = resolveSolarOccurrence(event, Math.min(startYear, MAX_EVENT_YEAR));
    }
  } else {
    const originLunarYear = Number.isFinite(event.lunarYear) ? event.lunarYear : null;
    if (event.repeat === 'once') {
      if (originLunarYear === null) return null;
      occ = resolveLunarOccurrence(event, originLunarYear);
    } else {
      const todayLunarYear = SolarDay.fromYmd(today.year, today.month, today.day)
        .getLunarDay()
        .getLunarMonth()
        .getLunarYear()
        .getYear();
      const startLunarYear = originLunarYear !== null
        ? Math.max(todayLunarYear, originLunarYear)
        : todayLunarYear;
      for (let ly = startLunarYear; ly <= Math.min(startLunarYear + 2, MAX_EVENT_YEAR); ly++) {
        const candidate = resolveLunarOccurrence(event, ly);
        if (candidate && utcDayTs(candidate.year, candidate.month, candidate.day) >= todayTs) {
          occ = candidate;
          break;
        }
      }
      if (!occ) occ = resolveLunarOccurrence(event, Math.min(startLunarYear, MAX_EVENT_YEAR));
    }
  }

  if (!occ) return null;

  const targetTs = utcDayTs(occ.year, occ.month, occ.day);
  const diffDays = Math.round((targetTs - todayTs) / 86400000);
  const weekDayIndex = new Date(occ.year, occ.month - 1, occ.day).getDay();
  const weekDayStr = WEEK_DAY_SHORT[weekDayIndex];
  const milestoneLabel = formatMilestoneLabel(event, occ.occurrenceYear);
  const solarLabel = `${occ.month}月${occ.day}日`;
  const lunarLabel = occ.lunarMonthName && occ.lunarDayName
    ? `${occ.lunarMonthName}${occ.lunarDayName}`
    : '';
  const datePrefix = event.calendar === 'lunar' ? `${lunarLabel}` : solarLabel;
  const yearPrefix = occ.year !== today.year && occ.year !== today.year + 1 ? `${occ.year}年` : '';
  const dateStr = event.calendar === 'lunar'
    ? `${yearPrefix}${solarLabel} · 农历${datePrefix} | ${weekDayStr}`
    : `${yearPrefix}${datePrefix} | ${weekDayStr}`;

  return {
    event,
    date: { year: occ.year, month: occ.month, day: occ.day },
    dateKey: formatYmd(occ.year, occ.month, occ.day),
    diffDays,
    isPast: diffDays < 0,
    occurrenceYear: occ.occurrenceYear,
    milestoneLabel,
    countdown: formatCountdownParts(diffDays),
    dateStr,
    ruleSummary: formatEventRuleSummary(event),
    weekDayStr,
    monthIndex: occ.month - 1,
    year: occ.year,
  };
}

export function buildCustomEventCountdowns(events, todayInput = null) {
  const today = getTodayParts(todayInput);
  const resolved = (Array.isArray(events) ? events : [])
    .map((event) => resolveEventCountdown(event, today))
    .filter(Boolean);

  const upcoming = resolved
    .filter((item) => !item.isPast)
    .sort((a, b) => (a.diffDays - b.diffDays) || (a.event.createdAt - b.event.createdAt));

  const past = resolved
    .filter((item) => item.isPast)
    .sort((a, b) => (b.diffDays - a.diffDays) || (b.event.createdAt - a.event.createdAt));

  return { upcoming, past };
}
