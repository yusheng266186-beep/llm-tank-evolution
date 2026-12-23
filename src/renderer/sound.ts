import { WIDTH, type BattleEvent } from '../engine/types'

const key = 'tank-muted'
let ctx: AudioContext
let dryBus: GainNode
let reverbSend: GainNode
let shaper: WaveShaperNode
let mix: DynamicsCompressorNode
let speaker: GainNode
let recording = false
let whiteNoise: AudioBuffer
let pinkNoise: AudioBuffer
let brownNoise: AudioBuffer
const played = new Map<string, number>()

export const muted = () => localStorage.getItem(key) === '1'
const jitter = (amount = 0.08) => 1 + (Math.random() * 2 - 1) * amount
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

function makeSoftClipCurve(drive = 1.45) {
  const curve = new Float32Array(2048)
  for (let i = 0; i < curve.length; i++) {
    const x = (i * 2) / curve.length - 1
    curve[i] = Math.tanh(x * drive)
  }
  return curve
}

function makeNoiseBuffers(audio: AudioContext) {
  const length = audio.sampleRate * 2
  const white = audio.createBuffer(1, length, audio.sampleRate)
  const pink = audio.createBuffer(1, length, audio.sampleRate)
  const brown = audio.createBuffer(1, length, audio.sampleRate)
  const wd = white.getChannelData(0)
  const pd = pink.getChannelData(0)
  const bd = brown.getChannelData(0)
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
  let lastBrown = 0
  for (let i = 0; i < length; i++) {
    const w = Math.random() * 2 - 1
    wd[i] = w
    // Paul Kellet 粉红噪声滤波器，呈现厚重火药与碎石肌理
    b0 = 0.99886 * b0 + w * 0.0555179
    b1 = 0.99332 * b1 + w * 0.0750759
    b2 = 0.96900 * b2 + w * 0.1538520
    b3 = 0.86650 * b3 + w * 0.3104856
    b4 = 0.55000 * b4 + w * 0.5329522
    b5 = -0.7616 * b5 - w * 0.0168980
    pd[i] = clamp((b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11, -1, 1)
    b6 = w * 0.115926
    // 棕色噪声呈现深沉炮击尾气与爆炸滚雷
    lastBrown = (lastBrown + 0.028 * w) / 1.028
    bd[i] = clamp(lastBrown * 3.1, -1, 1)
  }
  return { white, pink, brown }
}

// 0.34 秒硬质混凝土作战空间短卷积混响，消除干瘪贴脸感
function makeArenaImpulse(audio: AudioContext) {
  const length = Math.floor(audio.sampleRate * 0.34)
  const impulse = audio.createBuffer(2, length, audio.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch)
    let smooth = 0
    for (let i = 0; i < length; i++) {
      const t = i / length
      const decay = Math.pow(1 - t, 3.2)
      const raw = (Math.random() * 2 - 1) * decay
      smooth = smooth * 0.65 + raw * 0.35
      data[i] = smooth * 0.45
    }
    // 离散早期硬墙反射峰
    for (const ms of [8, 16, 27, 41]) {
      const idx = Math.floor((ms / 1000) * audio.sampleRate) + ch * 19
      if (idx < length) data[idx] += (Math.random() * 0.5 + 0.45) * (1 - ms / 60)
    }
  }
  return impulse
}

export function enableAudio() {
  if ((!recording && muted()) || !window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    dryBus = ctx.createGain()
    dryBus.gain.value = 0.44
    reverbSend = ctx.createGain()
    reverbSend.gain.value = 0.24

    const reverb = ctx.createConvolver()
    reverb.buffer = makeArenaImpulse(ctx)

    shaper = ctx.createWaveShaper()
    shaper.curve = makeSoftClipCurve(1.45)
    shaper.oversample = '2x'

    mix = ctx.createDynamicsCompressor()
    mix.threshold.value = -13
    mix.knee.value = 12
    mix.ratio.value = 5.5
    mix.attack.value = 0.003
    mix.release.value = 0.14

    speaker = ctx.createGain()
    speaker.gain.value = muted() ? 0 : 1

    dryBus.connect(shaper)
    reverbSend.connect(reverb).connect(shaper)
    shaper.connect(mix).connect(speaker).connect(ctx.destination)

    const buffers = makeNoiseBuffers(ctx)
    whiteNoise = buffers.white
    pinkNoise = buffers.pink
    brownNoise = buffers.brown
  }
  if (ctx.state === 'suspended') void ctx.resume()
}

