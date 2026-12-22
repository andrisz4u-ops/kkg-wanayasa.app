/**
 * audio.js — Web Audio API Sound Synthesizer & Web Speech Read-Aloud for IFP Games
 * 100% offline, zero external audio asset dependencies.
 * Dilengkapi master bus + DynamicsCompressor anti-clipping, efek suara ramah anak SD,
 * pembacaan soal Web Speech API (id-ID / en-US), dan konfeti GPU transform.
 */

const SFX_VOLUME_KEY = 'kkg_game_sfx_volume';
const TTS_VOICE_KEY = 'kkg_game_tts_voice';

function safeStorageGet(key, fallback) {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const val = localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch (_) {
    return fallback;
  }
}

function safeStorageSet(key, value) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch (_) {}
}

function prefersReducedMotion() {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  } catch (_) {
    return false;
  }
}

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this._noiseBuffer = null;
    this._voices = [];

    const savedLevel = safeStorageGet(SFX_VOLUME_KEY, 'high');
    this.volumeLevel = ['high', 'med', 'low', 'muted'].includes(savedLevel) ? savedLevel : 'high';

    const savedSpeech = safeStorageGet(TTS_VOICE_KEY, 'off');
    this.speechEnabled = savedSpeech === 'on';

    this._bindVoiceLoader();
  }

  _bindVoiceLoader() {
    try {
      if (!this.isSpeechSupported()) return;
      const synth = window.speechSynthesis;
      const refreshVoices = () => {
        try {
          const list = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
          if (Array.isArray(list) && list.length > 0) {
            this._voices = list;
          }
        } catch (_) {}
      };
      refreshVoices();
      if ('onvoiceschanged' in synth) {
        const prev = synth.onvoiceschanged;
        synth.onvoiceschanged = (ev) => {
          refreshVoices();
          if (typeof prev === 'function') {
            try { prev.call(synth, ev); } catch (_) {}
          }
        };
      }
    } catch (_) {}
  }

  initContext() {
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this._noiseBuffer = null;
    }

    if (!this.ctx) {
      const AudioCtx =
        typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (AudioCtx) {
        try {
          this.ctx = new AudioCtx();
        } catch (_) {
          this.ctx = null;
          return;
        }
      }
    }
    if (!this.ctx) return;

    if (!this.masterGain && typeof this.ctx.createGain === 'function') {
      try {
        const gain = this.ctx.createGain();
        if (typeof this.ctx.createDynamicsCompressor === 'function') {
          try {
            const comp = this.ctx.createDynamicsCompressor();
            const now = this.ctx.currentTime || 0;
            if (comp.threshold?.setValueAtTime) comp.threshold.setValueAtTime(-14, now);
            if (comp.knee?.setValueAtTime) comp.knee.setValueAtTime(18, now);
            if (comp.ratio?.setValueAtTime) comp.ratio.setValueAtTime(8, now);
            if (comp.attack?.setValueAtTime) comp.attack.setValueAtTime(0.003, now);
            if (comp.release?.setValueAtTime) comp.release.setValueAtTime(0.15, now);
            gain.connect(comp);
            comp.connect(this.ctx.destination);
            this.compressor = comp;
            this.masterGain = gain;
          } catch (_) {
            this.compressor = null;
            gain.connect(this.ctx.destination);
            this.masterGain = gain;
          }
        } else {
          gain.connect(this.ctx.destination);
          this.masterGain = gain;
        }
      } catch (_) {
        this.compressor = null;
        this.masterGain = null;
      }
    }

    this._syncMasterGain();

    if (
      (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') &&
      typeof this.ctx.resume === 'function'
    ) {
      try {
        const res = this.ctx.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch (_) {}
    }
  }

  _syncMasterGain() {
    if (!this.ctx || !this.masterGain || !this.masterGain.gain) return;
    const target = this.getVolumeMultiplier();
    try {
      const now = this.ctx.currentTime || 0;
      if (typeof this.masterGain.gain.setValueAtTime === 'function') {
        this.masterGain.gain.setValueAtTime(target, now);
      } else {
        this.masterGain.gain.value = target;
      }
    } catch (_) {}
  }

  _getOutputNode() {
    this.initContext();
    if (!this.ctx) return null;
    this._syncMasterGain();
    return this.masterGain || this.ctx.destination;
  }

  _getNoiseBuffer() {
    if (!this.ctx || typeof this.ctx.createBuffer !== 'function') return null;
    if (this._noiseBuffer) return this._noiseBuffer;
    try {
      const sampleRate = this.ctx.sampleRate || 44100;
      const length = Math.floor(sampleRate * 1.0);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this._noiseBuffer = buffer;
      return buffer;
    } catch (_) {
      return null;
    }
  }

  getVolumeMultiplier() {
    switch (this.volumeLevel) {
      case 'high': return 1.0;
      case 'med': return 0.5;
      case 'low': return 0.2;
      case 'muted': return 0.0;
      default: return 1.0;
    }
  }

  getVolumeInfo() {
    switch (this.volumeLevel) {
      case 'high': return { level: 'high', icon: 'fa-volume-high text-emerald-400', label: 'Volume: Tinggi' };
      case 'med': return { level: 'med', icon: 'fa-volume-low text-teal-400', label: 'Volume: Sedang' };
      case 'low': return { level: 'low', icon: 'fa-volume-off text-amber-400', label: 'Volume: Pelan' };
      case 'muted': return { level: 'muted', icon: 'fa-volume-xmark text-rose-400', label: 'Volume: Senyap' };
      default: return { level: 'high', icon: 'fa-volume-high text-emerald-400', label: 'Volume: Tinggi' };
    }
  }

  cycleVolume() {
    const sequence = ['high', 'med', 'low', 'muted'];
    const nextIdx = (sequence.indexOf(this.volumeLevel) + 1) % sequence.length;
    this.volumeLevel = sequence[nextIdx];
    safeStorageSet(SFX_VOLUME_KEY, this.volumeLevel);
    this._syncMasterGain();
    if (this.isMuted()) {
      this.stopSpeech();
    }
    return this.getVolumeInfo();
  }

  isMuted() {
    return this.volumeLevel === 'muted';
  }

  // =========================================================================
  // Core & Upgraded Classroom SFX (all routed via masterGain -> compressor)
  // =========================================================================

  // Nada Benar: Melodi ceria C5 -> E5 -> G5
  playCorrect() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
      notes.forEach((freq, idx) => {
        const startAt = now + idx * 0.075;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = idx === 2 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, startAt);

        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.linearRampToValueAtTime(0.22, startAt + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.25);

        osc.connect(gain);
        gain.connect(out);

        osc.start(startAt);
        osc.stop(startAt + 0.26);
      });
    } catch (_) {}
  }

  // Nada Salah Ramah Anak (Kelas 1–2): "Boing-Bonk" triangle hangat dengan low-pass filter
  playWrong() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(760, now);
      filter.Q.setValueAtTime(1.1, now);
      filter.connect(out);

      // Suku nada 1 ("boing"): 300Hz -> 240Hz
      const osc1 = this.ctx.createOscillator();
      const gain1 = this.ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(300, now);
      osc1.frequency.exponentialRampToValueAtTime(240, now + 0.11);

      gain1.gain.setValueAtTime(0.001, now);
      gain1.gain.linearRampToValueAtTime(0.19, now + 0.015);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

      osc1.connect(gain1);
      gain1.connect(filter);
      osc1.start(now);
      osc1.stop(now + 0.14);

      // Suku nada 2 ("bonk"): 245Hz -> 195Hz (bulat, ramah, tidak kaget)
      const t2 = now + 0.095;
      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(245, t2);
      osc2.frequency.exponentialRampToValueAtTime(195, t2 + 0.16);

      gain2.gain.setValueAtTime(0.001, t2);
      gain2.gain.linearRampToValueAtTime(0.17, t2 + 0.018);
      gain2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.18);

      osc2.connect(gain2);
      gain2.connect(filter);
      osc2.start(t2);
      osc2.stop(t2 + 0.19);
    } catch (_) {}
  }

  // Nada Sentuhan / Tombol
  playClick() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(310, now + 0.055);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

      osc.connect(gain);
      gain.connect(out);

      osc.start(now);
      osc.stop(now + 0.065);
    } catch (_) {}
  }

  // Nada Kocok Dadu: Penjadwalan Web Audio presisi (tanpa setTimeout)
  playDice() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      for (let i = 0; i < 6; i++) {
        const t = now + i * 0.045;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        const freq = 310 + ((i * 67) % 180) + Math.random() * 65;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.72, t + 0.038);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.13, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.042);

        osc.connect(gain);
        gain.connect(out);

        osc.start(t);
        osc.stop(t + 0.045);
      }
    } catch (_) {}
  }

  // Nada Tarik Tambang: Tarikan kuat berenergi
  playTug() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.linearRampToValueAtTime(275, now + 0.12);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(gain);
      gain.connect(out);

      osc.start(now);
      osc.stop(now + 0.21);
    } catch (_) {}
  }

  // Nada Letup Ringan: Gelembung / Meteor pecah saat disentuh benar
  playPop() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(900, now + 0.075);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.12);

      const sparkle = this.ctx.createOscillator();
      const sparkleGain = this.ctx.createGain();
      sparkle.type = 'triangle';
      sparkle.frequency.setValueAtTime(720, now + 0.015);
      sparkle.frequency.exponentialRampToValueAtTime(1380, now + 0.085);

      sparkleGain.gain.setValueAtTime(0.001, now + 0.015);
      sparkleGain.gain.linearRampToValueAtTime(0.11, now + 0.025);
      sparkleGain.gain.exponentialRampToValueAtTime(0.001, now + 0.105);

      sparkle.connect(sparkleGain);
      sparkleGain.connect(out);
      sparkle.start(now + 0.015);
      sparkle.stop(now + 0.11);
    } catch (_) {}
  }

  // Nada Kombo Beruntun: Lonceng harmonik menanjak + kilau oktaf ekstra saat streak >= 5
  playCombo(streak = 3) {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const clamped = Math.max(1, Math.min(10, Math.floor(Number(streak) || 1)));
      const pentatonicSemitones = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
      const baseSemi = pentatonicSemitones[clamped - 1];
      const baseFreq = 523.25 * Math.pow(2, baseSemi / 12);

      const chordRatios = clamped >= 6
        ? [1, 1.25, 1.5, 2.0]
        : (clamped >= 4 ? [1, 1.25, 1.5] : [1, 1.25]);

      chordRatios.forEach((ratio, idx) => {
        const startAt = now + idx * 0.048;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = idx === chordRatios.length - 1 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(baseFreq * ratio, startAt);

        gain.gain.setValueAtTime(0.001, startAt);
        gain.gain.linearRampToValueAtTime(0.18, startAt + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.24);

        osc.connect(gain);
        gain.connect(out);

        osc.start(startAt);
        osc.stop(startAt + 0.25);
      });

      // Kilau oktaf tambahan saat streak >= 5 (FEVER sparkle)
      if (clamped >= 5) {
        const sparkleRatios = [2.0, 2.5];
        sparkleRatios.forEach((ratio, idx) => {
          const t = now + 0.09 + idx * 0.055;
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(Math.min(3520, baseFreq * ratio), t);

          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.11, t + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

          osc.connect(gain);
          gain.connect(out);
          osc.start(t);
          osc.stop(t + 0.23);
        });
      }
    } catch (_) {}
  }

  // Fanfare Kemenangan Kaya Harmoni + Kilau Puncak
  playVictory() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const notes = [
        { f: 523.25, d: 0.14 }, // C5
        { f: 523.25, d: 0.14 }, // C5
        { f: 523.25, d: 0.14 }, // C5
        { f: 659.25, d: 0.30 }, // E5
        { f: 783.99, d: 0.20 }, // G5
        { f: 1046.5, d: 0.55 }  // C6
      ];

      let t = this.ctx.currentTime + 0.04;
      notes.forEach((note, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(note.f, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.24, t + 0.018);
        gain.gain.exponentialRampToValueAtTime(0.001, t + note.d);

        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + note.d + 0.02);

        // Harmoni akor pada nada terakhir agar megah seperti kuis TV
        if (idx === notes.length - 1) {
          [523.25, 659.25, 783.99, 1318.51].forEach((hFreq, hIdx) => {
            const hStart = t + hIdx * 0.025;
            const hOsc = this.ctx.createOscillator();
            const hGain = this.ctx.createGain();
            hOsc.type = 'sine';
            hOsc.frequency.setValueAtTime(hFreq, hStart);

            hGain.gain.setValueAtTime(0.001, hStart);
            hGain.gain.linearRampToValueAtTime(0.11, hStart + 0.03);
            hGain.gain.exponentialRampToValueAtTime(0.001, hStart + 0.62);

            hOsc.connect(hGain);
            hGain.connect(out);
            hOsc.start(hStart);
            hOsc.stop(hStart + 0.65);
          });
        }

        t += note.d + 0.045;
      });
    } catch (_) {}
  }

  // =========================================================================
  // New Offline Synthesized Arcade SFX Methods
  // =========================================================================

  // Lompatan elastis untuk pion / tombol ceria
  playBounce() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.09);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.16);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.175);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.185);
    } catch (_) {}
  }

  // Desiran angin/layar/kartu/meteor memakai cached white-noise bandpass sweep
  playWhoosh() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;
      const noiseBuf = this._getNoiseBuffer();
      if (!noiseBuf) return;

      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.setValueAtTime(2.0, now);
      filter.frequency.setValueAtTime(260, now);
      filter.frequency.exponentialRampToValueAtTime(1650, now + 0.11);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.24);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(out);

      src.start(now);
      src.stop(now + 0.26);
    } catch (_) {}
  }

  // Cipratan & gelembung air untuk laut Pinisi & genangan Robot
  playSplash() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const noiseBuf = this._getNoiseBuffer();
      if (noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = noiseBuf;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.Q.setValueAtTime(1.4, now);
        filter.frequency.setValueAtTime(1100, now);
        filter.frequency.exponentialRampToValueAtTime(340, now + 0.16);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

        src.connect(filter);
        filter.connect(gain);
        gain.connect(out);
        src.start(now);
        src.stop(now + 0.18);
      }

      // 3 gelembung ceria
      const bubbles = [
        { start: 0.02, f0: 360, f1: 690 },
        { start: 0.06, f0: 460, f1: 860 },
        { start: 0.105, f0: 560, f1: 1020 },
      ];
      bubbles.forEach((b) => {
        const t = now + b.start;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(b.f0, t);
        osc.frequency.exponentialRampToValueAtTime(b.f1, t + 0.055);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.14, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.07);
      });
    } catch (_) {}
  }

  // Langkah marimba kayu hangat menanjak halus sesuai index (Robot & Pion)
  playStep(index = 0) {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const safeIdx = Math.max(0, Math.floor(Number(index) || 0)) % 10;
      const scaleSemitones = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21];
      const baseFreq = 293.66 * Math.pow(2, scaleSemitones[safeIdx] / 12); // D4 pentatonic

      // Fundamental marimba hangat
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.007);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.12);

      // Overton ketukan kayu singkat
      const knock = this.ctx.createOscillator();
      const knockGain = this.ctx.createGain();
      knock.type = 'triangle';
      knock.frequency.setValueAtTime(baseFreq * 3.0, now);

      knockGain.gain.setValueAtTime(0.001, now);
      knockGain.gain.linearRampToValueAtTime(0.07, now + 0.004);
      knockGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

      knock.connect(knockGain);
      knockGain.connect(out);
      knock.start(now);
      knock.stop(now + 0.04);
    } catch (_) {}
  }

  // Balik kartu / snap potongan puzzle renyah
  playFlip() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const noiseBuf = this._getNoiseBuffer();
      if (noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = noiseBuf;

        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.setValueAtTime(1600, now);

        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.001, now);
        nGain.gain.linearRampToValueAtTime(0.1, now + 0.005);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);

        src.connect(hp);
        hp.connect(nGain);
        nGain.connect(out);
        src.start(now);
        src.stop(now + 0.035);
      }

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760, now + 0.01);
      osc.frequency.exponentialRampToValueAtTime(1220, now + 0.075);

      gain.gain.setValueAtTime(0.001, now + 0.01);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now + 0.01);
      osc.stop(now + 0.095);
    } catch (_) {}
  }

  playSnap() {
    this.playFlip();
  }

  // Detik timer tenang atau pulsa ganda mendesak
  playTick(urgent = false) {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const pulses = urgent
        ? [{ offset: 0, freq: 1046.5, amp: 0.16 }, { offset: 0.075, freq: 1318.5, amp: 0.18 }]
        : [{ offset: 0, freq: 840, amp: 0.11 }];

      pulses.forEach((p) => {
        const t = now + p.offset;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = urgent ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(p.freq, t);
        osc.frequency.exponentialRampToValueAtTime(p.freq * 0.85, t + 0.038);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(p.amp, t + 0.005);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.05);
      });
    } catch (_) {}
  }

  // Arpeggio harpa menanjak untuk naik tangga / naik level
  playLadder() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const harpNotes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1318.51];
      harpNotes.forEach((freq, idx) => {
        const t = now + idx * 0.052;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.16, t + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    } catch (_) {}
  }

  // Peluit luncur lucu menurun (turun ular / seluncuran)
  playSlide() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(245, now + 0.34);
      osc.frequency.exponentialRampToValueAtTime(295, now + 0.41);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.025);
      gain.gain.setValueAtTime(0.15, now + 0.32);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.43);

      osc.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.44);
    } catch (_) {}
  }

  // Tepuk tangan & sorak hangat berlapis untuk selebrasi kelas
  playCrowdCheer() {
    if (this.getVolumeMultiplier() <= 0) return;
    try {
      const out = this._getOutputNode();
      if (!out || !this.ctx) return;

      const now = this.ctx.currentTime;
      const noiseBuf = this._getNoiseBuffer();
      if (noiseBuf) {
        const bursts = [0.0, 0.08, 0.17, 0.26, 0.36, 0.47];
        bursts.forEach((offset, idx) => {
          const t = now + offset;
          const src = this.ctx.createBufferSource();
          src.buffer = noiseBuf;

          const bp = this.ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.Q.setValueAtTime(1.1, t);
          bp.frequency.setValueAtTime(1050 + (idx % 3) * 340, t);

          const gain = this.ctx.createGain();
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.14, t + 0.035);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

          src.connect(bp);
          bp.connect(gain);
          gain.connect(out);
          src.start(t);
          src.stop(t + 0.24);
        });
      }

      // Lapisan akor sorak ceria
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const t = now + 0.05 + idx * 0.04;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t);

        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.1, t + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);

        osc.connect(gain);
        gain.connect(out);
        osc.start(t);
        osc.stop(t + 0.58);
      });
    } catch (_) {}
  }

  // =========================================================================
  // Web Speech API Read-Aloud (id-ID & en-US) untuk Pembaca Awal Fase A
  // =========================================================================

  isSpeechSupported() {
    try {
      return (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        !!window.speechSynthesis &&
        typeof window.SpeechSynthesisUtterance === 'function'
      );
    } catch (_) {
      return false;
    }
  }

  isSpeechEnabled() {
    return Boolean(this.speechEnabled);
  }

  getSpeechInfo() {
    const supported = this.isSpeechSupported();
    const enabled = supported && this.isSpeechEnabled();
    if (!supported) {
      return {
        enabled: false,
        supported: false,
        icon: 'fa-comment-slash text-slate-400',
        label: 'Baca: Tidak Didukung',
      };
    }
    return enabled
      ? {
          enabled: true,
          supported: true,
          icon: 'fa-comment-dots text-sky-400',
          label: 'Baca: Aktif',
        }
      : {
          enabled: false,
          supported: true,
          icon: 'fa-comment-slash text-slate-400',
          label: 'Baca: Mati',
        };
  }

  toggleSpeech() {
    if (!this.isSpeechSupported()) {
      this.speechEnabled = false;
      safeStorageSet(TTS_VOICE_KEY, 'off');
      return this.getSpeechInfo();
    }
    this.speechEnabled = !this.speechEnabled;
    safeStorageSet(TTS_VOICE_KEY, this.speechEnabled ? 'on' : 'off');
    if (!this.speechEnabled) {
      this.stopSpeech();
    }
    return this.getSpeechInfo();
  }

  stopSpeech() {
    try {
      if (this.isSpeechSupported() && typeof window.speechSynthesis.cancel === 'function') {
        window.speechSynthesis.cancel();
      }
    } catch (_) {}
  }

  _sanitizeSpeechText(rawText, lang = 'id-ID') {
    if (rawText == null) return '';
    let s = String(rawText);

    // Strip hanya tag HTML nyata (jangan hapus pertidaksamaan seperti "3 < 5 atau 7 > 2")
    s = s
      .replace(/<\/?[a-zA-Z][^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, ' dan ')
      .replace(/&lt;/gi, ' < ')
      .replace(/&gt;/gi, ' > ')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'");

    // Hapus emoji & pictograph berlebih agar tidak dibacakan janggal
    try {
      s = s.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, ' ');
    } catch (_) {
      s = s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|\uFE0F|\u200D/g, ' ');
    }

    const isIndonesian = String(lang || 'id-ID').toLowerCase().startsWith('id');

    // Konversi isian rumpang (_____ / ...) secara alami
    s = s.replace(/_{2,}/g, isIndonesian ? ' titik-titik ' : ' blank ');
    s = s.replace(/(^|\s)(?:\.{3,}|…)(?=\s|$)/g, isIndonesian ? '$1titik-titik' : '$1blank');

    if (isIndonesian) {
      s = s
        .replace(/(^|[\s(=,])[-−](\d)/g, '$1negatif $2')
        .replace(/(\d)\s*\+\s*(?=\d|negatif|titik-titik|\()/gi, '$1 tambah ')
        .replace(/\s+\+\s+/g, ' tambah ')
        .replace(/(\d)\s+[−–-]\s+(?=\d|negatif|titik-titik|\()/gi, '$1 kurang ')
        .replace(/(\d)\s*−\s*(?=\d|negatif|titik-titik|\()/gi, '$1 kurang ')
        .replace(/×/g, ' kali ')
        .replace(/(\d)\s*[xX*]\s*(?=\d|negatif|titik-titik|\()/gi, '$1 kali ')
        .replace(/÷/g, ' bagi ')
        .replace(/(\d)\s+:\s+(?=\d|negatif|titik-titik|\()/gi, '$1 bagi ')
        .replace(/(\d)\s+\/\s+(?=\d|negatif|titik-titik|\()/gi, '$1 bagi ')
        .replace(/=/g, ' sama dengan ')
        .replace(/(\d)\s*<\s*(?=\d|negatif)/gi, '$1 kurang dari ')
        .replace(/(\d)\s*>\s*(?=\d|negatif)/gi, '$1 lebih dari ');
    } else {
      s = s
        .replace(/(^|[\s(=,])[-−](\d)/g, '$1negative $2')
        .replace(/(\d)\s*\+\s*(?=\d|negative|blank|\()/gi, '$1 plus ')
        .replace(/\s+\+\s+/g, ' plus ')
        .replace(/(\d)\s+[−–-]\s+(?=\d|negative|blank|\()/gi, '$1 minus ')
        .replace(/(\d)\s*−\s*(?=\d|negative|blank|\()/gi, '$1 minus ')
        .replace(/×/g, ' times ')
        .replace(/(\d)\s*\*\s*(?=\d|negative|blank|\()/gi, '$1 times ')
        .replace(/÷/g, ' divided by ')
        .replace(/(\d)\s+\/\s+(?=\d|negative|blank|\()/gi, '$1 divided by ')
        .replace(/=/g, ' equals ')
        .replace(/(\d)\s*<\s*(?=\d|negative)/gi, '$1 less than ')
        .replace(/(\d)\s*>\s*(?=\d|negative)/gi, '$1 greater than ');
    }

    return s.replace(/\s+/g, ' ').replace(/\s+([.,?!])/g, '$1').trim();
  }

  _pickVoice(lang = 'id-ID') {
    try {
      if (!this.isSpeechSupported()) return null;
      const synth = window.speechSynthesis;
      const liveVoices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
      if (Array.isArray(liveVoices) && liveVoices.length > 0) {
        this._voices = liveVoices;
      }
      const pool = Array.isArray(this._voices) ? this._voices : [];
      if (pool.length === 0) return null;

      const target = String(lang || 'id-ID').toLowerCase().replace('_', '-');
      const prefix = target.split('-')[0];

      const exactMatches = pool.filter(
        (v) => String(v?.lang || '').toLowerCase().replace('_', '-') === target
      );
      const prefixMatches = pool.filter((v) =>
        String(v?.lang || '').toLowerCase().replace('_', '-').startsWith(prefix)
      );
      const candidates = exactMatches.length > 0 ? exactMatches : prefixMatches;
      if (candidates.length === 0) return null;

      const preferred = candidates.find((v) => /google|natural|gadis|ardi|microsoft/i.test(String(v?.name || '')));
      return preferred || candidates.find((v) => v?.localService) || candidates[0];
    } catch (_) {
      return null;
    }
  }

  speakId(text, opts = {}) {
    const {
      lang = 'id-ID',
      force = false,
      rate = 0.92,
      pitch = 1.06,
      interrupt = true,
    } = opts || {};

    if (!this.isSpeechSupported()) return false;
    if (!force && !this.isSpeechEnabled()) return false;

    const clean = this._sanitizeSpeechText(text, lang);
    if (!clean) return false;

    try {
      const synth = window.speechSynthesis;
      if (interrupt && typeof synth.cancel === 'function') {
        synth.cancel();
      }
      const utterance = new window.SpeechSynthesisUtterance(clean);
      utterance.lang = lang;
      utterance.rate = Math.max(0.5, Math.min(1.8, Number(rate) || 0.92));
      utterance.pitch = Math.max(0.5, Math.min(2.0, Number(pitch) || 1.06));
      utterance.volume = Math.min(1.0, Math.max(0.75, this.getVolumeMultiplier()));

      const voice = this._pickVoice(lang);
      if (voice) {
        utterance.voice = voice;
      }

      synth.speak(utterance);
      return true;
    } catch (_) {
      return false;
    }
  }

  // Alias methods for safety & backward compatibility
  playSuccess() {
    this.playCorrect();
  }

  playBuzzer() {
    this.playWrong();
  }

  playFanfare() {
    this.playVictory();
  }
}

export const sfx = new SoundEngine();

const _confettiContainers = new Set();
const _confettiTimers = new Set();
const _confettiRafs = new Set();

export function cleanupConfetti() {
  for (const rafId of _confettiRafs) {
    try {
      if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
    } catch (_) {}
  }
  _confettiRafs.clear();

  for (const timerId of _confettiTimers) {
    clearTimeout(timerId);
  }
  _confettiTimers.clear();

  for (const container of _confettiContainers) {
    try {
      if (container && container.parentNode) container.remove();
    } catch (_) {}
  }
  _confettiContainers.clear();
}

// GPU-accelerated confetti trigger (translate3d + rotate, reduced-motion safe, circles/ribbons/stars)
export function launchConfetti() {
  if (typeof document === 'undefined') return;
  if (prefersReducedMotion()) return;

  const host =
    document.fullscreenElement ||
    document.getElementById('ifp-game-stage') ||
    document.body;
  if (!host || typeof host.appendChild !== 'function') return;

  const container = document.createElement('div');
  container.className = 'arcade-fx-node arcade-confetti-layer';
  container.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:1000005;overflow:hidden;';
  container.setAttribute('aria-hidden', 'true');
  host.appendChild(container);
  _confettiContainers.add(container);

  const colors = ['#f43f5e', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#facc15'];
  const shapes = ['ribbon', 'circle', 'star'];
  const particleCount = 72;
  const starClip =
    'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)';

  const particles = [];

  for (let i = 0; i < particleCount; i++) {
    const p = document.createElement('div');
    const color = colors[i % colors.length];
    const shape = shapes[i % shapes.length];
    const baseSize = 9 + Math.random() * 10;
    const width = shape === 'ribbon' ? baseSize * 0.65 : baseSize;
    const height = shape === 'ribbon' ? baseSize * 1.75 : baseSize;
    const startX = Math.random() * 100;
    const drift = (Math.random() - 0.5) * 220;
    const startRot = Math.random() * 360;
    const endRot = startRot + (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 420);
    const duration = 2.0 + Math.random() * 1.9;
    const delay = Math.random() * 0.45;

    let shapeCss = 'border-radius: 3px;';
    if (shape === 'circle') {
      shapeCss = 'border-radius: 9999px;';
    } else if (shape === 'star') {
      shapeCss = `clip-path: ${starClip};`;
    }

    p.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      width: ${width.toFixed(1)}px;
      height: ${height.toFixed(1)}px;
      background-color: ${color};
      ${shapeCss}
      opacity: 0.95;
      will-change: transform, opacity;
      transform: translate3d(${startX.toFixed(2)}vw, -24px, 0) rotate(${startRot.toFixed(0)}deg);
      transition: transform ${duration.toFixed(2)}s cubic-bezier(.16,.66,.34,1), opacity ${duration.toFixed(2)}s ease-out;
      transition-delay: ${delay.toFixed(2)}s;
    `;
    container.appendChild(p);
    particles.push({ el: p, startX, drift, endRot });
  }

  const triggerFall = () => {
    if (!container.isConnected) return;
    for (let i = 0; i < particles.length; i++) {
      const item = particles[i];
      item.el.style.transform = `translate3d(calc(${item.startX.toFixed(2)}vw + ${item.drift.toFixed(1)}px), 106vh, 0) rotate(${item.endRot.toFixed(0)}deg)`;
      item.el.style.opacity = '0';
    }
  };

  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    const outerRaf = window.requestAnimationFrame(() => {
      _confettiRafs.delete(outerRaf);
      const innerRaf = window.requestAnimationFrame(() => {
        _confettiRafs.delete(innerRaf);
        triggerFall();
      });
      _confettiRafs.add(innerRaf);
    });
    _confettiRafs.add(outerRaf);
  } else {
    const fallTimer = setTimeout(() => {
      _confettiTimers.delete(fallTimer);
      triggerFall();
    }, 20);
    _confettiTimers.add(fallTimer);
  }

  const removeTimer = setTimeout(() => {
    _confettiTimers.delete(removeTimer);
    _confettiContainers.delete(container);
    if (container.parentNode) container.remove();
  }, 4600);
  _confettiTimers.add(removeTimer);
}
