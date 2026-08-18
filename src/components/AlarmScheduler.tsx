'use client'

/**
 * 全局闹钟调度器（挂在根 layout，所有页面生效，不渲染任何 UI）：
 * 1. 每秒检查 localStorage 中的闹钟是否到点（页面必须前台运行——
 *    这正是 PWA 闹钟的漏响风险来源，风险提示见首页显著位置）
 * 2. 到点 → 写入防重复标记 → 跳转 /ring 响铃页
 * 3. 首次用户交互时解锁 WebAudio（浏览器自动播放策略要求）
 * 4. 设置开启"屏幕常亮"时申请 WakeLock
 */
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { storage } from '@/lib/storage'
import { dayEnabled, firedKey, nowHHMM } from '@/lib/alarmEngine'
import { alarmSound } from '@/lib/audio'
import { useWakeLock } from '@/hooks/useWakeLock'

export default function AlarmScheduler() {
  const router = useRouter()
  const pathname = usePathname()

  // 屏幕常亮（设置页可开关）
  const [keepAwake, setKeepAwake] = useState(false)
  useEffect(() => {
    setKeepAwake(storage.getSettings().keepScreenOn)
  }, [])
  useWakeLock(keepAwake)

  useEffect(() => {
    // —— 音频解锁：首次任意交互即预热 AudioContext（幂等） ——
    const unlock = () => alarmSound.unlock()
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })

    // —— 每秒滴答：比对 HH:MM + 星期 ——
    const tick = () => {
      if (pathname?.startsWith('/ring')) return // 响铃页自身不重复触发
      const now = new Date()
      const hhmm = nowHHMM(now)
      for (const alarm of storage.getAlarms()) {
        if (!alarm.enabled || alarm.time !== hhmm) continue
        if (!dayEnabled(alarm, now)) continue
        const key = firedKey(alarm, now)
        if (storage.hasFired(key)) continue // 本分钟已触发过
        storage.markFired(key)
        router.push(`/ring?aid=${alarm.id}&ts=${now.getTime()}`)
        break
      }
    }
    const timer = window.setInterval(tick, 1000)
    tick()

    return () => {
      window.clearInterval(timer)
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [pathname, router])

  return null
}
