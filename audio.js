const clips = {
  port:'audio/port.mp3', pines:'audio/pines.mp3',
  engine:'audio/engine.mp3', slide:'audio/slide.mp3', wash:'audio/wash.mp3', grit:'audio/grit.mp3',
  hit:'audio/hit.mp3', land:'audio/land.mp3', badge:'audio/badge.mp3',
  boost_spindle:'audio/boosts/KartJ.wav',
  boost_bellows:'audio/boosts/KartL.wav',
  boost_bike:'audio/boosts/KartK.wav',
  boost_miata:'audio/boosts/KartI.wav'
};
export class Sound {
  muted = false;
  musicOff = false;
  spectatorPaused = false;
  musicVolume = 1;
  samples = {};
  loops = {};
  tracks = {};
  rivals = new Map();

  clearRivals() {
    for(const voice of this.rivals.values()){
      for(const src of voice.sources)src.stop();
      voice.volume.disconnect();
    }
    this.rivals.clear();
    this.nextTraffic=0;
  }

  makeRival(id){
    const c=this.ctx, filter=c.createBiquadFilter(), pan=c.createStereoPanner(), volume=c.createGain();
    filter.channelCountMode='explicit';
    filter.channelCount=1;
    filter.Q.value=.35;
    volume.gain.value=0;
    filter.connect(pan).connect(volume).connect(this.bus);
    const voice={filter,pan,volume,sources:[]};
    for(const name of ['engine','slide','wash','grit']){
      const {buffer,gain}=this.samples[name];
      const src=c.createBufferSource(), level=c.createGain();
      src.buffer=buffer;
      src.loop=true;
      level.gain.value=0;
      src.connect(level).connect(filter);
      src.start(0,buffer.duration*((id+1)*.237%1));
      voice.sources.push(src);
      voice[name]={src,level,gain};
    }
    this.rivals.set(id,voice);
    return voice;
  }

  traffic(cars,models,seat,forward,right,running){
    if(this.ctx?.state!=='running'||!['engine','slide','wash','grit'].every(k=>this.samples[k]))return;
    const t=this.ctx.currentTime;
    if(!running){
      if(this.rivals.size)this.clearRivals();
      return;
    }
    if(t<this.nextTraffic)return;
    this.nextTraffic=t+1/45;
    const origin=models[seat].position;
    for(const car of cars){
      if(car.id===seat)continue;
      const model=models[car.id], p=model.position;
      const x=p.x-origin.x,z=p.z-origin.z,d=Math.hypot(x,z,p.y-origin.y);
      const audible=!car.left&&model.visible&&d<65;
      const voice=this.rivals.get(car.id)||(audible&&this.makeRival(car.id));
      if(!voice)continue;
      if(!audible){
        if(voice.time!==undefined)voice.volume.gain.setTargetAtTime(0,t,.05);
        voice.time=undefined;
        continue;
      }
      // Project around the driver's seat in the chase camera's horizontal frame.
      const side=(x*right.x+z*right.z)/Math.max(d,2);
      const behind=Math.max(0,-(x*forward.x+z*forward.z)/Math.max(d,1));
      const dt=t-voice.time;
      const closing=dt>0&&dt<.2?(voice.distance-d)/dt:0;
      const doppler=343/(343-(Math.abs(closing)<95?closing:0));
      voice.time=t;
      voice.distance=d;
      voice.pan.pan.setTargetAtTime(.91*side,t,.035);
      voice.filter.frequency.setTargetAtTime(900+10500*(1-d/65)**2*(1-.72*behind),t,.055);
      voice.volume.gain.setTargetAtTime(.76*(1-d/65)**2/(1+d/18),t,.045);
      const speed=Math.min(1.2,Math.abs(car.v)/60),fan=car.type==='bellows';
      const pitch=fan?.7:car.type==='bike'?1.42:car.type==='miata'?1.12:.96;
      const road=car.air?0:Math.min(1,speed*3);
      const mix=(track,rate,level)=>{
        track.src.playbackRate.setTargetAtTime(rate*doppler,t,.065);
        track.level.gain.setTargetAtTime(level*track.gain,t,.04);
      };
      // Keep passing engines above the driver's motor, taper to the normal mix by 24 m.
      const close=Math.max(0,1-d/24);
      const presence=1+1.55*close*close*(3-2*close);
      mix(voice.engine,pitch*(.68+.85*speed+(car.pulse>0?.19:0)),(.37+.34*speed)*presence);
      mix(voice.wash,.82+.4*speed,car.wet?road*.35:0);
      mix(voice.grit,.8+.5*speed,model.userData.loose&&!car.wet?road*.28:0);
      mix(voice.slide,.85+.23*speed,car.wet||fan||model.userData.loose?0:road*car.drift*.43);
    }
  }

