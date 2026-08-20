'use client'

/**
 * 设置页：全局灵敏度 / 铃声与音量（含试听）/ 防作弊开关 / 屏幕常亮 /
 * 目标物体一览 / 风险提示 / 数据管理 / 关于。
 */
import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { CSSProperties } from 'react'
import type { Settings } from '@/lib/types'
import { storage } from '@/lib/storage'
import { RINGTONES, alarmSound } from '@/lib/audio'
import { DEFAULT_SETTINGS, objectThreshold, photoThreshold, TARGET_OBJECTS } from '@/lib/constants'
import RiskNotice from '@/components/RiskNotice'

/** 给滑块注入进度填充比例（自定义属性 --val，配合 CSS 渐变轨道） */
const sliderStyle = (val: number): CSSProperties => ({ '--val': `${val}%` } as CSSProperties)

export default function SettingsPage() {
  const [s, setS] = useState<Settings | null>(null)
  const [previewing, setPreviewing] = useState(false)
  const [cleared, setCleared] = useState(false)

  useEffect(() => {
    setS(storage.getSettings())
  }, [])
  // 离开页面时停止试听（注意：hook 必须在所有条件 return 之前）
  useEffect(() => () => alarmSound.stop(), [])

  if (!s) {
    return (
      <main className="page container">
        <div className="center">
          <span className="spinner" />
          <p className="muted">加载中…</p>
        </div>
      </main>
    )
  }

  const update = (patch: Partial<Settings>) => {
    const next = { ...s, ...patch }
    setS(next)
    storage.saveSettings(next)
  }

  /** 试听铃声（再点一次停止） */
  const togglePreview = () => {
    if (previewing) {
      alarmSound.stop()
      setPreviewing(false)
    } else {
      alarmSound.start(s.ringtone, s.volume)
      setPreviewing(true)
    }
  }

  /** 清空全部本地数据 */
  const clearAll = () => {
    if (!window.confirm('将删除全部闹钟、参考照片与设置（不可恢复），确定？')) return
    storage.clearAll()
    setS({ ...DEFAULT_SETTINGS })
    setCleared(true)
  }

  return (
    <main className="page container">
      <header className="topbar">
        <h1 className="logo">⚙️ 设置</h1>
        <Link className="btn btn-ghost btn-sm" href="/">
          ← 返回
        </Link>
      </header>

      {/* 识别灵敏度 */}
      <section className="card">
        <h2 className="card-title">
          <span className="ico">🎚️</span>识别灵敏度
        </h2>
        <label className="field">
          <span>
            拍照比对灵敏度：<b className="mono">{s.photoSensitivity}</b>（需相似度 ≥{' '}
            {Math.round(photoThreshold(s.photoSensitivity) * 100)}%）
          </span>
          <input
            className="slider"
            type="range"
            min={0}
            max={100}
            value={s.photoSensitivity}
            style={sliderStyle(s.photoSensitivity)}
            onChange={(e) => update({ photoSensitivity: Number(e.target.value) })}
          />
        </label>
        <label className="field">
          <span>
            物体识别灵敏度：<b className="mono">{s.objectSensitivity}</b>（需置信度 ≥{' '}
            {Math.round(objectThreshold(s.objectSensitivity) * 100)}%）
          </span>
          <input
            className="slider"
            type="range"
            min={0}
            max={100}
            value={s.objectSensitivity}
            style={sliderStyle(s.objectSensitivity)}
            onChange={(e) => update({ objectSensitivity: Number(e.target.value) })}
          />
        </label>
        <p className="muted small">
          数值越高要求越严格：更防赖床，但可能反复失败；数值越低越容易通过。
        </p>
      </section>

      {/* 铃声与音量 */}
      <section className="card">
        <h2 className="card-title">
          <span className="ico">🔔</span>铃声与音量
        </h2>
        <div className="field">
          <span>默认铃声（新闹钟的初始值；已存闹钟可在编辑里单独设置）</span>
          <div className="chip-row">
            {RINGTONES.map((r) => (
              <button
                key={r.id}
                className={`chip ${s.ringtone === r.id ? 'chip-on' : ''}`}
                title={r.desc}
                onClick={() => {
                  update({ ringtone: r.id })
                  if (previewing) alarmSound.start(r.id, s.volume)
                }}
              >
                {r.name}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span>
            默认音量：<b className="mono">{Math.round(s.volume * 100)}%</b>
          </span>
          <input
            className="slider"
            type="range"
            min={0}
            max={100}
            value={Math.round(s.volume * 100)}
            style={sliderStyle(Math.round(s.volume * 100))}
            onChange={(e) => {
              const v = Number(e.target.value) / 100
              update({ volume: v })
              if (previewing) alarmSound.start(s.ringtone, v)
            }}
          />
        </label>
        <button className={`btn ${previewing ? 'btn-danger' : 'btn-ghost'}`} onClick={togglePreview}>
          {previewing ? '⏹ 停止试听' : '▶ 试听铃声'}
        </button>
      </section>

      {/* 防作弊与体验 */}
      <section className="card">
        <h2 className="card-title">
          <span className="ico">🛡️</span>防作弊与体验
        </h2>
        <div className="switch-row">
          <span>屏幕反光检测（拦截拿另一台手机对镜头作弊，基础版）</span>
          <button
            className={`switch ${s.antiCheat ? 'on' : ''}`}
            role="switch"
            aria-checked={s.antiCheat}
            aria-label="屏幕反光检测开关"
            onClick={() => update({ antiCheat: !s.antiCheat })}
          >
            <span className="switch-dot" />
          </button>
        </div>
        <div className="switch-row">
          <span>页面保持屏幕常亮（提高响铃可靠性，但耗电）</span>
          <button
            className={`switch ${s.keepScreenOn ? 'on' : ''}`}
            role="switch"
            aria-checked={s.keepScreenOn}
            aria-label="屏幕常亮开关"
            onClick={() => update({ keepScreenOn: !s.keepScreenOn })}
          >
            <span className="switch-dot" />
          </button>
        </div>
      </section>

      {/* 目标物体一览 */}
      <section className="card">
        <h2 className="card-title">
          <span className="ico">🎯</span>目标物体一览（物体识别模式）
        </h2>
        <ul className="target-list">
          {TARGET_OBJECTS.map((t) => (
            <li key={t.key} className={t.labels.length ? '' : 'disabled'}>
              <span className="target-name">
                <span className={`dot ${t.labels.length ? 'dot-ok' : 'dot-off'}`} />
                {t.emoji} {t.name}
              </span>
              <span className="muted small">{t.note ?? (t.labels.length ? '可识别' : '')}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* 风险提示（详细版） */}
      <section className="card">
        <h2 className="card-title">
          <span className="ico">⚠️</span>风险提示（务必阅读）
        </h2>
        <RiskNotice detailed />
      </section>

      {/* 数据管理 */}
      <section className="card danger-card">
        <h2 className="card-title">
          <span className="ico">🗄️</span>数据管理
        </h2>
        <p className="muted small">
          全部数据（闹钟、参考照片、设置）仅保存在本机浏览器 localStorage，服务器不存储任何内容。
        </p>
        <button className="btn btn-danger" onClick={clearAll}>
          🗑 清空全部本地数据
        </button>
        {cleared && <p className="ok-text small">已清空。当前页面已恢复默认设置。</p>}
      </section>

      <footer className="about muted small">
        <p>⏰ WakeSnap-Open · v1.0.0 · MIT 开源协议</p>
        <p>
          本开源版本为 PWA 演示；商业增强版（原生 App、可靠后台响铃等）见 README 中的链接说明。
        </p>
      </footer>
    </main>
  )
}
