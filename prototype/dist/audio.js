// Original generative score: an evolving minor-key expedition theme.
// No external recordings or network requests. Audio starts only after a user gesture.
export const DEVELOPMENT_AUDIO_MUTED = true;
export class Soundscape {
  constructor(){this.context=null;this.music=false;this.effects=false;this.volume=0;this.timer=null;this.step=0;this.next=0;this.lastEffect=0;if(DEVELOPMENT_AUDIO_MUTED){this.persist();return;}try{const prefs=JSON.parse(localStorage.getItem('lazy-starcraft-audio')||'{}');this.volume=Number.isFinite(prefs.volume)?Math.min(1,Math.max(0,prefs.volume)):.45;this.effects=prefs.effects!==false;}catch{}}
  async init(){
    if(DEVELOPMENT_AUDIO_MUTED)return;
    if(!this.context){const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('此浏览器不支持音频');const c=this.context=new Audio();this.master=c.createGain();this.master.gain.value=DEVELOPMENT_AUDIO_MUTED?0:.65;this.master.connect(c.destination);this.musicGain=c.createGain();this.musicGain.gain.value=0;this.musicLevel=c.createGain();this.musicLevel.gain.value=this.volume;this.fxGain=c.createGain();this.fxGain.gain.value=.36;this.musicGain.connect(this.musicLevel);this.musicLevel.connect(this.master);this.fxGain.connect(this.master);
      const delay=c.createDelay(2);delay.delayTime.value=.535;const feedback=c.createGain();feedback.gain.value=.28;const wet=c.createGain();wet.gain.value=.28;delay.connect(feedback);feedback.connect(delay);delay.connect(wet);wet.connect(this.musicGain);this.delay=delay;
      const buffer=c.createBuffer(2,c.sampleRate*2.8,c.sampleRate);for(let channel=0;channel<2;channel++){const data=buffer.getChannelData(channel);for(let i=0;i<data.length;i++)data[i]=(Math.random()*2-1)*Math.pow(1-i/data.length,3)*.3;}const reverb=c.createConvolver();reverb.buffer=buffer;const reverbGain=c.createGain();reverbGain.gain.value=.25;reverb.connect(reverbGain);reverbGain.connect(this.musicGain);this.reverb=reverb;
    }
    await this.context.resume();if(this.context.state!=='running')throw Error('请再点击一次开启配乐');
  }
  persist(){try{localStorage.setItem('lazy-starcraft-audio',JSON.stringify({volume:this.volume,effects:this.effects}));}catch{}}
  setVolume(v){if(DEVELOPMENT_AUDIO_MUTED)v=0;this.volume=Math.min(1,Math.max(0,v));if(this.context)this.musicLevel.gain.setTargetAtTime(this.volume,this.context.currentTime,.1);this.persist();}
  setEffects(v){this.effects=!DEVELOPMENT_AUDIO_MUTED&&!!v;this.persist();}
  async toggleMusic(){
    if(DEVELOPMENT_AUDIO_MUTED){this.music=false;this.setVolume(0);this.setEffects(false);return false;}
    await this.init();this.music=!this.music;const c=this.context;
    this.musicGain.gain.cancelScheduledValues(c.currentTime);this.musicGain.gain.setTargetAtTime(this.music?1:0,c.currentTime,this.music?.6:.1);
    clearInterval(this.timer);this.timer=null;
    if(this.music){this.next=c.currentTime+.12;this.step=0;this.timer=setInterval(()=>this.schedule(),100);this.schedule();}
    return this.music;
  }
  note(midi,start,duration,volume=.04,type='sine',bus='music',detune=0,cutoff=1600){
    if(DEVELOPMENT_AUDIO_MUTED)return;
    const c=this.context,o=c.createOscillator(),g=c.createGain(),f=c.createBiquadFilter();o.type=type;o.frequency.value=440*Math.pow(2,(midi-69)/12);o.detune.value=detune;f.type='lowpass';f.frequency.value=cutoff;
    g.gain.setValueAtTime(0,start);g.gain.linearRampToValueAtTime(volume,start+Math.min(.18,duration*.2));g.gain.exponentialRampToValueAtTime(Math.max(.0001,volume*.55),start+duration*.6);g.gain.exponentialRampToValueAtTime(.0001,start+duration);o.connect(f);f.connect(g);g.connect(bus==='music'?this.musicGain:this.fxGain);if(bus==='music'){g.connect(this.delay);g.connect(this.reverb);}o.start(start);o.stop(start+duration+.03);o.onended=()=>{o.disconnect();f.disconnect();g.disconnect();};
  }
  schedule(){
    if(DEVELOPMENT_AUDIO_MUTED||!this.music||!this.context||this.context.state!=='running')return;const now=this.context.currentTime,stepLength=60/84/2;
    if(this.next<now-.2)this.next=now+.05;
    while(this.next<now+.25){const n=this.step,bar=Math.floor(n/16),roots=[48,44,51,46,48,43,44,46],root=roots[bar%8],t=this.next;
      if(n%16===0){for(const [i,interval]of[0,7,10,14].entries()){this.note(root+interval,t,6.4,.028,'triangle','music',i%2?4:-4,1000);this.note(root+interval+12,t+.07,6,.008,'sine');}this.note(root-12,t,5.5,.06,'sine','music',0,400);}
      if(n%4===0){const pattern=[0,7,12,10,14,7,10,5],interval=pattern[(Math.floor(n/4)+Math.floor(bar/8))%8];this.note(root+24+interval,t,1.5,.025,'sine','music',0,2400);}
      if(bar%4>=2&&n%2===0){const interval=[0,7,10,7][n/2%4];this.note(root+12+interval,t,.32,.012,'triangle','music',0,1800);}
      if(n%8===0)this.note(root-12,t,.35,.08,'sine','music',0,220);
      this.next+=stepLength;this.step++;
    }
  }
  async effect(kind){
    if(DEVELOPMENT_AUDIO_MUTED||!this.effects)return;try{await this.init();const c=this.context,t=c.currentTime;if(t-this.lastEffect<.06)return;this.lastEffect=t;
      if(kind==='strike'){this.note(36,t,.8,.16,'sawtooth','fx',0,350);this.note(84,t,.35,.06,'sine','fx');}
      else if(kind==='conquest'){[60,64,67,72].forEach((n,i)=>this.note(n,t+i*.12,.8,.06,'triangle','fx'));}
      else if(kind==='shield'||kind==='surge'){[60,67,72].forEach((n,i)=>this.note(n,t+i*.08,.7,.045,'sine','fx'));}
      else if(kind==='build'){this.note(48,t,.15,.08,'triangle','fx');this.note(67,t+.12,.3,.045,'sine','fx');}
      else {this.note(69,t,.09,.03,'sine','fx');this.note(76,t+.06,.12,.02,'sine','fx');}
    }catch{/* Muted/unsupported audio must never interrupt gameplay. */}
  }
  battle(kind,x=480){
    if(DEVELOPMENT_AUDIO_MUTED||!this.effects||!this.context||this.context.state!=='running')return;
    const c=this.context,t=c.currentTime;this.lastBattle??={};if(t-(this.lastBattle[kind]||0)<(kind==='rifle'?.065:.12))return;this.lastBattle[kind]=t;
    if(!this.noise){this.noise=c.createBuffer(1,Math.ceil(c.sampleRate*.3),c.sampleRate);const data=this.noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;}
    const source=c.createBufferSource(),filter=c.createBiquadFilter(),gain=c.createGain(),pan=c.createStereoPanner();source.buffer=this.noise;filter.type='bandpass';filter.frequency.value=kind==='rifle'?1850:kind==='acid'?570:330;filter.Q.value=.65;pan.pan.value=Math.max(-.7,Math.min(.7,(x-480)/600));
    const duration=kind==='rifle'?.075:.19,volume=kind==='rifle'?.045:.08;gain.gain.setValueAtTime(volume,t);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    source.connect(filter);filter.connect(gain);gain.connect(pan);pan.connect(this.fxGain);source.start(t);source.stop(t+duration);source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();pan.disconnect();};
    const thump=c.createOscillator(),envelope=c.createGain();thump.frequency.setValueAtTime(kind==='rifle'?105:75,t);thump.frequency.exponentialRampToValueAtTime(35,t+duration);envelope.gain.setValueAtTime(volume*.45,t);envelope.gain.exponentialRampToValueAtTime(.0001,t+duration);thump.connect(envelope);envelope.connect(this.fxGain);thump.start(t);thump.stop(t+duration);thump.onended=()=>{thump.disconnect();envelope.disconnect();};
  }
  dispose(){clearInterval(this.timer);this.timer=null;if(this.context)this.context.close();}
}
