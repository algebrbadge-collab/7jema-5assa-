/**
 * Professional Web Audio API sound synthesizer for instant zero-latency feedback.
 * No external audio files needed; works in all modern browsers.
 */
class AudioManager {
  private ctx: AudioContext | null = null
  private enabled: boolean = true

  constructor() {
    // Check localStorage preference if available
    try {
      const saved = localStorage.getItem('barbercraft_sound_enabled')
      if (saved !== null) {
        this.enabled = saved === 'true'
      }
    } catch {
      // ignore
    }
  }

  public isEnabled(): boolean {
    return this.enabled
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled
    try {
      localStorage.setItem('barbercraft_sound_enabled', String(enabled))
    } catch {
      // ignore
    }
  }

  public toggle(): boolean {
    this.setEnabled(!this.enabled)
    if (this.enabled) {
      this.playChime([523.25, 659.25], 0.12)
    }
    return this.enabled
  }

  private getContext(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (AudioCtx) {
        this.ctx = new AudioCtx()
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {})
    }
    return this.ctx
  }

  /**
   * Helper to play pleasant sine chimes
   */
  private playChime(frequencies: number[], duration = 0.2, gainPeak = 0.15) {
    if (!this.enabled) return
    try {
      const ctx = this.getContext()
      if (!ctx) return

      let delay = 0
      frequencies.forEach((freq) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        const now = ctx.currentTime + delay

        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, now)

        gain.gain.setValueAtTime(0.001, now)
        gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)

        osc.connect(gain)
        gain.connect(ctx.destination)

        osc.start(now)
        osc.stop(now + duration)

        delay += 0.08
      })
    } catch {
      // Browser audio policy may prevent playback before user interaction
    }
  }

  /**
   * Distinct, elegant double chime for incoming appointment bookings (e.g. E5 -> B5 -> E6)
   */
  public playNewAppointment() {
    this.playChime([659.25, 987.77, 1318.51], 0.35, 0.18)
  }

  /**
   * Upbeat chime for recorded transactions / payments
   */
  public playTransactionSuccess() {
    this.playChime([523.25, 659.25, 783.99], 0.25, 0.14)
  }

  /**
   * Soft subtle tone for general updates
   */
  public playSubtleUpdate() {
    this.playChime([440, 554.37], 0.18, 0.08)
  }
}

export const audioManager = new AudioManager()
