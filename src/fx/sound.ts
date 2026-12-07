/**
 * バトルの効果音（先生の画面だけで鳴らす）。音のファイルは使わず、ブラウザの中で合成する。
 * ブラウザは一度クリックされるまで音を出せないので、先生がボタンを押したときに unlock() する。
 */
const KEY = 'battle-sound'
let ctx: AudioContext | null = null

export const soundOn = () => {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}
export function setSoundOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    /* ignore */
  }
  if (on) unlock()
}
export function unlock() {
  try {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!C) return
    ctx ??= new C()
    if (ctx.state === 'suspended') void ctx.resume()
  } catch {
    /* ignore */
  }
}

/** 1つの音（周波数・長さ・波の形・音量・始まるまでの時間） */
function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, delay = 0, slideTo?: number) {
  if (!ctx || !soundOn()) return
  const t = ctx.currentTime + delay
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ctx.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}
/** ドン（雑音） */
function thump(vol = 0.5, delay = 0) {
  if (!ctx || !soundOn()) return
  const t = ctx.currentTime + delay
  const len = Math.floor(ctx.sampleRate * 0.3)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3
  const src = ctx.createBufferSource()
  src.buffer = buf
  const f = ctx.createBiquadFilter()
  f.type = 'lowpass'
  f.frequency.value = 600
  const g = ctx.createGain()
  g.gain.value = vol
  src.connect(f).connect(g).connect(ctx.destination)
  src.start(t)
}

export const sfx = {
  tick: () => tone(880, 0.12, 'square', 0.12),
  go: () => {
    tone(523, 0.12, 'square', 0.15)
    tone(784, 0.3, 'square', 0.15, 0.12)
  },
  correct: () => tone(1320, 0.07, 'triangle', 0.06),
  hurry: () => tone(660, 0.08, 'square', 0.1),
  lastMinute: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'square', 0.12, i * 0.1)),
  overtake: () => {
    tone(440, 0.15, 'sawtooth', 0.12, 0, 880)
    tone(880, 0.25, 'square', 0.12, 0.15)
  },
  gong: () => {
    tone(196, 1.6, 'sine', 0.35)
    tone(294, 1.2, 'sine', 0.15)
  },
  fanfare: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.6 : 0.15, 'square', 0.13, i * 0.14)),
  sad: () => [392, 370, 349, 330].forEach((f, i) => tone(f, 0.4, 'triangle', 0.15, i * 0.35)),
  warn: () => [0, 0.35, 0.7].forEach((d) => tone(700, 0.3, 'sawtooth', 0.12, d, 1100)),
  siren: () => [0, 0.5, 1, 1.5].forEach((d) => tone(600, 0.45, 'sawtooth', 0.14, d, 1200)),
  hit: () => {
    thump(0.6)
    tone(160, 0.25, 'square', 0.15, 0, 60)
  },
  bigHit: () => {
    thump(0.9)
    thump(0.7, 0.15)
    tone(120, 0.6, 'sawtooth', 0.2, 0, 40)
  },
  flinch: () => tone(900, 0.3, 'triangle', 0.15, 0, 300),
  skill: () => [784, 988, 1175].forEach((f, i) => tone(f, 0.12, 'triangle', 0.12, i * 0.07)),
}
