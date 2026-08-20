'use client'

/**
 * 摄像头 Hook：封装 getUserMedia 生命周期（启动/停止/前后切换/错误文案/卸载释放）。
 * 注意：浏览器仅在"安全上下文"（HTTPS 或 localhost）允许使用摄像头，
 * 局域网 HTTP 访问会被直接拒绝（见 README 部署说明）。
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CameraFacing } from '@/lib/types'

export type CameraState = 'idle' | 'starting' | 'ready' | 'error'

/** 把各种异常翻译成用户能看懂的提示 */
function describeError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError')
    return '摄像头权限被拒绝。请在浏览器设置中允许本站点使用摄像头后重试。'
  if (name === 'NotFoundError' || name === 'OverconstrainedError')
    return '未找到可用的摄像头设备。'
  if (typeof window !== 'undefined' && !window.isSecureContext)
    return '当前页面不是 HTTPS / localhost，浏览器禁止使用摄像头。'
  return '摄像头启动失败，请重试。'
}

export function useCamera(initialFacing: CameraFacing = 'environment') {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [facing, setFacing] = useState<CameraFacing>(initialFacing)
  const [state, setState] = useState<CameraState>('idle')
  const [error, setError] = useState('')

  /** 停止并释放摄像头 */
  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  /** 启动摄像头（可指定朝向；重复调用会先释放旧流） */
  const start = useCallback(
    async (want?: CameraFacing) => {
      const f = want ?? facing
      stop()
      setState('starting')
      setError('')
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('no-camera-api')
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: f },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        })
        streamRef.current = stream
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          await videoRef.current.play()
        }
        setState('ready')
      } catch (e) {
        setState('error')
        setError(
          e instanceof Error && e.message === 'no-camera-api'
            ? '当前浏览器不支持摄像头调用。'
            : describeError(e)
        )
      }
    },
    [facing, stop]
  )

  /** 前后摄像头切换 */
  const switchFacing = useCallback(() => {
    const next: CameraFacing = facing === 'user' ? 'environment' : 'user'
    setFacing(next)
    void start(next)
  }, [facing, start])

  // 组件卸载时释放摄像头
  useEffect(() => () => stop(), [stop])

  // 兜底绑定：若 start() 时 video 尚未挂载（流先就绪、video 后渲染的场景，
  // 例如先加载参考照片再渲染取景框），在流就绪后补绑一次，避免黑屏。
  useEffect(() => {
    const v = videoRef.current
    if (state === 'ready' && v && streamRef.current && v.srcObject !== streamRef.current) {
      v.srcObject = streamRef.current
      void v.play()
    }
  }, [state])

  return { videoRef, facing, state, error, start, stop, switchFacing }
}
