'use client'

/**
 * 任务模式 A：拍照打卡。
 * 与预先保存的参考照片比对相似度，达到阈值才算完成；
 * 实时显示相似度进度条引导用户对准角度。全程本地计算，画面不上传。
 */
import { useEffect, useState } from 'react'
import type { Alarm, RefPhoto, Settings } from '@/lib/types'
import { storage } from '@/lib/storage'
import { photoThreshold } from '@/lib/constants'
import { compareGrids, gridMeanBrightness, loadImage, toGrayGrid } from '@/lib/imageCompare'
import { analyzeFrame } from '@/lib/antiCheat'
import { useCamera } from '@/hooks/useCamera'

interface Props {
  alarm: Alarm
  settings: Settings
  onSuccess: () => void
  /** 参考照片缺失时的兜底：切换到物体识别 */
  onSwitchToObject: () => void
}

export default function PhotoCompareTask({ alarm, settings, onSuccess, onSwitchToObject }: Props) {
  const threshold = photoThreshold(settings.photoSensitivity)
  const cam = useCamera('environment')

  const [refPhoto, setRefPhoto] = useState<RefPhoto | null>(null)
  const [refGrid, setRefGrid] = useState<Float32Array | null>(null)
  const [liveScore, setLiveScore] = useState(0) // 实时相似度（引导用）
  const [bright, setBright] = useState(255) // 当前画面亮度
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)

  // 载入参考照片并预计算灰度网格
  useEffect(() => {
    const p = storage.getRefPhoto(alarm.id)
    setRefPhoto(p)
    if (p) {
      loadImage(p.dataUrl)
        .then((img) => setRefGrid(toGrayGrid(img)))
        .catch(() => setResult({ ok: false, text: '参考照片加载失败，请重新编辑闹钟拍摄' }))
    }
  }, [alarm.id])

  // 参考照片就绪、取景框已挂载后才启动相机（避免黑屏竞态）
  useEffect(() => {
    if (refPhoto) void cam.start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refPhoto])

  // 实时相似度引导（每 400ms 比对一次，32×32 计算量极小）
  useEffect(() => {
    const timer = window.setInterval(() => {
      const v = cam.videoRef.current
      if (!v || !refGrid || v.readyState < 2) return
      const grid = toGrayGrid(v)
      if (!grid) return
      setBright(Math.round(gridMeanBrightness(grid)))
      setLiveScore(compareGrids(grid, refGrid).score)
    }, 400)
    return () => window.clearInterval(timer)
  }, [refGrid, cam.videoRef])

  /** 拍摄并判定 */
  const shoot = () => {
    const v = cam.videoRef.current
    if (!v || !refGrid) return
    const grid = toGrayGrid(v)
    if (!grid) {
      setResult({ ok: false, text: '画面还没准备好，稍等再拍' })
      return
    }
    // 防作弊：屏幕反光 / 过暗拦截
    if (settings.antiCheat) {
      const a = analyzeFrame(v)
      if (a.tooDark || a.glareSuspected) {
        setResult({ ok: false, text: a.message })
        return
      }
    }
    const { score } = compareGrids(grid, refGrid)
    if (score >= threshold) {
      onSuccess()
    } else {
      setResult({
        ok: false,
        text: `相似度 ${Math.round(score * 100)}%，未达到 ${Math.round(threshold * 100)}%。请站到与参考照片相近的位置和角度再拍。`,
      })
    }
  }

  // —— 未设置参考照片：引导补拍或切换模式 ——
  if (!refPhoto) {
    return (
      <div className="task-guide card">
        <div className="guide-emoji">📸</div>
        <p>该闹钟还没有设置参考照片。</p>
        <p className="muted small">
          请回到首页编辑该闹钟并拍摄一张卧室参考照片；或本次先改用「物体识别」完成任务。
        </p>
        <div className="cam-ops">
          <button className="btn btn-primary" onClick={onSwitchToObject}>
            本次改用 🎯 物体识别
          </button>
        </div>
      </div>
    )
  }

  const pct = Math.round(liveScore * 100)
  const thr = Math.round(threshold * 100)

  return (
    <div className="task-wrap">
      {/* 参考照片缩略图 */}
      <div className="ref-strip">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={refPhoto.dataUrl} alt="参考照片" />
        <span>
          参考照片
          <i>站到相近位置拍摄，进度条变绿即达标</i>
        </span>
      </div>

      {/* 实时取景 */}
      <div className="video-wrap">
        <video
          ref={cam.videoRef}
          playsInline
          muted
          autoPlay
          className={`task-video ${cam.facing === 'user' ? 'mirror' : ''}`}
        />
        {cam.state === 'starting' && <div className="video-loading">正在打开相机…</div>}
        {cam.state === 'error' && <div className="video-error">{cam.error}</div>}
      </div>

      {bright < 20 && <p className="bright-warn">💡 画面太暗，建议开灯后再拍</p>}

      {/* 相似度进度条（黄线为需要达到的阈值） */}
      <div className="sim-bar-wrap">
        <div className="sim-bar">
          <div
            className={`sim-fill ${pct >= thr ? 'ok' : ''}`}
            style={{ width: `${Math.min(100, pct)}%` }}
          />
          <div className="sim-threshold" style={{ left: `${thr}%` }} />
        </div>
        <div className="sim-label">
          当前相似度 <b className="mono">{pct}%</b> · 需 ≥ <b className="mono">{thr}%</b>
          <span className="sim-hint">（可在设置中调整灵敏度）</span>
        </div>
      </div>

      {result && !result.ok && <p className="danger-text small center-text">{result.text}</p>}

      <div className="cam-ops">
        <button className="btn btn-ghost" onClick={cam.switchFacing}>
          🔄 翻转
        </button>
        <button
          className="shutter"
          onClick={shoot}
          disabled={cam.state !== 'ready' || !refGrid}
          aria-label="拍摄比对"
        >
          <span className="shutter-core">📸</span>
        </button>
        <span className="shutter-hint">
          {cam.state !== 'ready' ? '相机准备中…' : '点击拍摄'}
        </span>
      </div>
    </div>
  )
}
