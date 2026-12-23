import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeCustomEvent,
  parseCustomEventsStorage,
  serializeCustomEventsStorage,
  formatShortTitle,
  getLunarMonthOptions,
  solarToLunarParts,
  lunarToSolarParts,
  resolveSolarOccurrence,
  resolveLunarOccurrence,
  getEventsForSolarDay,
  resolveEventCountdown,
  buildCustomEventCountdowns,
} from '../src/services/custom-events.js'

test('公历 2 月 29 日每年重复在平年自动回退到 2 月 28 日，闰年保持 2 月 29 日', () => {
  const evt = normalizeCustomEvent({
    id: 'leap-solar',
    title: '闰日纪念',
    type: 'anniversary',
    calendar: 'solar',
    repeat: 'yearly',
    solarDate: '2024-02-29',
  })

  const occ2025 = resolveSolarOccurrence(evt, 2025)
  assert.equal(occ2025.month, 2)
  assert.equal(occ2025.day, 28)
  assert.equal(occ2025.adjustedDay, true)

  const occ2028 = resolveSolarOccurrence(evt, 2028)
  assert.equal(occ2028.month, 2)
  assert.equal(occ2028.day, 29)
  assert.equal(occ2028.adjustedDay, false)

  // 起始年之前不触发
  assert.equal(resolveSolarOccurrence(evt, 2023), null)
})

test('农历腊月三十在小月年份自动落到腊月廿九，大月年份保持腊月三十', () => {
  // 2025 农历腊月只有 29 天（小月），2024 农历腊月也是 29 天，2023 农历腊月有 30 天（大月）
  const evt = normalizeCustomEvent({
    id: 'chuxi-birthday',
    title: '除夕生日',
    type: 'birthday',
    calendar: 'lunar',
    repeat: 'yearly',
    lunarYear: 2023,
    lunarMonth: 12,
    lunarDay: 30,
    isLeapMonth: false,
  })

  const occ2023 = resolveLunarOccurrence(evt, 2023)
  assert.equal(occ2023.lunarDayName, '三十')
  assert.equal(occ2023.adjustedDay, false)

  const occ2025 = resolveLunarOccurrence(evt, 2025)
  assert.equal(occ2025.lunarMonthName, '腊月')
  assert.equal(occ2025.lunarDayName, '廿九')
  assert.equal(occ2025.adjustedDay, true)
})

test('农历普通月在闰月年不重复触发；农历闰月事件在无闰月年份回退至普通月', () => {
  // 2025 年有闰六月
  const months2025 = getLunarMonthOptions(2025)
  assert.equal(months2025.some((m) => m.month === 6 && m.isLeap), true)
  assert.equal(months2025.length, 13)

  const normalJune = normalizeCustomEvent({
    id: 'mom-bday',
    title: '妈妈生日',
    type: 'birthday',
    calendar: 'lunar',
    repeat: 'yearly',
    lunarYear: 1968,
    lunarMonth: 6,
    lunarDay: 15,
    isLeapMonth: false,
  })

  // 2025 年农历六月十五 vs 闰六月十五
  const normalSolar = lunarToSolarParts(2025, 6, 15, false)
  const leapSolar = lunarToSolarParts(2025, 6, 15, true)

  const matchesOnNormal = getEventsForSolarDay([normalJune], normalSolar.year, normalSolar.month, normalSolar.day)
  assert.equal(matchesOnNormal.length, 1)
  assert.equal(matchesOnNormal[0].milestoneLabel, '满57岁')

  const matchesOnLeap = getEventsForSolarDay([normalJune], leapSolar.year, leapSolar.month, leapSolar.day)
  assert.equal(matchesOnLeap.length, 0)

  // 闰六月十五事件：2025 在闰六月触发，2026（无闰六月）回退到普通六月十五
  const leapJune = normalizeCustomEvent({
    id: 'leap-june',
    title: '闰六月纪念',
    type: 'anniversary',
    calendar: 'lunar',
    repeat: 'yearly',
    lunarYear: 2025,
    lunarMonth: 6,
    lunarDay: 15,
    isLeapMonth: true,
  })

  const occ2025 = resolveLunarOccurrence(leapJune, 2025)
  assert.equal(occ2025.year, leapSolar.year)
  assert.equal(occ2025.month, leapSolar.month)
  assert.equal(occ2025.day, leapSolar.day)
  assert.equal(occ2025.adjustedLeap, false)

  const occ2026 = resolveLunarOccurrence(leapJune, 2026)
  const normal2026 = lunarToSolarParts(2026, 6, 15, false)
  assert.equal(occ2026.year, normal2026.year)
  assert.equal(occ2026.month, normal2026.month)
  assert.equal(occ2026.day, normal2026.day)
  assert.equal(occ2026.adjustedLeap, true)
})

