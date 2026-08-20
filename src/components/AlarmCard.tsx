'use client'

/** 首页闹钟条目：时间 / 重复星期 / 任务模式 / 试响 / 开关 / 点击编辑 */
import Link from 'next/link'
import type { Alarm } from '@/lib/types'
import { describeDays } from '@/lib/alarmEngine'

interface Props {
  alarm: Alarm
  onToggle: (id: string, enabled: boolean) => void
  onEdit: (alarm: Alarm) => void
}

/** 任务模式显示名与徽标配色 */
const MODE_LABEL: Record<Alarm['taskMode'], string> = {
  photo: '📷 拍照打卡',
  object: '🎯 物体识别',
}
const MODE_BADGE: Record<Alarm['taskMode'], string> = {
  photo: 'badge badge-photo',
  object: 'badge badge-object',
}

export default function AlarmCard({ alarm, onToggle, onEdit }: Props) {
  return (
    <div className={`alarm-item ${alarm.enabled ? '' : 'off'}`}>
      {/* 左侧主体：点击进入编辑 */}
      <button
        className="alarm-main"
        onClick={() => onEdit(alarm)}
        aria-label={`编辑 ${alarm.time} 闹钟`}
      >
        <div className="alarm-time mono">{alarm.time}</div>
        <div className="alarm-meta">
          <span className={MODE_BADGE[alarm.taskMode]}>{MODE_LABEL[alarm.taskMode]}</span>
          <span>{describeDays(alarm.days)}</span>
          {alarm.label && <span className="alarm-label">📝 {alarm.label}</span>}
        </div>
      </button>

      <div className="alarm-ops">
        {/* 试响：完整走一遍响铃+任务流程，方便预演 */}
        <Link className="btn btn-ghost btn-sm" href={`/ring?aid=${alarm.id}&test=1`}>
          试响
        </Link>
        {/* 启用开关 */}
        <button
          className={`switch ${alarm.enabled ? 'on' : ''}`}
          role="switch"
          aria-checked={alarm.enabled}
          aria-label={`${alarm.time} 闹钟开关`}
          onClick={() => onToggle(alarm.id, !alarm.enabled)}
        >
          <span className="switch-dot" />
        </button>
      </div>
    </div>
  )
}
