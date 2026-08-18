/**
 * MediaPipe 物体检测封装（全部推理在本机浏览器完成，图像绝不离开设备）。
 *
 * - 引擎：@mediapipe/tasks-vision 的 ObjectDetector（VIDEO 运行模式）
 * - 默认模型：MediaPipe 官方 EfficientDet-Lite0 float16（COCO 80 类，约 6.9MB）
 * - 模型加载策略：本地自托管（public/models）→ 远程官方地址 逐级回退；
 *   GPU delegate 失败自动降级 CPU
 * - 关于 YOLO-nano：MediaPipe 官方模型库暂无现成 YOLO-nano。本项目的检测
 *   走 MediaPipe Tasks 标准 TFLite 接口，如需 YOLO-nano，用 Ultralytics 导出
 *   带 MediaPipe 元数据的 tflite 后替换 public/models/object_detector.tflite 即可。
 */
import { FilesetResolver, ObjectDetector } from '@mediapipe/tasks-vision'

/** wasm 与模型的自托管路径（scripts/setup-assets.mjs 生成） */
const WASM_PATH = '/mediapipe/wasm'
const MODEL_LOCAL = '/models/object_detector.tflite'
/** 本地模型缺失时的回退源：官方模型地址（仅下载模型文件，不上传任何数据） */
const MODEL_REMOTE =
  'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite'

/** 检测器懒加载单例 */
let detectorPromise: Promise<ObjectDetector> | null = null

export function getDetector(): Promise<ObjectDetector> {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      const fileset = await FilesetResolver.forVisionTasks(WASM_PATH)
      // 逐级回退：本地 GPU → 本地 CPU → 远程 GPU → 远程 CPU
      const attempts: Array<{ model: string; delegate: 'GPU' | 'CPU' }> = [
        { model: MODEL_LOCAL, delegate: 'GPU' },
        { model: MODEL_LOCAL, delegate: 'CPU' },
        { model: MODEL_REMOTE, delegate: 'GPU' },
        { model: MODEL_REMOTE, delegate: 'CPU' },
      ]
      let lastErr: unknown = null
      for (const { model, delegate } of attempts) {
        try {
          return await ObjectDetector.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: model, delegate },
            runningMode: 'VIDEO',
            // 低阈值收集结果，由上层按用户的灵敏度设置再判断
            scoreThreshold: 0.25,
            maxResults: 12,
          })
        } catch (e) {
          lastErr = e
          console.warn(`[WakeSnap] 模型加载失败（${model} / ${delegate}），尝试下一组合`, e)
        }
      }
      throw lastErr instanceof Error ? lastErr : new Error('AI 模型加载失败')
    })().catch((e) => {
      detectorPromise = null // 允许之后重试
      throw e
    })
  }
  return detectorPromise
}

/** 对视频帧执行检测。timestamp 必须单调递增（毫秒） */
export function detectFrame(
  detector: ObjectDetector,
  video: HTMLVideoElement,
  timestampMs: number
) {
  return detector.detectForVideo(video, timestampMs)
}