  clipFor(name,type){
    return name==='boost' ? this.samples['boost_'+type] ?? this.samples.boost_spindle : this.samples[name];
  }

  rivalCue(id,name,type){
    const voice=this.rivals.get(id), clip=this.clipFor(name,type);
    if(!clip||voice?.time===undefined||this.muted)return;
    const t=this.ctx.currentTime;
    if(name==='hit'&&t-voice.lastHit<.25)return;
    if(name==='hit')voice.lastHit=t;
    const src=this.ctx.createBufferSource(), level=this.ctx.createGain();
    src.buffer=clip.buffer;
    level.gain.value=clip.gain*(name==='boost'?.62:.32);
    src.connect(level).connect(voice.filter);
    src.start();
  }

  async load(name,url) {
    const c=this.ctx;
    try {
      const buffer=await c.decodeAudioData(await (await fetch(url)).arrayBuffer());
      // Match perceived weight across recordings, with a ceiling for sharp transients.
      const data=buffer.getChannelData(0);
      let sum=0, peak=0;
      for(const x of data){sum+=x*x;peak=Math.max(peak,Math.abs(x))}
      const gain=Math.min(4,.94/peak,.16/Math.sqrt(sum/data.length));
      this.samples[name]={buffer,gain};
      if(name==='port'||name==='pines'){
        const src=c.createBufferSource(), volume=c.createGain();
        src.buffer=buffer;
        src.loop=true;
        volume.gain.value=0;
        src.connect(volume).connect(this.score);
        src.start();
        this.tracks[name]=volume.gain;
      }
      if(['engine','slide','wash','grit'].includes(name)){
        const src=c.createBufferSource(), volume=c.createGain();
        src.buffer=buffer;
        src.loop=true;
        volume.gain.value=0;
        src.connect(volume).connect(this.bus);
        src.start();
        this.loops[name]={src,volume,gain};
      }
    } catch(e){console.warn('Audio fallback',name,e.message)}
  }

