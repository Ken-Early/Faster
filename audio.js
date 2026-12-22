// All voices are synthesized locally. The context is opened by a user gesture.
export class Sound {
  muted = false;

  unlock() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return;
    if (!this.ctx) {
      const c = this.ctx = new Context();
      this.bus = c.createGain();
      this.bus.gain.value = this.muted ? 0 : 0.52;
      this.bus.connect(c.destination);

      // The same noise bed feeds independent road, spray and impact filters.
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; ++i) samples[i] = Math.random() * 2 - 1;
      this.motor = this.voice('triangle', 55);
      this.fan = this.voice('sawtooth', 110);
      this.wind = this.voice('noise', 400);
      this.surface = this.voice('noise', 800);
      this.jet = this.voice('noise', 250);
      this.jet.filter.Q.value = 2;
      this.fan.filter.frequency.value = 460;
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  mute(value) {
    this.muted = !!value;
    if (this.bus) this.bus.gain.setTargetAtTime(this.muted ? 0 : 0.52, this.ctx.currentTime, 0.015);
  }

  voice(type, hz, start = this.ctx.currentTime) {
    const c = this.ctx;
    const noise = type === 'noise';
    const src = noise ? c.createBufferSource() : c.createOscillator();
    const filter = c.createBiquadFilter();
    filter.type = noise ? 'bandpass' : 'lowpass';
    filter.Q.value = 0.7;
    if (noise) {
      src.buffer = this.noise;
      src.loop = true;
    } else {
      src.type = type;
      filter.frequency.value = 5200;
    }
    const pitch = noise ? filter.frequency : src.frequency;
    pitch.value = hz;
    const gain = c.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.bus);
    src.start(start);
    return { src, filter, pitch, level: gain.gain };
  }

  update(speed, wet, boost, type, running, drift, air) {
    if (this.ctx?.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Audio automation interpolates between targets, even on high refresh displays.
    if (t < this.nextUpdate && running === this.running) return;
    this.nextUpdate = t + 1/60;
    this.running = running;
    const v = Math.min(1.2, Math.abs(speed || 0) / 32);
    const sled = type === 'bellows';
    const rpm = (sled ? 41 : 53) + v * (sled ? 53 : 85) + (boost ? 21 : 0);
    const set = (voice, pitch, level) => {
      voice.pitch.setTargetAtTime(pitch, t, 0.085);
      voice.level.setTargetAtTime(running ? level : 0, t, 0.045);
    };
    // Slightly off-harmonic fan blades add a slow beat as the motor winds up.
    set(this.motor, rpm, 0.047 + v * 0.071);
    set(this.fan, rpm * (sled ? 1.51 : 2.02), 0.014 + v * 0.035);
    set(this.wind, 235 + v * 415, v * 0.095);
    set(this.surface,wet?1650+600*drift:860+1350*drift+Math.sin(t*30)*130*drift,
      air?0:v*(wet?.15+.025*Math.sin(t*9):.054)+.19*drift);
    set(this.jet, 340 + 940 * v, boost ? 0.19 : 0);
  }

  cue(name) {
    if (this.ctx?.state !== 'running' || this.muted) return;
    const t = this.ctx.currentTime;
    const play = (type, hz, endHz, duration, level, delay = 0) => {
      const start = t + delay;
      const end = start + duration;
      const voice = this.voice(type, hz, start);
      voice.pitch.setValueAtTime(hz, start);
      voice.pitch.exponentialRampToValueAtTime(endHz, end);
      voice.level.setValueAtTime(0, start);
      voice.level.linearRampToValueAtTime(level, start + 0.008);
      voice.level.exponentialRampToValueAtTime(0.0001, end);
      voice.src.stop(end + 0.01);
    };
    const notes = (frequencies, spacing, duration) => {
      frequencies.forEach((hz, i) => {
        play('sine', hz, hz, duration, 0.23, spacing * i);
        play('triangle', hz / 2, hz / 2, duration, 0.13, spacing * i);
      });
    };
    switch (name) {
      case 'select': play('triangle', 390, 650, 0.11, 0.22); break;
      case 'tick': notes([494], 0, 0.24); break;
      case 'go': notes([988, 1480], 0.07, 0.55); break;
      case 'badge': notes([880, 1319, 1760], .065, .36); break;
      case 'penalty': notes([370, 262, 175], .105, .43); break;
      case 'bones':
        for(let j=0;j<6;j++)play('triangle',970-j*106,210+j*53,.07,.18,j*.042)
        break;
      case 'hit':
        if (t - this.lastHit < 0.135) break;
        this.lastHit = t;
        play('noise', 2450, 110, 0.33, 0.43);
        play('triangle', 147, 36, 0.3, 0.37);
        break;
      case 'land': play('triangle',119,35,.21,.32);play('noise',710,95,.19,.22);break;
      case 'charge': notes([740, 988], 0.08, 0.28); break;
      case 'ready': notes([587, 740, 1175], 0.11, 0.55); break;
      case 'boost':
        play('noise', 330, 3500, 0.67, 0.39);
        play('sine', 184, 41, 0.45, 0.27);
        break;
      case 'lap': notes([494, 622, 740], 0.09, 0.36); break;
      case 'finish': notes([370, 494, 622, 740, 988, 1480], 0.12, 0.72); break;
    }
  }
}
