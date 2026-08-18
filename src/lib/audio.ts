/**
 * WebAudio 铃声合成器（不打包任何音频文件，全部实时合成）。
 * - 用 lookahead 调度循环播放小节，直到 stop()
 * - 移动端附带 Vibration 震动循环
 * - 浏览器自动播放策略要求"先有用户交互"：首次 pointerdown/keydown 时
 *   调用 unlock() 预热 AudioContext（AlarmScheduler 中已挂全局监听）
 */
import type { RingtoneId } from './types'

/** 可选铃声列表（设置页 / 编辑器展示用） */
export const RINGTONES: { id: RingtoneId; name: string; desc: string }[] = [
  { id: 'sharp', name: '刺耳急促', desc: '高频方波双音交替，最经典的闹钟音' },
  { id: 'siren', name: '警报扫频', desc: '锯齿波上下扫频，类似警报器' },
  { id: 'rise', name: '音阶爬升', desc: '音阶一路走高，越听越清醒' },
  { id: 'pulse', name: '低频脉冲', desc: '低频脉冲叠加高频滴答' },
]

/** 单个音符：freq → freqEnd(可选滑音)；start 为相对小节起点的秒数 */
interface Note {
  freq: number
  freqEnd?: number
  start: number
  dur: number
  type: OscillatorType
  gain?: number
}

/** 每种铃声一个循环小节的音符编排 */
const PATTERNS: Record<RingtoneId, { bar: number; notes: Note[] }> = {
  // 刺耳急促：0.96s 小节内 6 声方波
  sharp: {
    bar: 0.96,
    notes: [
      { freq: 950, start: 0.0, dur: 0.12, type: 'square' },
      { freq: 1250, start: 0.14, dur: 0.12, type: 'square' },
      { freq: 950, start: 0.28, dur: 0.12, type: 'square' },
      { freq: 1250, start: 0.42, dur: 0.12, type: 'square' },
      { freq: 950, start: 0.56, dur: 0.12, type: 'square' },
      { freq: 1250, start: 0.7, dur: 0.12, type: 'square' },
    ],
  },
  // 警报扫频：两段 500→1400Hz 上扫
  siren: {
    bar: 1.2,
    notes: [
      { freq: 500, freqEnd: 1400, start: 0, dur: 0.55, type: 'sawtooth' },
      { freq: 500, freqEnd: 1400, start: 0.6, dur: 0.55, type: 'sawtooth' },
    ],
  },
  // 音阶爬升
  rise: {
    bar: 1.28,
    notes: [440, 554, 659, 880, 1046, 1318].map((f, i) => ({
      freq: f,
      start: i * 0.2,
      dur: 0.16,
      type: 'square' as OscillatorType,
    })),
  },
  // 低频脉冲 + 高频滴答
  pulse: {
    bar: 1.2,
    notes: [
      { freq: 160, start: 0, dur: 0.3, type: 'sine' },
      { freq: 1800, start: 0.02, dur: 0.03, type: 'square', gain: 0.5 },
      { freq: 160, start: 0.6, dur: 0.3, type: 'sine' },
      { freq: 1800, start: 0.62, dur: 0.03, type: 'square', gain: 0.5 },
    ],
  },
}

/** 在音频时钟 t0 处排入一个小节 */
function scheduleBar(
  ctx: AudioContext,
  dest: AudioNode,
  t0: number,
  pattern: { bar: number; notes: Note[] }
) {
  for (const n of pattern.notes) {
    const osc = ctx.createOscillator()
    osc.type = n.type
    osc.frequency.setValueAtTime(n.freq, t0 + n.start)
    if (n.freqEnd && n.freqEnd !== n.freq) {
      osc.frequency.linearRampToValueAtTime(n.freqEnd, t0 + n.start + n.dur)
    }
    // 音量包络：快速起音 + 收尾，避免爆音
    const g = ctx.createGain()
    const peak = n.gain ?? 0.85
    g.gain.setValueAtTime(0.0001, t0 + n.start)
    g.gain.exponentialRampToValueAtTime(peak, t0 + n.start + 0.008)
    g.gain.setValueAtTime(peak, t0 + n.start + Math.max(0.012, n.dur - 0.04))
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.start + n.dur)
    osc.connect(g)
    g.connect(dest)
    osc.start(t0 + n.start)
    osc.stop(t0 + n.start + n.dur + 0.02)
  }
}

/** 震动（不支持 Vibration API 的设备静默跳过） */
function vibrate(pattern: number | number[]) {
  try {
    ;(navigator as Navigator & { vibrate?: (p: number | number[]) => boolean }).vibrate?.(pattern)
  } catch {
    /* 忽略 */
  }
}

class AlarmSound {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private timer: number | null = null
  private vibeTimer: number | null = null
  private nextBarTime = 0
  private pattern = PATTERNS.sharp
  private playing = false

  /** 惰性创建 AudioContext（兼容旧 iOS 的 webkit 前缀） */
  private ensureCtx(): AudioContext {
    if (!this.ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AC()
    }
    return this.ctx
  }

  /** 任意用户手势时调用：预热并解锁音频（幂等，可重复调用） */
  unlock() {
    try {
      const ctx = this.ensureCtx()
      if (ctx.state === 'suspended') void ctx.resume()
    } catch {
      /* 极老浏览器无 WebAudio，忽略 */
    }
  }

  /** 开始循环播放；重复调用会先停止上一轮 */
  start(ringtone: RingtoneId, volume: number) {
    this.stop()
    let ctx: AudioContext
    try {
      ctx = this.ensureCtx()
    } catch {
      return
    }
    void ctx.resume()

    const master = ctx.createGain()
    master.gain.value = Math.min(1, Math.max(0, volume))
    // 压缩器：响而不破音
    const comp = ctx.createDynamicsCompressor()
    master.connect(comp)
    comp.connect(ctx.destination)
    this.master = master
    this.pattern = PATTERNS[ringtone] ?? PATTERNS.sharp
    this.playing = true

    this.nextBarTime = ctx.currentTime + 0.06
    this.fill() // 立即排入第一个小节
    this.timer = window.setInterval(() => this.fill(), 200)

    // 震动循环
    const vp = [400, 150, 400, 150, 600, 300]
    vibrate(vp)
    this.vibeTimer = window.setInterval(() => vibrate(vp), 2000)
  }

  /** lookahead 填充调度队列：保证未来 ~0.6s 内始终有小节可播 */
  private fill() {
    if (!this.ctx || !this.master || !this.playing) return
    const horizon = this.ctx.currentTime + 0.6
    while (this.nextBarTime < horizon) {
      scheduleBar(this.ctx, this.master, this.nextBarTime, this.pattern)
      this.nextBarTime += this.pattern.bar
    }
  }

  /** 停止铃声与震动（已排程的 ~0.6s 尾音会自然淡出） */
  stop() {
    this.playing = false
    if (this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
    if (this.vibeTimer !== null) {
      window.clearInterval(this.vibeTimer)
      this.vibeTimer = null
    }
    if (this.master && this.ctx) {
      try {
        this.master.gain.setValueAtTime(this.master.gain.value, this.ctx.currentTime)
        this.master.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.08)
        const old = this.master
        window.setTimeout(() => {
          try {
            old.disconnect()
          } catch {
            /* 忽略 */
          }
        }, 150)
      } catch {
        /* 忽略 */
      }
      this.master = null
    }
    vibrate(0)
  }
}

/** 全局单例：响铃页与设置页试听共用 */
export const alarmSound = new AlarmSound()
