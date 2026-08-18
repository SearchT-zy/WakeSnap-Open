import { Suspense } from 'react'
import RingingScreen from '@/components/RingingScreen'

/**
 * 响铃页。useSearchParams 需要 Suspense 包裹（Next.js 静态渲染要求）。
 */
export default function RingPage() {
  return (
    <Suspense fallback={<div className="ring-page center">闹钟响起…</div>}>
      <RingingScreen />
    </Suspense>
  )
}
