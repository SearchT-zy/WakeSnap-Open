/**
 * 简易防作弊：屏幕反光 / 对屏拍摄检测（启发式，仅基础拦截，不追求 100% 准确）。
 *
 * 原理：拿另一台手机/平板对着摄像头时，画面通常呈现两类异常：
 *   - 大面积过曝高光（屏幕亮度明显高于周围环境）
 *   - 高亮区域明显偏蓝（屏幕多为冷色白光）
 * 统计这两类像素占比即可做初步判断。阈值是用"手机对屏"与
 * "正常室内"两类样本粗调出的经验值，可在设置中整体开关。
 */
import type { ImageSource } from './imageCompare'

export interface FrameAnalysis {
  /** 平均亮度 0~255 */
  meanLum: number
  /** 过曝像素占比（亮度>245） */
  brightRatio: number
  /** 偏蓝高亮像素占比（b-r>40 且亮度>190） */
  blueBrightRatio: number
  /** 光线过暗（AI 无法正常工作） */
  tooDark: boolean
  /** 疑似屏幕/强反光 */
  glareSuspected: boolean
  /** 给用户看的提示文案（无问题时为空） */
  message: string
}

/** 经验阈值 */
const TOO_DARK_MEAN = 16
const BRIGHT_RATIO_LIMIT = 0.15
const BLUE_BRIGHT_RATIO_LIMIT = 0.08

/** 分析一帧画面（内部会降采样到 160×120，开销极小） */
export function analyzeFrame(src: ImageSource): FrameAnalysis {
  const result: FrameAnalysis = {
    meanLum: 0,
    brightRatio: 0,
    blueBrightRatio: 0,
    tooDark: false,
    glareSuspected: false,
    message: '',
  }

  const w =
    src instanceof HTMLVideoElement
      ? src.videoWidth
      : src instanceof HTMLImageElement
        ? src.naturalWidth
        : src.width
  const h =
    src instanceof HTMLVideoElement
      ? src.videoHeight
      : src instanceof HTMLImageElement
        ? src.naturalHeight
        : src.height
  if (!w || !h) return result

  const SW = 160
  const SH = 120
  const canvas = document.createElement('canvas')
  canvas.width = SW
  canvas.height = SH
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return result
  ctx.drawImage(src, 0, 0, SW, SH)
  const { data } = ctx.getImageData(0, 0, SW, SH)

  let lumSum = 0
  let bright = 0
  let blueBright = 0
  const total = SW * SH
  for (let i = 0; i < total; i++) {
    const r = data[i * 4]
    const g = data[i * 4 + 1]
    const b = data[i * 4 + 2]
    const lum = 0.299 * r + 0.587 * g + 0.114 * b
    lumSum += lum
    if (lum > 245) bright++
    if (b - r > 40 && lum > 190) blueBright++
  }
  result.meanLum = lumSum / total
  result.brightRatio = bright / total
  result.blueBrightRatio = blueBright / total

  if (result.meanLum < TOO_DARK_MEAN) {
    result.tooDark = true
    result.message = '光线过暗，AI 无法识别，请先开灯 🔆'
  } else if (
    result.brightRatio > BRIGHT_RATIO_LIMIT ||
    result.blueBrightRatio > BLUE_BRIGHT_RATIO_LIMIT
  ) {
    result.glareSuspected = true
    result.message = '检测到大面积高光/偏蓝亮斑，疑似屏幕或强光源对着镜头，请拍摄真实场景'
  }
  return result
}
