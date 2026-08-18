/**
 * localStorage 封装：全部数据仅保存在用户本机浏览器，无任何后端与上传。
 * 键名统一加 wakesnap: 前缀，便于隔离与"一键清空"。
 *
 * 存储结构（均为 JSON）：
 *   wakesnap:alarms            Alarm[]                      闹钟列表
 *   wakesnap:settings          Settings                     全局设置
 *   wakesnap:fired             Record<string, boolean>      已触发记录（防重复响铃）
 *   wakesnap:ref-photo:<id>    RefPhoto                     每个闹钟的参考照片
 */
import type { Alarm, RefPhoto, Settings } from './types'
import { DEFAULT_SETTINGS } from './constants'

const PREFIX = 'wakesnap:'
const KEY_ALARMS = `${PREFIX}alarms`
const KEY_SETTINGS = `${PREFIX}settings`
const KEY_FIRED = `${PREFIX}fired`
const refPhotoKey = (alarmId: string) => `${PREFIX}ref-photo:${alarmId}`

/** 读取并解析，失败时回退默认值（不抛错，避免脏数据搞挂页面） */
function read<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch (e) {
    console.warn('[WakeSnap] 读取本地存储失败:', key, e)
    return fallback
  }
}

/** 写入；返回 false 表示失败（常见于 localStorage 容量不足） */
function write(key: string, value: unknown): boolean {
  if (typeof window === 'undefined') return false
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch (e) {
    console.warn('[WakeSnap] 写入本地存储失败:', key, e)
    return false
  }
}

export const storage = {
  /** 读取闹钟列表（按时间升序） */
  getAlarms(): Alarm[] {
    const list = read<Alarm[]>(KEY_ALARMS, [])
    return Array.isArray(list)
      ? [...list].sort((a, b) => a.time.localeCompare(b.time))
      : []
  },
  saveAlarms(alarms: Alarm[]) {
    write(KEY_ALARMS, alarms)
  },

  /** 读取设置（逐项合并默认值，兼容旧版本新增字段） */
  getSettings(): Settings {
    const saved = read<Partial<Settings>>(KEY_SETTINGS, {})
    return { ...DEFAULT_SETTINGS, ...saved }
  },
  saveSettings(s: Settings) {
    write(KEY_SETTINGS, s)
  },

  /** 读取参考照片（每个拍照模式闹钟一张） */
  getRefPhoto(alarmId: string): RefPhoto | null {
    return read<RefPhoto | null>(refPhotoKey(alarmId), null)
  },
  /** 保存参考照片；返回 false 表示空间不足 */
  saveRefPhoto(alarmId: string, photo: RefPhoto): boolean {
    return write(refPhotoKey(alarmId), photo)
  },
  clearRefPhoto(alarmId: string) {
    try {
      window.localStorage.removeItem(refPhotoKey(alarmId))
    } catch {
      /* 忽略 */
    }
  },

  /** —— 防重复触发记录：key 形如 "2026-08-18|07:30|a1x2z" —— */
  markFired(key: string) {
    const fired = read<Record<string, boolean>>(KEY_FIRED, {})
    fired[key] = true
    // 只保留最近 200 条，避免无限增长
    const keys = Object.keys(fired)
    if (keys.length > 200) {
      for (const k of keys.slice(0, keys.length - 200)) delete fired[k]
    }
    write(KEY_FIRED, fired)
  },
  hasFired(key: string): boolean {
    return !!read<Record<string, boolean>>(KEY_FIRED, {})[key]
  },

  /** 清空本应用全部数据（设置页"清空数据"用） */
  clearAll() {
    try {
      const removes: string[] = []
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i)
        if (k && k.startsWith(PREFIX)) removes.push(k)
      }
      removes.forEach((k) => window.localStorage.removeItem(k))
    } catch (e) {
      console.warn('[WakeSnap] 清空数据失败:', e)
    }
  },
}
