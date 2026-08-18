'use client'

/**
 * 首页：时钟 + 下一个闹钟倒计时 + 闹钟列表管理（新增/编辑/开关/试响）+ 风险提示。
 */
import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { Alarm } from '@/lib/types'
import { storage } from '@/lib/storage'
import { formatCountdown, nextTriggerAll, describeWhen } from '@/lib/alarmEngine'
import AlarmCard from '@/components/AlarmCard'
import AlarmEditor from '@/components/AlarmEditor'
import RiskNotice from '@/components/RiskNotice'

const pad = (n: number) => String(n).padStart(2, '0')

export default function HomePage() {
  const [alarms, setAlarms] = useState<Alarm[]>([])
  const [now, setNow] = useState<Date | null>(null) // null=SSR 占位，避免水合不一致
  /** undefined=编辑器关闭；null=新增；Alarm=编辑 */
  const [editing, setEditing] = useState<Alarm | null | undefined>(undefined)

  useEffect(() => {
    setAlarms(storage.getAlarms())
    setNow(new Date())
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [])

  const next = now ? nextTriggerAll(alarms) : null

  /** 开关某个闹钟 */
  const handleToggle = (id: string, enabled: boolean) => {
    const list = storage.getAlarms().map((a) => (a.id === id ? { ...a, enabled } : a))
    storage.saveAlarms(list)
    setAlarms([...list].sort((a, b) => a.time.localeCompare(b.time)))
  }

  return (
    <main className="page container">
      <header className="topbar">
        <h1>⏰ WakeSnap</h1>
        <Link className="btn btn-ghost btn-sm" href="/settings">
          ⚙️ 设置
        </Link>
      </header>

      {/* 显著风险提示（项目硬性要求，逐字展示） */}
      <RiskNotice />

      {/* 时钟 + 下一次闹钟 */}
      <section className="clock card">
        <div className="clock-time mono">
          {now ? `${pad(now.getHours())}:${pad(now.getMinutes())}` : '--:--'}
        </div>
        <div className="clock-next">
          {next && now ? (
            <>
              下次闹钟 <b className="mono">{next.alarm.time}</b>（{describeWhen(next.ts, now)}）· 还有{' '}
              {formatCountdown(next.ts - now.getTime())}
            </>
          ) : (
            <span className="muted">没有启用中的闹钟，点击下方新增</span>
          )}
        </div>
      </section>

      {/* 闹钟列表 */}
      <section className="alarm-list">
        {alarms.length === 0 && <p className="muted center-text">还没有闹钟</p>}
        {alarms.map((a) => (
          <AlarmCard key={a.id} alarm={a} onToggle={handleToggle} onEdit={setEditing} />
        ))}
      </section>

      <button className="btn btn-primary btn-lg btn-block" onClick={() => setEditing(null)}>
        ＋ 新增闹钟
      </button>

      <p className="muted small keep-tip">
        提示：PWA 网页闹钟只在页面处于前台时才能响铃，睡觉时请保持本页面在前台并插好电源。
      </p>

      {/* 编辑弹层（新增/编辑共用） */}
      {editing !== undefined && (
        <AlarmEditor
          alarm={editing}
          onClose={() => setEditing(undefined)}
          onDone={(list) => {
            setAlarms([...list].sort((a, b) => a.time.localeCompare(b.time)))
            setEditing(undefined)
          }}
        />
      )}
    </main>
  )
}
