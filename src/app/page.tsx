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
const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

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
        <h1 className="logo">⏰ WakeSnap</h1>
        <Link className="btn btn-ghost btn-sm" href="/settings">
          ⚙️ 设置
        </Link>
      </header>

      {/* 显著风险提示（项目硬性要求，逐字展示） */}
      <RiskNotice />

      {/* 时钟 + 下一次闹钟 */}
      <section className="card hero-card">
        <div className="hero-date">
          {now ? (
            <>
              <span className="date-pill">{`${now.getMonth() + 1}月${now.getDate()}日`}</span>
              <span className="date-pill">{WEEK[now.getDay()]}</span>
            </>
          ) : (
            <span className="date-pill">--</span>
          )}
        </div>
        <div className="hero-clock mono">
          <span className="hero-time">
            {now ? `${pad(now.getHours())}:${pad(now.getMinutes())}` : '--:--'}
          </span>
          {now && <span className="hero-secs">:{pad(now.getSeconds())}</span>}
        </div>
        <div className="next-pill">
          {next && now ? (
            <>
              <span className="next-label">⏰ 下次闹钟</span>
              <b className="mono">{next.alarm.time}</b>
              <span>{describeWhen(next.ts, now)}</span>
              <span className="next-countdown">{formatCountdown(next.ts - now.getTime())}</span>
            </>
          ) : (
            <span className="muted">还没有启用的闹钟，点击下方新增</span>
          )}
        </div>
      </section>

      {/* 闹钟列表 */}
      <section className="alarm-list">
        {alarms.length > 0 && (
          <div className="list-head">
            <span>我的闹钟</span>
            <span className="muted small">{alarms.length} 个</span>
          </div>
        )}
        {alarms.length === 0 && (
          <div className="empty-state">
            <span className="empty-emoji">🛏️</span>
            <p>
              还没有闹钟
              <br />
              点击下方「新增闹钟」，用拍照打卡或物体识别开启清醒的一天
            </p>
          </div>
        )}
        {alarms.map((a) => (
          <AlarmCard key={a.id} alarm={a} onToggle={handleToggle} onEdit={setEditing} />
        ))}
      </section>

      <button className="btn btn-primary btn-lg btn-block" onClick={() => setEditing(null)}>
        ＋ 新增闹钟
      </button>

      <p className="muted small keep-tip">
        💡 提示：PWA 网页闹钟只在页面处于前台时才能响铃，睡觉时请保持本页面在前台并插好电源。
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