export function toggleSound() {
  localStorage.setItem(key, muted() ? '0' : '1')
  enableAudio()
  if (speaker) speaker.gain.setTargetAtTime(muted() ? 0 : 1, ctx.currentTime, 0.012)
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

// 根据战场 X 坐标建立轻度立体声声场与混响发送节点
function route(x: number, wet = 0.22): AudioNode {
  const panValue = clamp((x / WIDTH) * 2 - 1, -1, 1) * 0.65
  const bus = ctx.createGain()
  let target: AudioNode = bus
  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner()
    panner.pan.value = panValue
    bus.connect(panner)
    target = panner
  }
  target.connect(dryBus)
  if (wet > 0) {
    const send = ctx.createGain()
    send.gain.value = wet
    target.connect(send).connect(reverbSend)
  }
  return bus
}

function tone(
  dest: AudioNode,
  wave: OscillatorType,
  fromHz: number,
  toHz: number,
  duration: number,
  peak: number,
  delay = 0,
  attack = 0.003,
  filterHz?: number,
) {
  const start = ctx.currentTime + delay
  const end = start + duration
  const osc = ctx.createOscillator()
  osc.type = wave
  osc.frequency.setValueAtTime(Math.max(18, fromHz), start)
  osc.frequency.exponentialRampToValueAtTime(Math.max(18, toHz), end)

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.linearRampToValueAtTime(peak, start + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)

  if (filterHz) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(filterHz, start)
    osc.connect(filter).connect(gain).connect(dest)
  } else {
    osc.connect(gain).connect(dest)
  }
  osc.start(start)
  osc.stop(end + 0.01)
}

function burst(
  dest: AudioNode,
  color: 'white' | 'pink' | 'brown',
  filterType: BiquadFilterType,
  fromHz: number,
  toHz: number,
  duration: number,
  peak: number,
  delay = 0,
  q = 1,
  attack = 0.002,
) {
  const start = ctx.currentTime + delay
  const end = start + duration
  const buffer = color === 'white' ? whiteNoise : color === 'pink' ? pinkNoise : brownNoise
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.loop = true
  const offset = Math.random() * Math.max(0.2, buffer.duration - duration - 0.1)

  const filter = ctx.createBiquadFilter()
  filter.type = filterType
  filter.Q.value = q
  filter.frequency.setValueAtTime(Math.max(25, fromHz), start)
  filter.frequency.exponentialRampToValueAtTime(Math.max(25, toHz), end)

  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.linearRampToValueAtTime(peak, start + attack)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)

  source.connect(filter).connect(gain).connect(dest)
  source.start(start, offset, duration + 0.02)
  source.stop(end + 0.01)
}

function playShot(x: number, boss: boolean) {
  const out = route(x, boss ? 0.5 : 0.3)
  const j = jitter(0.07)
  // 1. 膛口瞬间干脆火药爆裂（Crack）
  burst(out, 'pink', 'bandpass', (boss ? 1650 : 2400) * j, (boss ? 360 : 520) * j, boss ? 0.045 : 0.028, boss ? 0.65 : 0.44, 0, 0.9, 0.001)
  // 2. 胸腔次低音炮膛冲击（Sub Punch）
  tone(out, 'triangle', (boss ? 78 : 108) * j, (boss ? 22 : 31) * j, boss ? 0.34 : 0.19, boss ? 0.85 : 0.56, 0, 0.002, boss ? 260 : 380)
  // 3. 火药气压冲击尾气
  burst(out, 'brown', 'lowpass', (boss ? 1300 : 1750) * j, 120, boss ? 0.32 : 0.18, boss ? 0.58 : 0.34, 0.008, 0.7, 0.004)
  // 4. 极细微炮闩金属回弹退壳声
  burst(out, 'white', 'bandpass', 2350 * j, 1900 * j, 0.032, boss ? 0.14 : 0.09, boss ? 0.062 : 0.042, 6, 0.001)
  // 泰坦双联炮管 28ms 错峰第二响
  if (boss) {
    const j2 = jitter(0.05)
    burst(out, 'pink', 'bandpass', 1500 * j2, 340, 0.04, 0.52, 0.028, 0.9, 0.001)
    tone(out, 'triangle', 70 * j2, 20, 0.36, 0.68, 0.028, 0.002, 220)
  }
}