test('倒数计算准确处理今天、明天、跨年、远期一次性与已过去的一次性事件', () => {
  const today = { year: 2026, month: 12, day: 23 }
  const todayLunar = solarToLunarParts(2026, 12, 23)

  const todayEvent = normalizeCustomEvent({
    id: 'today',
    title: '结婚纪念日',
    type: 'anniversary',
    calendar: 'solar',
    repeat: 'yearly',
    solarDate: '2020-12-23',
  })

  const nextYearSolar = normalizeCustomEvent({
    id: 'next-year',
    title: '爸爸生日',
    type: 'birthday',
    calendar: 'solar',
    repeat: 'yearly',
    solarDate: '1966-01-05',
  })

  const pastOnce = normalizeCustomEvent({
    id: 'past-once',
    title: '毕业答辩',
    type: 'countdown',
    calendar: 'solar',
    repeat: 'once',
    solarDate: '2026-06-01',
  })

  const farFutureOnce = normalizeCustomEvent({
    id: 'far-once',
    title: '十年之约',
    type: 'countdown',
    calendar: 'solar',
    repeat: 'once',
    solarDate: '2029-12-23',
  })

  const lunarToday = normalizeCustomEvent({
    id: 'lunar-today',
    title: '农历同日',
    type: 'anniversary',
    calendar: 'lunar',
    repeat: 'yearly',
    lunarYear: todayLunar.lunarYear - 3,
    lunarMonth: todayLunar.lunarMonth,
    lunarDay: todayLunar.lunarDay,
    isLeapMonth: todayLunar.isLeapMonth,
  })

  const { upcoming, past } = buildCustomEventCountdowns(
    [pastOnce, farFutureOnce, nextYearSolar, todayEvent, lunarToday],
    today,
  )

  assert.equal(past.length, 1)
  assert.equal(past[0].event.id, 'past-once')
  assert.equal(past[0].isPast, true)
  assert.equal(past[0].countdown.unit, '天前')

  assert.equal(upcoming.length, 4)
  assert.equal(upcoming[0].diffDays, 0)
  assert.equal(upcoming[0].countdown.text, '今天')
  assert.equal(upcoming[0].milestoneLabel, '第6周年')

  const lunarMatch = upcoming.find((i) => i.event.id === 'lunar-today')
  assert.equal(lunarMatch.diffDays, 0)
  assert.equal(lunarMatch.milestoneLabel, '第3周年')

  const dadMatch = upcoming.find((i) => i.event.id === 'next-year')
  assert.equal(dadMatch.dateKey, '2027-01-05')
  assert.equal(dadMatch.diffDays, 13)
  assert.equal(dadMatch.milestoneLabel, '满61岁')

  const farMatch = resolveEventCountdown(farFutureOnce, today)
  assert.equal(farMatch.dateKey, '2029-12-23')
  assert.ok(farMatch.diffDays > 1000)
})

test('存储序列化与反序列化能安全过滤损坏数据并限制简称长度', () => {
  const valid = normalizeCustomEvent({
    id: 'e1',
    title: '  外婆八十大寿庆典  ',
    type: 'birthday',
    calendar: 'lunar',
    repeat: 'yearly',
    lunarYear: 1946,
    lunarMonth: 11,
    lunarDay: 8,
    note: '全家团聚',
  })

  assert.equal(formatShortTitle(valid.title, 4), '外婆八十')

  const serialized = serializeCustomEventsStorage([valid])
  const parsed = parseCustomEventsStorage(serialized)
  assert.equal(parsed.length, 1)
  assert.equal(parsed[0].title, '外婆八十大寿庆典')
  assert.equal(parsed[0].lunarMonth, 11)

  assert.deepEqual(parseCustomEventsStorage('not-json'), [])
  assert.equal(parseCustomEventsStorage(JSON.stringify({ version: 1, items: [{ title: '' }, valid] })).length, 1)
})

test('每年重复的生日/纪念日支持不填年份：不显示岁数/周年，任意年份均可命中且倒数正常', () => {
  const lunarBirthday = normalizeCustomEvent({
    id: 'mom-no-year',
    title: '妈妈生日',
    type: 'birthday',
    calendar: 'lunar',
    repeat: 'yearly',
    lunarYear: null,
    lunarMonth: 11,
    lunarDay: 12,
    isLeapMonth: false,
  })
  assert.equal(lunarBirthday.lunarYear, null)

  // 2026-12-20 为农历冬月十二，2025 年也应正常命中，且都不显示岁数
  const match2026 = getEventsForSolarDay([lunarBirthday], 2026, 12, 20)
  assert.equal(match2026.length, 1)
  assert.equal(match2026[0].milestoneLabel, '')

  const solar2025 = lunarToSolarParts(2025, 11, 12, false)
  const match2025 = getEventsForSolarDay([lunarBirthday], solar2025.year, solar2025.month, solar2025.day)
  assert.equal(match2025.length, 1)
  assert.equal(match2025[0].milestoneLabel, '')

  // 在 2026-12-23 查看倒数：应落到 2027 农历冬月十二（2027-12-09），且无「满1岁」
  const cdLunar = resolveEventCountdown(lunarBirthday, { year: 2026, month: 12, day: 23 })
  assert.equal(cdLunar.dateKey, '2027-12-09')
  assert.equal(cdLunar.milestoneLabel, '')

  // 公历无年份 2 月 29 日：平年落 2 月 28 日，序列化还原后依然保持无年份
  const solarNoYear = normalizeCustomEvent({
    id: 'solar-no-year',
    title: '朋友生日',
    type: 'birthday',
    calendar: 'solar',
    repeat: 'yearly',
    solarYear: null,
    solarMonth: 2,
    solarDay: 29,
  })
  assert.equal(solarNoYear.solarYear, null)
  assert.equal(solarNoYear.solarDate, '')

  const reloaded = parseCustomEventsStorage(serializeCustomEventsStorage([lunarBirthday, solarNoYear]))
  assert.equal(reloaded.length, 2)
  assert.equal(reloaded[0].lunarYear, null)
  assert.equal(reloaded[1].solarYear, null)

  const cdSolar = resolveEventCountdown(reloaded[1], { year: 2026, month: 12, day: 23 })
  assert.equal(cdSolar.dateKey, '2027-02-28')
  assert.equal(cdSolar.milestoneLabel, '')

  // 一次性事件不允许省略年份
  assert.equal(normalizeCustomEvent({
    id: 'once-no-year',
    title: '无效一次性',
    type: 'countdown',
    calendar: 'solar',
    repeat: 'once',
    solarYear: null,
    solarMonth: 5,
    solarDay: 1,
  }), null)
})
