/** WakeSnap 核心数据类型定义 */

/** 任务模式：photo=拍照打卡比对；object=AI 物体识别 */
export type TaskMode = 'photo' | 'object'

/** 铃声 ID（WebAudio 合成，无音频文件，见 lib/audio.ts） */
export type RingtoneId = 'sharp' | 'siren' | 'rise' | 'pulse'

/** 摄像头朝向 */
export type CameraFacing = 'user' | 'environment'

/** 闹钟 */
export interface Alarm {
  id: string
  /** 触发时间，24 小时制 "HH:MM" */
  time: string
  /** 生效星期，0=周日 … 6=周六（与 Date.getDay() 一致）；空数组 = 每天 */
  days: number[]
  enabled: boolean
  taskMode: TaskMode
  /** 备注（如"起床上班"） */
  label: string
  ringtone: RingtoneId
  /** 音量 0~1 */
  volume: number
  createdAt: number
}

/** 拍照打卡模式的参考照片（按闹钟 id 存储，仅存本机浏览器） */
export interface RefPhoto {
  /** JPEG dataURL，仅保存在 localStorage，绝不上传 */
  dataUrl: string
  facing: CameraFacing
  createdAt: number
}

/** 全局设置 */
export interface Settings {
  /** 默认音量 0~1（新闹钟的初始值） */
  volume: number
  /** 默认铃声 */
  ringtone: RingtoneId
  /** 拍照比对灵敏度 0~100（数值越高要求越严格） */
  photoSensitivity: number
  /** 物体识别灵敏度 0~100（数值越高要求置信度越高） */
  objectSensitivity: number
  /** 是否启用屏幕反光防作弊检测 */
  antiCheat: boolean
  /** 页面是否保持屏幕常亮（耗电，但可提升响铃可靠性） */
  keepScreenOn: boolean
}