function playArmorHit(x: number, bounces: number) {
  const ricochet = bounces > 0
  const out = route(x, ricochet ? 0.38 : 0.24)
  const j = jitter(0.09)
  // 1. 铁甲硬穿透瞬间敲击
  burst(out, 'white', 'bandpass', (ricochet ? 3100 : 2150) * j, 620 * j, 0.026, ricochet ? 0.54 : 0.38, 0, 2.2, 0.001)
  // 2. 装甲厚钢板受击实心闷震
  tone(out, 'triangle', (ricochet ? 290 : 225) * j, 64 * j, 0.11, ricochet ? 0.62 : 0.46, 0, 0.002, 540)
  // 3. 极短非谐波金属颤音（绝不拖尾变铃铛）
  tone(out, 'sine', 510 * j, 410 * j, 0.055, 0.14, 0.002)
  tone(out, 'sine', 835 * j, 640 * j, 0.042, 0.09, 0.002)
  // 折射暴击追加高能金属撕裂擦火
  if (ricochet) {
    burst(out, 'pink', 'bandpass', 4200 * j, 1300 * j, 0.085, 0.36, 0.004, 3.2, 0.002)
  }
}

function playBounce(x: number, count: number) {
  const out = route(x, 0.32)
  const j = jitter(0.08)
  const lift = 1 + Math.min(3, count) * 0.09
  // 1. 穿甲弹撞击玄武岩/钢壁瞬间硬脆金属磕碰
  burst(out, 'white', 'bandpass', 3400 * j, 1600 * j, 0.018, 0.34, 0, 4.5, 0.001)
  tone(out, 'triangle', 1480 * lift * j, 920 * j, 0.032, 0.14, 0, 0.001)
  // 2. 电影级真实高速跳弹抛物线呼啸“咻—呜”（窄带滤波扫频向下滑落）
  burst(out, 'pink', 'bandpass', 2650 * lift * j, 740 * j, 0.19, 0.42, 0.008, 12.5, 0.006)
  tone(out, 'sawtooth', 1920 * lift * j, 580 * j, 0.15, 0.055, 0.01, 0.008, 2200)
}

function playSteelThud(x: number) {
  const out = route(x, 0.22)
  const j = jitter(0.1)
  // 实心厚壁闷砸，无反弹呼啸
  tone(out, 'triangle', 260 * j, 74 * j, 0.085, 0.34, 0, 0.002, 460)
  burst(out, 'pink', 'bandpass', 2100 * j, 540 * j, 0.052, 0.28, 0, 1.4, 0.001)
}

function playMasonry(x: number, destroyed: boolean) {
  const out = route(x, destroyed ? 0.42 : 0.24)
  const j = jitter(0.09)
  // 混凝土实心重击
  tone(out, 'triangle', (destroyed ? 145 : 175) * j, 42 * j, destroyed ? 0.18 : 0.11, destroyed ? 0.56 : 0.36, 0, 0.002, 260)
  burst(out, 'brown', 'lowpass', (destroyed ? 1500 : 1200) * j, 110, destroyed ? 0.24 : 0.13, destroyed ? 0.62 : 0.38, 0, 0.8, 0.002)
  burst(out, 'pink', 'bandpass', 2400 * j, 480 * j, 0.08, destroyed ? 0.36 : 0.22, 0.005, 1.3, 0.002)
  if (destroyed) {
    // 6 颗错落坠地的混凝土碎石滚落声
    const drops = [0.038, 0.074, 0.115, 0.158, 0.205, 0.258]
    for (let i = 0; i < drops.length; i++) {
      const dj = jitter(0.16)
      const scatterOut = route(clamp(x + (Math.random() - 0.5) * 90, 0, WIDTH), 0.18)
      burst(scatterOut, 'pink', 'bandpass', (2900 - i * 240) * dj, 650 * dj, 0.055 + i * 0.008, 0.22 * (1 - i * 0.12), drops[i], 2.2, 0.001)
    }
  }
}

function playShield(x: number) {
  const out = route(x, 0.36)
  const j = jitter(0.06)
  // 高能反应护盾瞬间脆裂放电 + 沉稳磁屏蔽低频回弹
  burst(out, 'white', 'highpass', 3800 * j, 1600 * j, 0.048, 0.32, 0, 1.6, 0.001)
  tone(out, 'sine', 165 * j, 48 * j, 0.24, 0.52, 0, 0.003)
  tone(out, 'triangle', 680 * j, 340 * j, 0.13, 0.18, 0.006, 0.004, 1400)
  burst(out, 'pink', 'bandpass', 1900 * j, 680 * j, 0.16, 0.22, 0.012, 5.5, 0.004)
}

