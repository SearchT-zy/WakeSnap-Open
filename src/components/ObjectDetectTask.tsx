'use client'

/**
 * 任务模式 B：AI 物体识别。
 * 随机指定一个目标物体（水杯/牙刷/脸盆/手机），摄像头实时检测，
 * 置信度达到阈值并稳定保持约 1 秒（连续 8 帧）才算完成。
 * 推理由 MediaPipe 在本机浏览器完成，画面绝不上传。
 */
import { useEffect, useRef, useState } from 'react'
import type { ObjectDetector, Detection } from '@mediapipe/tasks-vision'
import { getDetector } from '@/lib/detector'
import { analyzeFrame } from '@/lib/antiCheat'
import { pickRandomTarget, objectThreshold } from '@/lib/constants'
import { useCamera } from '@/hooks/useCamera'
import type { Settings } from '@/lib/types'

interface Props {
  settings: Settings
  onSuccess: () => void
}

/** 连续命中多少次（约 1 秒）才算成功，防止一闪而过 */
const NEED_STREAK = 8
/** 检测周期（毫秒）：约 8 帧/秒，足够流畅且省电 */
const FRAME_INTERVAL = 120

export default function ObjectDetectTask({ settings, onSuccess }: Props) {
  const threshold = objectThreshold(settings.objectSensitivity)
  const [target, setTarget] = useState(() => pickRandomTarget())
  const cam = useCamera('environment')
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [modelState, setModelState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [modelError, setModelError] = useState('')
  const [bestScore, setBestScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [blocked, setBlocked] = useState('') // 防作弊拦截提示
  const doneRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    let detector: ObjectDetector | null = null
    let lastTs = 0
    let frameCount = 0
    let hitStreak = 0
    let raf = 0
    let lastRun = 0

    /** 在覆盖画布上绘制检测框（命中的目标绿色高亮，其余淡显） */
    const drawBoxes = (detections: Detection[], bestDet: Detection | null) => {
      const canvas = canvasRef.current
      const v = cam.videoRef.current
      if (!canvas || !v) return
      const vw = v.videoWidth
      const vh = v.videoHeight
      if (!vw || !vh) return
      if (canvas.width !== vw || canvas.height !== vh) {
        canvas.width = vw
        canvas.height = vh
      }
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0, 0, vw, vh)
      for (const d of detections) {
        const isTarget = d === bestDet
        const b = d.boundingBox
        if (!b) continue // 个别检测框可能缺失，跳过绘制
        ctx.strokeStyle = isTarget ? '#22c55e' : 'rgba(255,255,255,0.35)'
        ctx.lineWidth = isTarget ? 5 : 2
        ctx.strokeRect(b.originX, b.originY, b.width, b.height)
        if (isTarget && d.categories[0]) {
          const c = d.categories[0]
          ctx.fillStyle = '#22c55e'
          ctx.font = '28px sans-serif'
          ctx.fillText(
            `${c.categoryName} ${Math.round(c.score * 100)}%`,
            b.originX,
            Math.max(30, b.originY - 10)
          )
        }
      }
    }

    const step = (t: number) => {
      if (cancelled) return
      raf = requestAnimationFrame(step)
      if (t - lastRun < FRAME_INTERVAL) return
      lastRun = t
      const v = cam.videoRef.current
      if (!v || v.readyState < 2 || !detector) return

      // 每 10 帧做一次防作弊检测（过暗/疑似屏幕）
      frameCount++
      if (settings.antiCheat && frameCount % 10 === 0) {
        const a = analyzeFrame(v)
        if (a.tooDark || a.glareSuspected) {
          setBlocked(a.message)
          return
        }
        setBlocked('')
      }

      // detectForVideo 要求时间戳单调递增
      const ts = Math.max(t, lastTs + 1)
      lastTs = ts
      let detections: Detection[] = []
      try {
        detections = detector.detectForVideo(v, ts).detections
      } catch {
        return // 偶发失败（如帧未就绪）直接跳过本帧
      }

      // 在目标标签里找最高置信度的检测框
      let best = 0
      let bestDet: Detection | null = null
      for (const d of detections) {
        for (const c of d.categories) {
          if (target.labels.includes(c.categoryName) && c.score > best) {
            best = c.score
            bestDet = d
          }
        }
      }
      setBestScore(best)
      drawBoxes(detections, bestDet)

      // 连续命中计数（稳定保持才算通过）
      if (best >= threshold) {
        hitStreak++
        setStreak(hitStreak)
        if (hitStreak >= NEED_STREAK && !doneRef.current) {
          doneRef.current = true
          onSuccess()
        }
      } else {
        hitStreak = 0
        setStreak(0)
      }
    }

    // —— 初始化模型 → 启动相机 → 进入检测循环 ——
    void (async () => {
      try {
        detector = await getDetector()
        if (cancelled) return
        setModelState('ready')
      } catch (e) {
        if (cancelled) return
        console.warn('[WakeSnap] 检测模型加载失败', e)
        setModelState('error')
        setModelError('AI 模型加载失败：请检查网络后重试（首次使用需下载模型）。')
        return
      }
      void cam.start()
      raf = requestAnimationFrame(step)
    })()

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // —— 模型加载失败：兜底提示（仍可用长按紧急关闭） ——
  if (modelState === 'error') {
    return (
      <div className="task-guide card">
        <div className="guide-emoji">🛰️</div>
        <p className="danger-text">{modelError}</p>
        <p className="muted small">也可以长按页面底部的"紧急关闭"跳过本次任务。</p>
        <div className="cam-ops">
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            🔄 重新加载
          </button>
        </div>
      </div>
    )
  }

  const pct = Math.round(bestScore * 100)
  const thr = Math.round(threshold * 100)

  return (
    <div className="task-wrap">
      {/* 目标横幅 */}
      <div className="target-banner">
        <span className="target-circle">{target.emoji}</span>
        <div className="target-text">
          <b>请拍摄：{target.name}</b>
          <i>{target.note ?? '把物品放到光线充足处，正对镜头，保持约 1 秒'}</i>
        </div>
      </div>

      {/* 实时取景 + 检测框 */}
      <div className="video-wrap">
        <video
          ref={cam.videoRef}
          playsInline
          muted
          autoPlay
          className={`task-video ${cam.facing === 'user' ? 'mirror' : ''}`}
        />
        <canvas ref={canvasRef} className="overlay-canvas" />
        {modelState === 'loading' && (
          <div className="video-loading">
            <span className="spinner" />
            AI 模型加载中…（首次约需数秒）
          </div>
        )}
        {blocked && <div className="video-blocked">{blocked}</div>}
        {cam.state === 'error' && <div className="video-error">{cam.error}</div>}
      </div>

      {/* 置信度进度条（黄线为需要达到的阈值） */}
      <div className="sim-bar-wrap">
        <div className="sim-bar">
          <div
            className={`sim-fill ${bestScore >= threshold ? 'ok' : ''}`}
            style={{ width: `${Math.min(100, pct)}%` }}
          />
          <div className="sim-threshold" style={{ left: `${thr}%` }} />
        </div>
        <div className="sim-label">
          {streak > 0 ? (
            <>
              识别中 <b className="mono ok-text">{streak}/{NEED_STREAK}</b>…保持不动
              <span className="streak-dots">
                {Array.from({ length: NEED_STREAK }, (_, i) => (
                  <span key={i} className={`streak-dot ${i < streak ? 'lit' : ''}`} />
                ))}
              </span>
            </>
          ) : (
            <>
              置信度 <b className="mono">{pct}%</b> · 需 ≥ <b className="mono">{thr}%</b>
              <span className="sim-hint">（可在设置中调整灵敏度）</span>
            </>
          )}
        </div>
      </div>

      <div className="cam-ops">
        <button className="btn btn-ghost" onClick={cam.switchFacing}>
          🔄 翻转
        </button>
      </div>
    </div>
  )
}
