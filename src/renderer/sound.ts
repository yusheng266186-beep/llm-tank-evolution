import type { BattleEvent } from '../engine/types'

const key = 'tank-muted'
let speaker: GainNode, mix: DynamicsCompressorNode
let recording = false
let ctx: AudioContext, master: GainNode, noise: AudioBuffer
const played = new Map<string, number>()
export const muted = () => localStorage.getItem(key) === '1'

export function enableAudio() {
  if ((!recording && muted()) || !window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = .32
    mix = ctx.createDynamicsCompressor()
    speaker = ctx.createGain()
    speaker.gain.value = muted() ? 0 : 1
    master.connect(mix).connect(speaker).connect(ctx.destination)
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  }
  if (ctx.state === 'suspended') void ctx.resume()
}

export function toggleSound() {
  localStorage.setItem(key, muted() ? '0' : '1')
  enableAudio()
  if (speaker) speaker.gain.setTargetAtTime(muted() ? 0 : 1, ctx.currentTime, .012)
}

// 录制从压缩器分流，用户可单独静音监听，音轨不受扬声器音量影响。
export function recordingAudio(): MediaStreamAudioDestinationNode {
  recording = true
  try {
    enableAudio()
    const destination = ctx.createMediaStreamDestination()
    mix.connect(destination)
    return destination
  } catch (error) {
    recording = false
    throw error
  }
}

export function releaseAudio(destination: MediaStreamAudioDestinationNode) {
  mix.disconnect(destination)
  destination.stream.getTracks().forEach(t => t.stop())
  recording = false
}

// 音高滑落和滤波噪声共用短起音包络，避免密集射击时的爆音。
function note(from: number, to: number, duration: number, peak: number, delay = 0, wave: OscillatorType | 'noise' = 'sine') {
  const start = ctx.currentTime + delay, end = start + duration
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0, start)
  gain.gain.linearRampToValueAtTime(peak, start + .004)
  gain.gain.exponentialRampToValueAtTime(.0001, end)
  gain.connect(master)
  if (wave === 'noise') {
    const source = ctx.createBufferSource()
    source.buffer = noise
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(from, start)
    filter.frequency.exponentialRampToValueAtTime(to, end)
    source.connect(filter).connect(gain)
    source.start(start)
    source.stop(end)
  } else {
    const source = ctx.createOscillator()
    source.type = wave
    source.frequency.setValueAtTime(from, start)
    source.frequency.exponentialRampToValueAtTime(to, end)
    source.connect(gain)
    source.start(start)
    source.stop(end)
  }
}

export function sound(e: BattleEvent, speed: number) {
  if (!ctx || ctx.state !== 'running' || (!recording && muted()) || document.hidden) return
  if (e.kind === 'steel' || e.kind === 'hit' || e.kind === 'banner') return
  const now = ctx.currentTime
  const fast = speed >= 4
  const channel = fast && e.kind !== 'blast' ? 'fast' : e.kind
  if (now - (played.get(channel) ?? -1) < (fast ? .05 * speed : .045)) return
  played.set(channel, now)
  switch (e.kind) {
    case 'shot':
      note(e.boss ? 103 : 143, e.boss ? 28 : 46, e.boss ? .42 : .27, .63, 0, 'triangle')
      note(5200, 290, .115, .32, 0, 'noise')
      break
    case 'bounce': {
      const pitch = 1180 + e.count * 103
      note(pitch, pitch * 1.1, .18, .16)
      note(pitch * 2.34, pitch * 1.9, .09, .05)
      break
    }
    case 'break':
    case 'brick':
      note(1950, 180, .16, .43, 0, 'noise')
      if (e.kind === 'break') for (const t of [.04, .08, .14]) note(3500, 500, .19, .28, t, 'noise')
      break
    case 'shield':
      note(750, 132, .36, .27)
      note(280, 530, .42, .17)
      break
    case 'pickup':
      for (const [i, hz] of [523, 659, 784].entries()) note(hz, hz, .33, .17, .056 * i)
      break
    case 'blast':
      note(145, 26, .75, .95)
      note(3300, 115, .82, .76, 0, 'noise')
      note(78, 34, .73, .5, .12, 'triangle')
      break
  }
}
