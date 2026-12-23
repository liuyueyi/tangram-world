type SoundKind = 'select' | 'rotate' | 'flip' | 'snap' | 'hint' | 'success' | 'error'

let ctx: AudioContext | null = null

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  try {
    if (!ctx) {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtor) return null
      ctx = new AudioCtor()
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

function tone(audio: AudioContext, freq: number, start: number, duration: number, gainValue: number, type: OscillatorType = 'sine') {
  const osc = audio.createOscillator()
  const gain = audio.createGain()
  osc.type = type
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.0001, audio.currentTime + start)
  gain.gain.exponentialRampToValueAtTime(gainValue, audio.currentTime + start + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + start + duration)
  osc.connect(gain)
  gain.connect(audio.destination)
  osc.start(audio.currentTime + start)
  osc.stop(audio.currentTime + start + duration + 0.03)
}

/** Tiny synthesized UI sounds — no external assets, disabled by user setting. */
export function playSound(kind: SoundKind, enabled: boolean): void {
  if (!enabled) return
  const audio = getContext()
  if (!audio) return
  try {
    switch (kind) {
      case 'select':
        tone(audio, 520, 0, 0.06, 0.035, 'sine')
        break
      case 'rotate':
        tone(audio, 620, 0, 0.07, 0.04, 'triangle')
        break
      case 'flip':
        tone(audio, 460, 0, 0.08, 0.04, 'triangle')
        tone(audio, 560, 0.05, 0.07, 0.03, 'triangle')
        break
      case 'snap':
        tone(audio, 720, 0, 0.05, 0.03, 'sine')
        break
      case 'hint':
        tone(audio, 660, 0, 0.09, 0.035, 'sine')
        tone(audio, 880, 0.08, 0.12, 0.03, 'sine')
        break
      case 'success':
        tone(audio, 523.25, 0, 0.18, 0.06, 'sine')
        tone(audio, 659.25, 0.12, 0.18, 0.06, 'sine')
        tone(audio, 783.99, 0.24, 0.22, 0.06, 'sine')
        tone(audio, 1046.5, 0.38, 0.4, 0.05, 'sine')
        break
      case 'error':
        tone(audio, 220, 0, 0.12, 0.035, 'sawtooth')
        break
    }
  } catch {
    // Audio is a progressive enhancement only.
  }
}
