import type { Metadata, Viewport } from 'next'
import './globals.css'
import AlarmScheduler from '@/components/AlarmScheduler'

/** 站点元数据（PWA manifest / iOS 添加到主屏） */
export const metadata: Metadata = {
  title: { default: 'WakeSnap · AI 防赖床闹钟', template: '%s · WakeSnap' },
  description:
    '纯前端 PWA 闹钟：拍照打卡或本地 AI 物体识别完成任务才能关闹铃。图像全程在本机处理，绝不上传。',
  applicationName: 'WakeSnap',
  manifest: '/manifest.json',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'WakeSnap' },
  icons: { icon: '/icons/icon-192.png', apple: '/apple-touch-icon.png' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#0b1020',
}

/** 根布局：所有页面都会挂载全局闹钟调度器（计时/到点跳转/音频解锁） */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        {children}
        <AlarmScheduler />
      </body>
    </html>
  )
}