  unlock() {
    if(this.spectatorPaused)return;
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return;
    if (!this.ctx) {
      const c = this.ctx = new Context();
      this.bus = c.createGain();
      this.bus.gain.value = this.muted ? 0 : 0.52;
      const limiter=c.createDynamicsCompressor();
      limiter.threshold.value=-9;
      limiter.knee.value=6;
      limiter.ratio.value=10;
      this.bus.connect(limiter).connect(c.destination);
      this.score=c.createGain();
      this.score.gain.value=0;
      this.score.connect(this.bus);
      for(const [name,url] of Object.entries(clips))this.load(name,url);

      // The same noise bed feeds independent road, spray and impact filters.
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const samples = this.noise.getChannelData(0);
      for (let i = 0; i < samples.length; ++i) samples[i] = Math.random() * 2 - 1;
      this.motor = this.voice('triangle', 55);
      this.fan = this.voice('sawtooth', 110);
      this.wind = this.voice('noise', 400);
      this.draftAir = this.voice('noise', 500);
      this.draftAir.filter.Q.value=3.2;
      this.surface = this.voice('noise', 800);
      this.fan.filter.frequency.value = 460;
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  pauseForSpectator(paused) {
    if(paused===this.spectatorPaused)return;
    this.spectatorPaused=paused;
    if(paused){
      this.resumeAfterSpectator=this.ctx?.state==='running';
      this.ctx?.suspend().catch(()=>{});
    }else if(this.resumeAfterSpectator){
      this.resumeAfterSpectator=false;
      this.ctx?.resume().catch(()=>{});
    }
  }

  mute(value) {
    this.muted = !!value;
    if (this.bus) this.bus.gain.setTargetAtTime(this.muted ? 0 : 0.52, this.ctx.currentTime, 0.015);
  }

  voice(type, hz, start = this.ctx.currentTime, output = this.bus) {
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
    src.connect(filter).connect(gain).connect(output);
    src.start(start);
    return { src, filter, pitch, level: gain.gain };
  }

  update(speed, wet, boost, type, running, drift, air, loose, forest, mode, draftCharge=0, draftFade=0) {
    if (this.ctx?.state !== 'running') return;
    const t = this.ctx.currentTime;
    // Audio automation interpolates between targets, even on high refresh displays.
    if (t < this.nextUpdate && running === this.running) return;
    this.nextUpdate = t + 1/60;
    this.running = running;
    this.music(mode,forest,boost);
    const v = Math.min(1.2, Math.abs(speed || 0) / 60);
    const sled = type === 'bellows';
    const road=air?0:Math.min(1,v*2.5);
    const loop=(name,rate,level)=>{
      const track=this.loops[name];
      if(!track)return;
      track.src.playbackRate.setTargetAtTime(rate,t,.09);
      track.volume.gain.setTargetAtTime(running?level*track.gain:0,t,.055);
    };
    loop('engine',(.68+v*.85+(boost?.19:0))*(sled?.73:type==='bike'?1.35:1),sled?.29:.42+.23*v);
    loop('wash',.82+v*.4,wet?road*.29:0);
    loop('grit',.8+v*.5,loose&&!wet?road*.26:0);
    loop('slide',.85+.23*v,wet||loose||sled?0:road*Math.min(1,drift)*.37);
    const rpm = (sled ? 41 : 53) + v * (sled ? 53 : 85) + (boost ? 21 : 0);
    const set = (voice, pitch, level) => {
      voice.pitch.setTargetAtTime(pitch, t, 0.085);
      voice.level.setTargetAtTime(running ? level : 0, t, 0.045);
    };
    // Slightly off-harmonic fan blades add a slow beat as the motor winds up.
    set(this.motor, rpm, this.loops.engine?.025+v*.032:0.047 + v * 0.071);
    set(this.fan, rpm * (sled ? 1.51 : 2.02), 0.014 + v * 0.035);
    set(this.wind, 235 + v * 415, v * 0.065);
    set(this.draftAir,540*2**(2*draftCharge),draftFade*(.24+.08*draftCharge));
    set(this.surface,wet?1650+600*drift:860+1350*drift+Math.sin(t*30)*130*drift,
      air?0:v*(wet?.065+.015*Math.sin(t*9):.045)+.10*drift);
  }

  music(mode,forest,boost){
    const t=this.ctx.currentTime;
    const active=mode==='race'||mode==='dock'||mode==='results';
    const level=mode==='race'?(boost?.58:.68):.32;
    const target=active&&!this.musicOff?(t<this.duckUntil?level*.8:level)*this.musicVolume:0;
    this.score.gain.setTargetAtTime(target,t,target ? .12 : .035);
    const selected=forest?'pines':'port';
    for(const [name,volume] of Object.entries(this.tracks)){
      volume.setTargetAtTime(name===selected?this.samples[name].gain:0,t,.18);
    }
  }

  cue(name, strength=1, type) {
    if (this.ctx?.state !== 'running' || this.muted) return;
    const t = this.ctx.currentTime;
    const clip=this.clipFor(name,type);
    if(clip){
      const impact=name==='hit'||name==='land';
      const repeat=impact&&t-this.lastImpact<.48;
      if(repeat&&t-this.lastImpact<.16)return;
      if(impact)this.lastImpact=t;
      const src=this.ctx.createBufferSource(), volume=this.ctx.createGain();
      src.buffer=clip.buffer;
      if(name==='hit'||name==='land')src.playbackRate.value=.93+Math.random()*.14;
      const level={boost:.76,land:.14+.26*strength,hit:.46,badge:.56}[name];
      volume.gain.value=clip.gain*level*(repeat?.58:1);
      src.connect(volume).connect(this.bus);
      src.start();
      if(!repeat&&name!=='land')this.duckUntil=t+.25;
      return;
    }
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
