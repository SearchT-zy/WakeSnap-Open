'use client'

/**
 * 响铃全屏页：闹钟到点后的"任务关卡"。
 * - 循环播放刺耳铃声 + 震动，保持屏幕常亮，尝试进入全屏
 * - 必须完成拍照比对（模式A）或物体识别（模式B）任务才能关闭闹铃
 * - 提供"紧急关闭"（长按 5 秒）逃生通道：防止光线极端不足时被永久卡死，
 *   长按设计保证它"无法简单关闭"
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import type { Alarm, Settings, TaskMode } from '@/lib/types'
import { storage } from '@/lib/storage'
import { DEFAULT_SETTINGS } from '@/lib/constants'
import { alarmSound } from '@/lib/audio'
import { useWakeLock } from '@/hooks/useWakeLock'
import PhotoCompareTask from './PhotoCompareTask'
import ObjectDetectTask from './ObjectDetectTask'

const pad = (n: number) => String(n).padStart(2, '0')

/** 长按紧急关闭所需时长（毫秒） */
const HOLD_MS = 5000

export default function RingingScreen() {
  const router = useRouter()
  const params = useSearchParams()
  const isTest = params.get('test') === '1'

  const [alarm, setAlarm] = useState<Alarm | null | undefined>(undefined) // undefined=加载中
  // 初始用默认设置（SSR/水合一致），挂载后再读取本机设置
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const [now, setNow] = useState(() => new Date())
  const [phase, setPhase] = useState<'task' | 'success'>('task')
  const [taskMode, setTaskMode] = useState<TaskMode | null>(null)
  const [holdPct, setHoldPct] = useState(0) // 长按进度 0~1
  const holdRef = useRef<number | null>(null)

  // —— 载入设置与闹钟并开始响铃 ——
  useEffect(() => {
    setSettings(storage.getSettings())
    const aid = params.get('aid')
    const found = storage.getAlarms().find((a) => a.id === aid) ?? null
    setAlarm(found)
    if (found) {
      setTaskMode(found.taskMode)
      alarmSound.start(found.ringtone, found.volume)
    }
    // 尝试全屏（部分浏览器要求用户手势，失败静默）
    document.documentElement.requestFullscreen?.().catch(() => {})
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => {
      window.clearInterval(t)
      alarmSound.stop()
    }
  }, [params])

  // 响铃期间保持屏幕常亮
  useWakeLock(true)

  const goHome = useCallback(() => {
    alarmSound.stop()
    router.push('/')
  }, [router])

  /** 任务完成：停止铃声，展示成功页 */
  const succeed = useCallback(() => {
    alarmSound.stop()
    setPhase('success')
  }, [])

  // —— 长按紧急关闭 ——
  const startHold = () => {
    if (holdRef.current !== null) return
    const start = performance.now()
    const step = (t: number) => {
      const pct = Math.min(1, (t - start) / HOLD_MS)
      setHoldPct(pct)
      if (pct >= 1) {
        holdRef.current = null
        goHome()
        return
      }
      holdRef.current = requestAnimationFrame(step)
    }
    holdRef.current = requestAnimationFrame(step)
  }
  const cancelHold = () => {
    if (holdRef.current !== null) {
      cancelAnimationFrame(holdRef.current)
      holdRef.current = null
    }
    setHoldPct(0)
  }
  // 卸载时清理 rAF
  useEffect(
    () => () => {
      if (holdRef.current !== null) cancelAnimationFrame(holdRef.current)
    },
    []
  )

  // —— 加载中 ——
  if (alarm === undefined) {
    return (
      <div className="ring-page center">
        <div className="ring-loader" />
        <p className="muted">闹钟响起…</p>
      </div>
    )
  }

  // —— 找不到闹钟（数据被清空/链接失效） ——
  if (alarm === null) {
    return (
      <div className="ring-page center">
        <div className="ring-empty">
          <div className="success-icon">🔕</div>
          <h1>闹钟数据不存在或已被删除</h1>
          <button className="btn btn-primary btn-lg" onClick={goHome}>
            返回首页
          </button>
        </div>
      </div>
    )
  }

  // —— 任务完成成功页 ——
  if (phase === 'success') {
    return (
      <div className="ring-page center success">
        <div className="success-card">
          <div className="success-check">✓</div>
          <h1>任务完成</h1>
          <p className="muted">闹钟已关闭，恭喜完成打卡！</p>
          <p className="success-time mono">
            {pad(now.getHours())}:{pad(now.getMinutes())}
          </p>
          {isTest && <p className="muted small">（试响模式）</p>}
          <button className="btn btn-primary btn-lg btn-block" onClick={goHome}>
            回到首页
          </button>
        </div>
      </div>
    )
  }

  // —— 任务页 ——
  return (
    <div className="ring-page">
      <header className="ring-head">
        <div className="alarm-emoji">⏰</div>
        <div className="ring-time mono">
          {pad(now.getHours())}:{pad(now.getMinutes())}
        </div>
        <div className="ring-label">
          {isTest ? '🧪 试响模式 · ' : ''}
          {alarm.label || '起床啦！'}
        </div>
      </header>

      {/* 按闹钟配置渲染任务；参考照片缺失时可临时切换到物体识别 */}
      {taskMode === 'photo' ? (
        <PhotoCompareTask
          alarm={alarm}
          settings={settings}
          onSuccess={succeed}
          onSwitchToObject={() => setTaskMode('object')}
        />
      ) : (
        <ObjectDetectTask settings={settings} onSuccess={succeed} />
      )}

      <footer className="ring-foot">
        <button
          className="hold-btn"
          onPointerDown={startHold}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onPointerCancel={cancelHold}
          onContextMenu={(e) => e.preventDefault()}
        >
          <span className="hold-fill" style={{ width: `${holdPct * 100}%` }} />
          <span className="hold-text">紧急关闭 · 长按 5 秒（放弃本次任务）</span>
        </button>
      </footer>
    </div>
  )
}
