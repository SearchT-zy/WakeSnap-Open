'use client'

/**
 * 闹钟编辑弹层（新增/编辑共用）：
 * 时间、重复星期（周一~周日勾选，不勾=每天）、任务模式（拍照打卡需管理参考照片）、
 * 铃声（可试听）、音量、备注、删除。全部数据即时写入 localStorage。
 */
import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import type { Alarm, RefPhoto, TaskMode } from '@/lib/types'
import { DAY_NAMES } from '@/lib/constants'
import { newAlarmId } from '@/lib/alarmEngine'
import { storage } from '@/lib/storage'
import { RINGTONES, alarmSound } from '@/lib/audio'
import { useCamera } from '@/hooks/useCamera'
import { captureToDataUrl } from '@/lib/imageCompare'

interface Props {
  /** null = 新增闹钟 */
  alarm: Alarm | null
  onClose: () => void
  /** 保存或删除成功后回调（携带最新列表），父组件刷新并关闭弹层 */
  onDone: (list: Alarm[]) => void
}

export default function AlarmEditor({ alarm, onClose, onDone }: Props) {
  const isNew = alarm === null

  // 表单草稿（新增时用全局默认铃声/音量初始化）
  const [draft, setDraft] = useState<Alarm>(() => {
    const defaults = storage.getSettings()
    return (
      alarm ?? {
        id: newAlarmId(),
        time: '07:00',
        days: [1, 2, 3, 4, 5],
        enabled: true,
        taskMode: 'photo',
        label: '',
        ringtone: defaults.ringtone,
        volume: defaults.volume,
        createdAt: Date.now(),
      }
    )
  })
  const [refPhoto, setRefPhoto] = useState<RefPhoto | null>(null)
  const [refCamOpen, setRefCamOpen] = useState(false)
  const [warn, setWarn] = useState('')
  const cam = useCamera('environment')

  // 载入已有参考照片；关闭弹层时停止试听
  useEffect(() => {
    setRefPhoto(storage.getRefPhoto(draft.id))
  }, [draft.id])
  useEffect(() => () => alarmSound.stop(), [])

  // 参考相机随取景框开合启停（video 先挂载，start() 才能绑定画面）
  useEffect(() => {
    if (refCamOpen) {
      void cam.start()
    } else {
      cam.stop()
    }
  }, [refCamOpen, cam.start, cam.stop])

  const update = (patch: Partial<Alarm>) => setDraft((d) => ({ ...d, ...patch }))

  /** 勾选/取消某个星期 */
  const toggleDay = (day: number) => {
    setDraft((d) => {
      const days = d.days.includes(day)
        ? d.days.filter((x) => x !== day)
        : [...d.days, day].sort((a, b) => a - b)
      return { ...d, days }
    })
  }

  /** 拍摄参考照片并保存 */
  const shootRef = () => {
    const v = cam.videoRef.current
    if (!v) return
    if (cam.state !== 'ready') {
      setWarn('相机还没准备好，稍等片刻再拍')
      return
    }
    const dataUrl = captureToDataUrl(v, 480, 0.72)
    if (!dataUrl) {
      setWarn('拍摄失败，请稍候重试')
      return
    }
    const photo: RefPhoto = { dataUrl, facing: cam.facing, createdAt: Date.now() }
    if (!storage.saveRefPhoto(draft.id, photo)) {
      setWarn('浏览器存储空间不足，无法保存参考照片（可清理其他站点数据后重试）')
      return
    }
    setRefPhoto(photo)
    setRefCamOpen(false) // 触发 useEffect 自动释放相机
    setWarn('')
  }

  /** 保存闹钟 */
  const save = () => {
    if (!draft.time) {
      setWarn('请设置闹钟时间')
      return
    }
    if (draft.taskMode === 'photo' && !refPhoto) {
      const ok = window.confirm(
        '尚未拍摄参考照片：响铃时将引导补拍，或临时改用「物体识别」完成任务。仍要保存吗？'
      )
      if (!ok) return
    }
    const list = isNew
      ? [...storage.getAlarms(), draft]
      : storage.getAlarms().map((a) => (a.id === draft.id ? draft : a))
    storage.saveAlarms(list)
    alarmSound.stop()
    onDone(list)
  }

  /** 删除闹钟（连同参考照片） */
  const remove = () => {
    if (isNew) {
      onClose()
      return
    }
    if (!window.confirm('确定删除该闹钟（含参考照片）？')) return
    storage.clearRefPhoto(draft.id)
    onDone(storage.getAlarms().filter((a) => a.id !== draft.id))
  }

  return (
    <div className="modal-mask" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-sheet" role="dialog" aria-modal="true" aria-label={isNew ? '新增闹钟' : '编辑闹钟'}>
        <div className="modal-handle" />
        <div className="modal-head">
          <h3>{isNew ? '＋ 新增闹钟' : '✎ 编辑闹钟'}</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            关闭
          </button>
        </div>

        {/* 时间 */}
        <div className="form-section">
          <div className="section-head">
            <span className="ico">🕐</span>
            <span>时间</span>
          </div>
          <input
            type="time"
            className="time-input"
            value={draft.time}
            onChange={(e) => update({ time: e.target.value })}
          />
        </div>

        {/* 重复星期 */}
        <div className="form-section">
          <div className="section-head">
            <span className="ico">📅</span>
            <span>重复</span>
            <span className="muted small">（不勾选 = 每天）</span>
          </div>
          <div className="chip-row">
            {DAY_NAMES.map((name, day) => (
              <button
                key={day}
                className={`chip ${draft.days.includes(day) ? 'chip-on' : ''}`}
                onClick={() => toggleDay(day)}
              >
                {name.replace('周', '')}
              </button>
            ))}
          </div>
        </div>

        {/* 任务模式 */}
        <div className="form-section">
          <div className="section-head">
            <span className="ico">🎯</span>
            <span>关闭闹铃需要完成的任务</span>
          </div>
          <div className="mode-row">
            <button
              className={`mode-card ${draft.taskMode === 'photo' ? 'on' : ''}`}
              onClick={() => update({ taskMode: 'photo' as TaskMode })}
            >
              <b>📷 拍照打卡</b>
              <i>拍一张与参考照片相似的画面</i>
            </button>
            <button
              className={`mode-card ${draft.taskMode === 'object' ? 'on' : ''}`}
              onClick={() => {
                update({ taskMode: 'object' as TaskMode })
                setRefCamOpen(false) // 关闭可能仍开着的参考相机
              }}
            >
              <b>🎯 物体识别</b>
              <i>随机指定物品，AI 认可才算完成</i>
            </button>
          </div>
        </div>

        {/* 拍照打卡：参考照片管理 */}
        {draft.taskMode === 'photo' && (
          <div className="form-section">
            <div className="section-head">
              <span className="ico">📸</span>
              <span>参考照片</span>
              <span className="muted small">（仅保存在本机浏览器）</span>
            </div>
            {refCamOpen ? (
              <div className="ref-cam">
                <video ref={cam.videoRef} playsInline muted autoPlay className="task-video" />
                <div className="cam-ops">
                  <button className="btn btn-ghost" onClick={cam.switchFacing}>
                    🔄 翻转
                  </button>
                  <button className="btn btn-primary" onClick={shootRef}>
                    📸 拍摄
                  </button>
                  <button className="btn btn-ghost" onClick={() => setRefCamOpen(false)}>
                    取消
                  </button>
                </div>
                {cam.state === 'starting' && <p className="muted small center-text">正在打开相机…</p>}
                {cam.state === 'error' && <p className="danger-text small">{cam.error}</p>}
              </div>
            ) : refPhoto ? (
              <div className="ref-box">
                {/* 参考照片以 dataURL 形式存于本机 localStorage，直接 img 展示 */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={refPhoto.dataUrl} alt="参考照片" />
                <div className="cam-ops">
                  <button className="btn btn-ghost" onClick={() => setRefCamOpen(true)}>
                    重拍
                  </button>
                  <button
                    className="btn btn-danger"
                    onClick={() => {
                      storage.clearRefPhoto(draft.id)
                      setRefPhoto(null)
                    }}
                  >
                    删除照片
                  </button>
                </div>
              </div>
            ) : (
              <button className="btn btn-block" onClick={() => setRefCamOpen(true)}>
                📷 拍摄卧室参考照片
              </button>
            )}
            <p className="muted small">
              建议站在床边常拍的固定位置拍摄（如房门口/床头角度），闹钟响起时拍相近角度最容易通过。
            </p>
          </div>
        )}

        {/* 铃声（选中即试听） */}
        <div className="form-section">
          <div className="section-head">
            <span className="ico">🔔</span>
            <span>铃声</span>
            <span className="muted small">（选中即试听）</span>
          </div>
          <div className="chip-row">
            {RINGTONES.map((r) => (
              <button
                key={r.id}
                className={`chip ${draft.ringtone === r.id ? 'chip-on' : ''}`}
                title={r.desc}
                onClick={() => {
                  update({ ringtone: r.id })
                  alarmSound.start(r.id, draft.volume)
                }}
              >
                {r.name}
              </button>
            ))}
          </div>
        </div>

        {/* 音量 */}
        <div className="form-section">
          <div className="section-head">
            <span className="ico">🔊</span>
            <span>音量 {Math.round(draft.volume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(draft.volume * 100)}
            className="slider"
            style={{ '--val': `${Math.round(draft.volume * 100)}%` } as CSSProperties}
            onChange={(e) => {
              const v = Number(e.target.value) / 100
              update({ volume: v })
              alarmSound.start(draft.ringtone, v)
            }}
          />
        </div>

        {/* 备注 */}
        <div className="form-section">
          <div className="section-head">
            <span className="ico">📝</span>
            <span>备注</span>
            <span className="muted small">（可选，如"起床上班"）</span>
          </div>
          <input
            type="text"
            className="text-input"
            maxLength={20}
            value={draft.label}
            onChange={(e) => update({ label: e.target.value })}
          />
        </div>

        {warn && <p className="danger-text small">{warn}</p>}

        <div className="modal-foot">
          {!isNew && (
            <button className="btn btn-danger" onClick={remove}>
              删除
            </button>
          )}
          <button className="btn btn-primary btn-lg" onClick={save}>
            保存
          </button>
        </div>
      </div>
    </div>
  )
}
