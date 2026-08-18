/** 全局常量：风险文案、默认设置、星期名、目标物体表、灵敏度换算 */
import type { RingtoneId, Settings } from './types'

/**
 * 首页与设置页显著展示的风险提示（项目要求逐字展示，勿改文案）。
 */
export const RISK_TEXT =
  '⚠️重要提醒：本项目为PWA网页闹钟，手机系统后台休眠策略会杀死浏览器进程，有可能闹钟漏响！仅作为备用闹钟，不要作为唯一起床闹钟。光线差会导致AI识别失败。'

/** 全局默认设置 */
export const DEFAULT_SETTINGS: Settings = {
  volume: 0.9,
  ringtone: 'sharp',
  photoSensitivity: 55,
  objectSensitivity: 50,
  antiCheat: true,
  keepScreenOn: true,
}

/** 星期显示名，下标与 Date.getDay() 一致（0=周日） */
export const DAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/**
 * 任务模式 B 的内置目标物体列表。
 * labels = 内置检测模型（COCO 80 类）中可命中的英文标签。
 *
 * 注意：COCO 数据集没有"拖鞋"类别，内置模型无法识别拖鞋，
 * 因此 slippers 不参与随机抽取（保留在列表中以便替换自训练模型后放开，
 * 见 README「更换检测模型」一节）。
 */
export interface TargetObject {
  key: string
  /** 中文名（随机任务展示用） */
  name: string
  emoji: string
  /** 可命中的模型标签（英文）；为空表示内置模型暂不支持 */
  labels: string[]
  /** 给用户看的补充说明 */
  note?: string
}

export const TARGET_OBJECTS: TargetObject[] = [
  { key: 'cup', name: '水杯', emoji: '🥤', labels: ['cup', 'bottle', 'wine glass'] },
  {
    key: 'slippers',
    name: '拖鞋',
    emoji: '🩴',
    labels: [],
    note: '内置 COCO 模型无拖鞋类别，暂不参与随机（可换自训练模型）',
  },
  { key: 'toothbrush', name: '牙刷', emoji: '🪥', labels: ['toothbrush'] },
  {
    key: 'basin',
    name: '脸盆',
    emoji: '🪣',
    labels: ['sink'],
    note: '对应模型类别 sink（洗手池/水槽），拍脸盆/水池都可能命中',
  },
  { key: 'phone', name: '手机', emoji: '📱', labels: ['cell phone'] },
]

/** 随机抽取一个可识别的目标物体（排除 labels 为空的） */
export function pickRandomTarget(): TargetObject {
  const pool = TARGET_OBJECTS.filter((t) => t.labels.length > 0)
  return pool[Math.floor(Math.random() * pool.length)]
}

/** 拍照比对灵敏度(0~100) → 相似度阈值(0.50~0.92) */
export function photoThreshold(sensitivity: number): number {
  return 0.5 + (Math.min(100, Math.max(0, sensitivity)) / 100) * 0.42
}

/** 物体识别灵敏度(0~100) → 置信度阈值(0.30~0.90)，灵敏度越高要求越严 */
export function objectThreshold(sensitivity: number): number {
  return 0.9 - (Math.min(100, Math.max(0, sensitivity)) / 100) * 0.6
}
