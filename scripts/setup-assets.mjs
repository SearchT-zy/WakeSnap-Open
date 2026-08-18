/**
 * 准备本地 AI 资源（postinstall 自动执行；也可手动 `npm run setup:assets`）。
 *
 * 1. 复制 @mediapipe/tasks-vision 的 wasm 运行时到 public/mediapipe/wasm
 *    —— 自托管，避免依赖 CDN，且与安装的包版本始终一致
 * 2. 尽力下载 MediaPipe 官方 EfficientDet-Lite0 检测模型到 public/models/
 *    —— 下载失败不阻塞安装：运行时会自动回退到远程地址，并由 Service Worker 缓存
 *
 * 说明：MediaPipe 官方模型库暂无现成 YOLO-nano 模型；如需替换为自训练的
 * YOLO-nano tflite（含 MediaPipe 元数据），直接覆盖 public/models/object_detector.tflite 即可。
 */
import { copyFileSync, mkdirSync, readdirSync, createWriteStream, existsSync, statSync, rmSync, renameSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeline } from 'node:stream/promises'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const WASM_SRC = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const WASM_DST = join(root, 'public', 'mediapipe', 'wasm')

const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite'
const MODEL_DST = join(root, 'public', 'models', 'object_detector.tflite')
/** 至少 1MB 才视为有效模型文件 */
const MODEL_MIN_BYTES = 1024 * 1024

/**
 * 递归复制目录。
 * 注意：不用 fs.cpSync —— 在部分 Node/Windows 组合上递归复制会触发
 * node.exe 原生崩溃（0xC0000409），逐文件 copyFileSync 更稳。
 */
function copyDir(src, dst) {
  mkdirSync(dst, { recursive: true })
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name)
    const to = join(dst, entry.name)
    if (entry.isDirectory()) copyDir(from, to)
    else copyFileSync(from, to)
  }
}

/** 复制 wasm 运行时 */
function copyWasm() {
  if (!existsSync(WASM_SRC)) {
    console.warn('[setup-assets] 未找到 wasm 源目录（依赖未安装完整？），跳过复制')
    return
  }
  copyDir(WASM_SRC, WASM_DST)
  console.log('[setup-assets] 已复制 MediaPipe wasm →', WASM_DST)
}

/** 下载检测模型（流式写入，校验大小） */
async function downloadModel() {
  mkdirSync(dirname(MODEL_DST), { recursive: true })
  const res = await fetch(MODEL_URL, { signal: AbortSignal.timeout(120_000) })
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
  const tmp = MODEL_DST + '.download'
  await pipeline(res.body, createWriteStream(tmp))
  const size = statSync(tmp).size
  if (size < MODEL_MIN_BYTES) throw new Error(`文件大小异常（${size} 字节）`)
  rmSync(MODEL_DST, { force: true })
  renameSync(tmp, MODEL_DST)
  console.log(`[setup-assets] 已下载检测模型 → ${MODEL_DST}（${(size / 1048576).toFixed(1)}MB）`)
}

try {
  copyWasm()
} catch (e) {
  console.warn('[setup-assets] 复制 wasm 失败：', e?.message ?? e)
}

if (existsSync(MODEL_DST) && statSync(MODEL_DST).size > MODEL_MIN_BYTES) {
  console.log('[setup-assets] 检测模型已存在，跳过下载')
} else {
  try {
    await downloadModel()
  } catch (e) {
    console.warn('[setup-assets] 模型下载失败（不阻塞安装，运行时将回退到远程地址）：', e?.message ?? e)
  }
}
