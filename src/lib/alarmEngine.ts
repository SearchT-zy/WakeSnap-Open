/**
 * 闹钟调度核心：下次触发时间计算与格式化（纯函数，无副作用，便于理解与测试）。
 * 页面必须处于前台运行，这里的定时检查才有机会执行——这正是 PWA 的漏响风险来源。
 */
import type { Alarm } from './types'
import { DAY_NAMES } from './constants'

/** 补零 */
const pad = (n: number) => String(n).padStart(2, '0')

/** 当前时间 "HH:MM" */
export function nowHHMM(d: Date = new Date()): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 日期 key "YYYY-MM-DD"（本地时区） */
export function dateKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 防重复触发 key：同一天同一分钟同一闹钟只触发一次 */
export function firedKey(alarm: Alarm, d: Date = new Date()): string {
  return `${dateKey(d)}|${alarm.time}|${alarm.id}`
}

/** 某闹钟在给定日期是否生效（days 为空 = 每天） */
export function dayEnabled(alarm: Alarm, d: Date): boolean {
  return alarm.days.length === 0 || alarm.days.includes(d.getDay())
}

/**
 * 计算闹钟下一次触发的时间戳（毫秒）；未启用返回 null。
 * 从当前时刻向后最多找 8 天（覆盖"只勾周日"等最稀疏组合）。
 */
export function nextTrigger(alarm: Alarm, from: Date = new Date()): number | null {
  if (!alarm.enabled) return null
  const [h, m] = alarm.time.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return null
  for (let i = 0; i < 8; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, h, m, 0, 0)
    if (d.getTime() > from.getTime() && dayEnabled(alarm, d)) return d.getTime()
  }
  return null
}

/** 全部闹钟中最近的一次触发 */
export function nextTriggerAll(
  alarms: Alarm[],
  from: Date = new Date()
): { alarm: Alarm; ts: number } | null {
  let best: { alarm: Alarm; ts: number } | null = null
  for (const a of alarms) {
    const ts = nextTrigger(a, from)
    if (ts !== null && (best === null || ts < best.ts)) best = { alarm: a, ts }
  }
  return best
}

/** 倒计时描述："6 小时 12 分" / "58 分 10 秒" / "42 秒" */
export function formatCountdown(ms: number): string {
  if (ms < 0) ms = 0
  const totalMin = Math.floor(ms / 60000)
  const days = Math.floor(totalMin / 1440)
  const hours = Math.floor((totalMin % 1440) / 60)
  const mins = totalMin % 60
  const secs = Math.floor((ms % 60000) / 1000)
  if (days > 0) return `${days} 天 ${hours} 小时`
  if (hours > 0) return `${hours} 小时 ${mins} 分`
  if (mins > 0) return `${mins} 分 ${secs} 秒`
  return `${secs} 秒`
}

/** 下次触发是"今天/明天"还是星期几 */
export function describeWhen(ts: number, from: Date = new Date()): string {
  const d = new Date(ts)
  const key = dateKey(d)
  if (key === dateKey(from)) return '今天'
  const tomorrow = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1)
  if (key === dateKey(tomorrow)) return '明天'
  return DAY_NAMES[d.getDay()]
}

/** 星期重复描述："每天" / "周一、周二、周三" */
export function describeDays(days: number[]): string {
  if (days.length === 0) return '每天'
  const sorted = [...days].sort((a, b) => a - b)
  if (sorted.length === 7) return '每天'
  return sorted.map((d) => DAY_NAMES[d]).join('、')
}

/** 生成新闹钟 id */
export function newAlarmId(): string {
  return `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}
