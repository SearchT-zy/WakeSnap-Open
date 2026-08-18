/**
 * 图片相似度比对（完全在浏览器本地计算，不发任何网络请求）。
 *
 * 思路：把图像"中心正方形区域"降采样为 32×32 灰度网格，然后：
 *   1) 零均值/单位方差归一化后的余弦相似度（对整体曝光变化鲁棒）—— 权重 0.65
 *   2) 各自 min-max 拉伸后的灰度直方图交集（对明暗偏移鲁棒）     —— 权重 0.35
 * 综合分对"同一场景、相近角度"敏感，对"换个房间/对着墙"不敏感，适合打卡比对。
 */
export type ImageSource = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement

const GRID = 32

/** 读取源尺寸（三种元素各自不同的属性） */
function sourceSize(src: ImageSource): { w: number; h: number } {
  if (src instanceof HTMLVideoElement) return { w: src.videoWidth, h: src.videoHeight }
  if (src instanceof HTMLImageElement) return { w: src.naturalWidth, h: src.naturalHeight }
  return { w: src.width, h: src.height }
}

/** 将图像中心正方形裁剪并降采样为 size×size 灰度矩阵（0~255） */
export function toGrayGrid(src: ImageSource, size = GRID): Float32Array | null {
  const { w, h } = sourceSize(src)
  if (!w || !h) return null
  const side = Math.min(w, h)
  const sx = (w - side) / 2
  const sy = (h - side) / 2

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(src, sx, sy, side, side, 0, 0, size, size)

  const { data } = ctx.getImageData(0, 0, size, size)
  const gray = new Float32Array(size * size)
  for (let i = 0; i < gray.length; i++) {
    gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
  }
  return gray
}

/** 网格平均亮度（0~255），用于"画面过暗"提示 */
export function gridMeanBrightness(gray: Float32Array): number {
  let sum = 0
  for (let i = 0; i < gray.length; i++) sum += gray[i]
  return sum / gray.length
}

export interface CompareResult {
  /** 综合相似度 0~1 */
  score: number
  /** 结构相似（归一化余弦）0~1 */
  cosine: number
  /** 灰度分布相似（直方图交集）0~1 */
  histogram: number
}

/** 比对两个同尺寸灰度网格 */
export function compareGrids(a: Float32Array, b: Float32Array): CompareResult {
  const n = a.length
  if (n === 0 || b.length !== n) return { score: 0, cosine: 0, histogram: 0 }

  // —— 1) 归一化余弦：抵消整体明暗差异，突出画面结构 ——
  const normalize = (v: Float32Array) => {
    let mean = 0
    for (let i = 0; i < n; i++) mean += v[i]
    mean /= n
    let variance = 0
    for (let i = 0; i < n; i++) variance += (v[i] - mean) * (v[i] - mean)
    const std = Math.sqrt(variance / n) || 1
    const out = new Float32Array(n)
    for (let i = 0; i < n; i++) out[i] = (v[i] - mean) / std
    return out
  }
  const na = normalize(a)
  const nb = normalize(b)
  let dot = 0
  for (let i = 0; i < n; i++) dot += na[i] * nb[i]
  // 归一化后每个向量模长均为 √n，故余弦 = dot / n
  const cosine = Math.max(0, Math.min(1, dot / n))

  // —— 2) 直方图交集：各自拉伸到 0~255 后比较明暗分布 ——
  const BINS = 32
  const histOf = (v: Float32Array) => {
    let min = Infinity
    let max = -Infinity
    for (let i = 0; i < n; i++) {
      if (v[i] < min) min = v[i]
      if (v[i] > max) max = v[i]
    }
    const range = max - min || 1
    const hist = new Float32Array(BINS)
    for (let i = 0; i < n; i++) {
      const bin = Math.min(BINS - 1, Math.floor(((v[i] - min) / range) * BINS))
      hist[bin]++
    }
    return hist
  }
  const ha = histOf(a)
  const hb = histOf(b)
  let inter = 0
  for (let i = 0; i < BINS; i++) inter += Math.min(ha[i], hb[i])
  const histogram = inter / n

  return { score: 0.65 * cosine + 0.35 * histogram, cosine, histogram }
}

/** 拍摄当前视频帧为 JPEG dataURL（保存参考照片 / 展示用；宽度上限 480px 控制体积） */
export function captureToDataUrl(
  video: HTMLVideoElement,
  maxWidth = 480,
  quality = 0.72
): string | null {
  const w = video.videoWidth
  const h = video.videoHeight
  if (!w || !h) return null
  const scale = Math.min(1, maxWidth / w)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(w * scale)
  canvas.height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', quality)
}

/** dataURL → HTMLImageElement（异步） */
export function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('参考照片加载失败'))
    img.src = dataUrl
  })
}
