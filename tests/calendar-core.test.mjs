import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseDate,
  addDays,
  fmtDate,
  formatLunarMonthName,
  getDateInfo,
  getFestivals,
  getShichen,
  searchNextFestival,
} from '../src/preload/calendar-core.js'
import { LunarMonth } from 'tyme4ts'

test('日期参数严格遵循 YYYY-MM-DD，避免工具声明与结果不一致', () => {
  assert.deepEqual(parseDate('2026-04-01'), { year: 2026, month: 4, day: 1 })
  for (const value of ['2026-4-01', '2026-04-1', '', '   ', 20260401, {}]) {
    assert.throws(() => parseDate(value), /YYYY-MM-DD/)
  }
  assert.throws(() => parseDate('2026-02-30'), /日期不存在/)
})

test('节日查询拒绝倒置区间，避免把参数错误伪装成空结果', () => {
  assert.throws(
    () => getFestivals({ start_date: '2026-11-10', end_date: '2026-11-09' }),
    /结束日期不能早于起始日期/,
  )
  assert.throws(
    () => getFestivals({ start_date: '2026-01-01', end_date: '' }),
    /YYYY-MM-DD/,
  )
})

test('节日查询允许含首尾在内的 400 天，超过则快速失败', () => {
  const start = { year: 2026, month: 1, day: 1 }
  const lastAllowed = addDays(start.year, start.month, start.day, 399)
  const result = getFestivals({
    start_date: fmtDate(start.year, start.month, start.day),
    end_date: fmtDate(lastAllowed.year, lastAllowed.month, lastAllowed.day),
  })
  assert.equal(result.end_date, fmtDate(lastAllowed.year, lastAllowed.month, lastAllowed.day))

  const firstRejected = addDays(start.year, start.month, start.day, 400)
  assert.throws(
    () => getFestivals({
      start_date: fmtDate(start.year, start.month, start.day),
      end_date: fmtDate(firstRejected.year, firstRejected.month, firstRejected.day),
    }),
    /最多查询 400 天/,
  )
})

test('空白节日名必须报错，不能退化成匹配任意节日', () => {
  for (const value of ['', '   ', null, 1]) {
    assert.throws(() => searchNextFestival({ festival_name: value }), /非空/)
  }
  assert.equal(searchNextFestival({ festival_name: '中秋' }).found, true)
})

test('农历月份使用传统称呼（正月、冬月、腊月及闰月）', () => {
  assert.equal(formatLunarMonthName(LunarMonth.fromYm(2026, 1)), '正月')
  assert.equal(formatLunarMonthName(LunarMonth.fromYm(2026, 11)), '冬月')
  assert.equal(formatLunarMonthName(LunarMonth.fromYm(2026, 12)), '腊月')
  assert.equal(formatLunarMonthName(LunarMonth.fromYm(2033, -11)), '闰冬月')

  const winterMonthInfo = getDateInfo({ date: '2026-12-09' })
  assert.equal(winterMonthInfo.lunar_month, '冬月')
  assert.equal(winterMonthInfo.lunar_date_full, '冬月初一')

  const twelfthMonthInfo = getDateInfo({ date: '2027-01-15' })
  assert.equal(twelfthMonthInfo.lunar_month, '腊月')
  assert.equal(twelfthMonthInfo.lunar_date_full, '腊月初八')

  const shichen = getShichen({ date: '2027-01-15' })
  assert.equal(shichen.lunar_date, '腊月初八')
})

test('冬至与冬至节合并去重，七夕/龙抬头/腊八规范命名，并正确识别新增节日', () => {
  const winterSolstice = getDateInfo({ date: '2026-12-22' })
  const dongzhiList = winterSolstice.festivals.filter(f => f.name.includes('冬至'))
  assert.equal(dongzhiList.length, 1)
  assert.equal(dongzhiList[0].name, '冬至')
  assert.ok(dongzhiList[0].description.length > 0)

  const qixi = getDateInfo({ date: '2026-08-19' })
  const qixiItem = qixi.festivals.find(f => f.name === '七夕')
  assert.ok(qixiItem)
  assert.ok(qixiItem.description.length > 0)

  const longtaitou = getDateInfo({ date: '2026-03-20' })
  assert.ok(longtaitou.festivals.some(f => f.name === '龙抬头'))

  const laba = getDateInfo({ date: '2027-01-15' })
  assert.ok(laba.festivals.some(f => f.name === '腊八'))

  const northXiaonian = getDateInfo({ date: '2027-01-30' })
  assert.ok(northXiaonian.festivals.some(f => f.name === '北方小年'))
  const southXiaonian = getDateInfo({ date: '2027-01-31' })
  assert.ok(southXiaonian.festivals.some(f => f.name === '南方小年'))

  const jul1 = getDateInfo({ date: '2026-07-01' })
  assert.ok(jul1.festivals.some(f => f.name === '建党节'))
  assert.ok(jul1.festivals.some(f => f.name === '香港回归纪念日'))

  const dec13 = getDateInfo({ date: '2026-12-13' })
  assert.ok(dec13.festivals.some(f => f.name === '国家公祭日'))
  assert.equal(dec13.festivals.find(f => f.name === '国家公祭日').description, '')

  const oct24 = getDateInfo({ date: '2026-10-24' })
  assert.ok(oct24.festivals.some(f => f.name === '程序员节'))
})
