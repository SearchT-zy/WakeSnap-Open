'use client'

/**
 * 屏幕常亮 Hook：申请 WakeLock，页面重新可见时自动重新申请。
 * 不支持 WakeLock 的浏览器（如 iOS Safari）静默跳过。
 */
import { useEffect } from 'react'

/** TS 内置 lib 暂无 WakeLock 类型，做最小结构声明 */
interface WakeLockSentinelLike {
  release: () => Promise<void>
}
type NavigatorWithWakeLock = Navigator & {
  wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> }
}

export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof window === 'undefined') return
    const nav = navigator as NavigatorWithWakeLock
    if (!nav.wakeLock) return

    let lock: WakeLockSentinelLike | null = null
    let cancelled = false

    const request = async () => {
      try {
        // 仅在页面可见时申请（后台时申请必然失败）
        if (!cancelled && document.visibilityState === 'visible') {
          lock = await nav.wakeLock!.request('screen')
        }
      } catch {
        /* 系统拒绝（如电量过低），忽略 */
      }
    }
    void request()

    // 从后台切回前台时，WakeLock 会被系统释放，需要重新申请
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request()
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      try {
        void lock?.release()
      } catch {
        /* 忽略 */
      }
    }
  }, [active])
}