function playPickup(x: number, item: 'heal' | 'rapid' | 'shield') {
  const out = route(x, 0.18)
  const j = jitter(0.04)
  if (item === 'heal') {
    // 装甲维修：金属卡扣 + 气动液压充压短鸣
    burst(out, 'white', 'bandpass', 2600 * j, 1400 * j, 0.022, 0.2, 0, 4, 0.001)
    burst(out, 'pink', 'bandpass', 720 * j, 1950 * j, 0.16, 0.16, 0.024, 3.2, 0.02)
    tone(out, 'triangle', 392 * j, 523 * j, 0.14, 0.16, 0.05, 0.008, 1200)
  } else if (item === 'rapid') {
    // 极速装弹：机械双喀哒上膛 + 涡轮转速拉升
    burst(out, 'white', 'bandpass', 3100 * j, 1800 * j, 0.018, 0.24, 0, 5, 0.001)
    burst(out, 'white', 'bandpass', 3600 * j, 2100 * j, 0.018, 0.22, 0.052, 5, 0.001)
    tone(out, 'sawtooth', 260 * j, 740 * j, 0.18, 0.11, 0.045, 0.012, 1300)
  } else {
    // 护盾装置：低沉稳重电容蓄能上锁
    tone(out, 'sine', 220 * j, 330 * j, 0.18, 0.2, 0, 0.015)
    tone(out, 'triangle', 330 * j, 495 * j, 0.2, 0.14, 0.06, 0.015, 1100)
  }
}

function playBlast(x: number) {
  const out = route(x, 0.62)
  const j = jitter(0.07)
  // 1. 瞬时爆心锐利闪裂
  burst(out, 'white', 'highpass', 2200 * j, 600, 0.042, 0.62, 0, 0.8, 0.001)
  // 2. 胸腔次低音爆破冲击波
  tone(out, 'sine', 112 * j, 20 * j, 0.66, 0.96, 0, 0.003)
  tone(out, 'triangle', 74 * j, 24 * j, 0.56, 0.58, 0.022, 0.004, 190)
  // 3. 火球滚雷轰鸣尾韵
  burst(out, 'brown', 'lowpass', 1950 * j, 75, 0.86, 0.88, 0.012, 0.7, 0.006)
  burst(out, 'pink', 'bandpass', 1400 * j, 180, 0.54, 0.48, 0.025, 0.9, 0.008)
  // 4. 错落飞溅的金属残骸坠地声
  for (const [i, delay] of [0.095, 0.165, 0.255, 0.37].entries()) {
    const dj = jitter(0.18)
    const debrisOut = route(clamp(x + (Math.random() - 0.5) * 140, 0, WIDTH), 0.25)
    burst(debrisOut, 'white', 'bandpass', (2600 - i * 320) * dj, 720 * dj, 0.045, 0.22 * (1 - i * 0.16), delay, 4.2, 0.001)
  }
}

function playBanner(x: number, text: string) {
  if (!/泰坦|突变|决战|占领/.test(text)) return
  const out = route(x, 0.45)
  // 极克制的重甲战舰低频号角脉动
  tone(out, 'sawtooth', 65.4, 61.7, 0.48, 0.2, 0, 0.055, 220)
  tone(out, 'sine', 130.8, 123.5, 0.44, 0.14, 0.02, 0.05)
}

export function sound(e: BattleEvent, speed: number) {
  if (!ctx || ctx.state !== 'running' || (!recording && muted()) || document.hidden) return
  const now = ctx.currentTime
  const fast = speed >= 4
  const channel = fast && e.kind !== 'blast' && e.kind !== 'banner' ? 'fast' : e.kind
  const minGap = e.kind === 'blast' ? 0.07 : e.kind === 'banner' ? 0.35 : fast ? 0.055 * speed : e.kind === 'hit' || e.kind === 'bounce' ? 0.032 : 0.042
  if (now - (played.get(channel) ?? -1) < minGap) return
  played.set(channel, now)

  switch (e.kind) {
    case 'shot':
      playShot(e.x, e.boss)
      break
    case 'hit':
      playArmorHit(e.x, e.count)
      break
    case 'bounce':
      playBounce(e.x, e.count)
      break
    case 'steel':
      playSteelThud(e.x)
      break
    case 'brick':
      playMasonry(e.x, false)
      break
    case 'break':
      playMasonry(e.x, true)
      break
    case 'shield':
      playShield(e.x)
      break
    case 'pickup':
      playPickup(e.x, e.item)
      break
    case 'blast':
      playBlast(e.x)
      break
    case 'banner':
      playBanner(e.x, e.text)
      break
  }
}
