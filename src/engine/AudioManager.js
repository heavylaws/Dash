// ============================================
// DASH — Audio Manager
// Beat detection & music sync via Web Audio API
// ============================================

export class AudioManager {
  constructor() {
    this.context = null;
    this.analyser = null;
    this.gainNode = null;
    this.sfxGain = null;
    this.currentSource = null;
    this.isPlaying = false;
    this.bpm = 128;
    this.beatInterval = 60 / this.bpm;
    this.lastBeatTime = 0;
    this.beatCount = 0;
    this.onBeat = null; // callback(beatCount, intensity)
    
    this._frequencyData = null;
    this._timeData = null;
    this._bassEnergy = 0;
    this._midEnergy = 0;
    this._trebleEnergy = 0;
    this._beatThreshold = 1.2;
    this._beatDecay = 0.98;
    this._beatCutoff = 0;
    this._lastBassEnergy = 0;
    
    this.musicVolume = 0.7;
    this.sfxVolume = 0.8;
    
    // Preloaded audio buffers
    this._buffers = {};
    this._sfxBuffers = {};
  }

  async init() {
    this.context = new (window.AudioContext || window.webkitAudioContext)();
    
    // Main gain
    this.gainNode = this.context.createGain();
    this.gainNode.gain.value = this.musicVolume;
    
    // SFX gain
    this.sfxGain = this.context.createGain();
    this.sfxGain.gain.value = this.sfxVolume;
    this.sfxGain.connect(this.context.destination);
    
    // Analyser for beat detection
    this.analyser = this.context.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.8;
    
    this.gainNode.connect(this.analyser);
    this.analyser.connect(this.context.destination);
    
    this._frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
    this._timeData = new Uint8Array(this.analyser.frequencyBinCount);
  }

  async resume() {
    if (this.context && this.context.state === 'suspended') {
      await this.context.resume();
    }
  }

  // Generate a procedural synthwave track
  generateProceduralTrack(bpm = 128, durationSeconds = 180) {
    this.bpm = bpm;
    this.beatInterval = 60 / bpm;
    
    const sampleRate = this.context.sampleRate;
    const length = sampleRate * durationSeconds;
    const buffer = this.context.createBuffer(2, length, sampleRate);
    const leftChannel = buffer.getChannelData(0);
    const rightChannel = buffer.getChannelData(1);
    
    const beatSamples = (60 / bpm) * sampleRate;
    
    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const beatPos = (i % beatSamples) / beatSamples;
      const barPos = ((i % (beatSamples * 4)) / (beatSamples * 4));
      const currentBeat = Math.floor(i / beatSamples) % 4;
      
      let sample = 0;
      
      // Kick drum on each beat
      if (beatPos < 0.08) {
        const kickEnv = Math.exp(-beatPos * 40);
        const kickFreq = 60 + 200 * Math.exp(-beatPos * 30);
        sample += Math.sin(2 * Math.PI * kickFreq * t) * kickEnv * 0.5;
      }
      
      // Snare on beats 2 and 4
      if ((currentBeat === 1 || currentBeat === 3) && beatPos < 0.06) {
        const snareEnv = Math.exp(-beatPos * 50);
        const noise = (Math.random() * 2 - 1);
        sample += noise * snareEnv * 0.2;
        sample += Math.sin(2 * Math.PI * 200 * t) * snareEnv * 0.15;
      }

      // Hi-hat pattern (8th notes)
      const eighthPos = (i % (beatSamples / 2)) / (beatSamples / 2);
      if (eighthPos < 0.02) {
        const hatEnv = Math.exp(-eighthPos * 100);
        sample += (Math.random() * 2 - 1) * hatEnv * 0.08;
      }
      
      // Bass synth — arpeggiated
      const bassNotes = [55, 55, 73.42, 65.41]; // A1, A1, D2, C2
      const bassNote = bassNotes[currentBeat];
      const bassEnv = Math.exp(-beatPos * 3) * 0.8 + 0.2;
      sample += (Math.sin(2 * Math.PI * bassNote * t) * 0.7 + 
                 Math.sin(2 * Math.PI * bassNote * 2 * t) * 0.2) * bassEnv * 0.25;
      
      // Pad synth — evolving chords
      const padNotes = [220, 261.63, 329.63]; // A, C, E (Am chord)
      const padLFO = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.2 * t);
      for (const freq of padNotes) {
        const padSaw = ((t * freq) % 1) * 2 - 1;
        const padSaw2 = ((t * freq * 1.005) % 1) * 2 - 1; // Slight detune
        sample += (padSaw + padSaw2) * 0.03 * padLFO;
      }
      
      // Lead arp — 16th notes
      const sixteenthSamples = beatSamples / 4;
      const sixteenthPos = (i % sixteenthSamples) / sixteenthSamples;
      const arpNotes = [440, 523.25, 659.25, 880, 659.25, 523.25, 440, 329.63,
                        392, 493.88, 587.33, 783.99, 587.33, 493.88, 392, 329.63];
      const arpIndex = Math.floor((i / sixteenthSamples)) % arpNotes.length;
      const arpFreq = arpNotes[arpIndex];
      const arpEnv = Math.exp(-sixteenthPos * 8);
      const arpSaw = ((t * arpFreq) % 1) * 2 - 1;
      // Simple low-pass filter emulation
      const arpFiltered = arpSaw * Math.min(1, arpEnv * 2);
      sample += arpFiltered * arpEnv * 0.1;
      
      // Master mix
      sample = Math.tanh(sample * 1.5); // Soft clipping
      
      // Slight stereo widening
      leftChannel[i] = sample * 0.95 + (Math.random() * 2 - 1) * 0.002;
      rightChannel[i] = sample * 0.95 + (Math.random() * 2 - 1) * 0.002;
    }
    
    return buffer;
  }

  playBuffer(buffer, loop = true) {
    this.stop();
    
    this.currentSource = this.context.createBufferSource();
    this.currentSource.buffer = buffer;
    this.currentSource.loop = loop;
    this.currentSource.connect(this.gainNode);
    this.currentSource.start(0);
    this.isPlaying = true;
    this.lastBeatTime = this.context.currentTime;
  }

  stop() {
    if (this.currentSource) {
      try {
        this.currentSource.stop();
      } catch (e) { /* already stopped */ }
      this.currentSource.disconnect();
      this.currentSource = null;
    }
    this.isPlaying = false;
  }

  // Play a quick SFX
  playSFX(type) {
    if (!this.context) return;
    
    const osc = this.context.createOscillator();
    const env = this.context.createGain();
    osc.connect(env);
    env.connect(this.sfxGain);
    
    const now = this.context.currentTime;
    
    switch (type) {
      case 'coin':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(1760, now + 0.08);
        env.gain.setValueAtTime(0.15, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
        
      case 'jump':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(200, now);
        osc.frequency.exponentialRampToValueAtTime(600, now + 0.12);
        env.gain.setValueAtTime(0.12, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
        break;
        
      case 'hit':
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(30, now + 0.3);
        env.gain.setValueAtTime(0.25, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
        break;
        
      case 'powerup':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(1200, now + 0.2);
        env.gain.setValueAtTime(0.15, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.3);
        
        // Harmony note
        const osc2 = this.context.createOscillator();
        const env2 = this.context.createGain();
        osc2.connect(env2);
        env2.connect(this.sfxGain);
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(600, now + 0.05);
        osc2.frequency.exponentialRampToValueAtTime(1800, now + 0.25);
        env2.gain.setValueAtTime(0.1, now + 0.05);
        env2.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc2.start(now + 0.05);
        osc2.stop(now + 0.35);
        break;
        
      case 'slide':
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, now);
        osc.frequency.exponentialRampToValueAtTime(200, now + 0.1);
        env.gain.setValueAtTime(0.08, now);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
        break;
    }
  }

  // Analyse frequency data for beat detection
  update(deltaTime) {
    if (!this.analyser || !this.isPlaying) return;
    
    this.analyser.getByteFrequencyData(this._frequencyData);
    
    const binCount = this._frequencyData.length;
    
    // Calculate energy in frequency bands
    let bassSum = 0, midSum = 0, trebleSum = 0;
    const bassEnd = Math.floor(binCount * 0.1);     // 0-10% = bass
    const midEnd = Math.floor(binCount * 0.4);      // 10-40% = mids
    
    for (let i = 0; i < binCount; i++) {
      const val = this._frequencyData[i] / 255;
      if (i < bassEnd) bassSum += val;
      else if (i < midEnd) midSum += val;
      else trebleSum += val;
    }
    
    this._bassEnergy = bassSum / bassEnd;
    this._midEnergy = midSum / (midEnd - bassEnd);
    this._trebleEnergy = trebleSum / (binCount - midEnd);
    
    // Beat detection via bass energy spikes
    this._beatCutoff *= this._beatDecay;
    
    if (this._bassEnergy > this._beatCutoff && this._bassEnergy > 0.3) {
      this._beatCutoff = this._bassEnergy * this._beatThreshold;
      this.beatCount++;
      if (this.onBeat) {
        this.onBeat(this.beatCount, this._bassEnergy);
      }
    }
    
    this._lastBassEnergy = this._bassEnergy;
  }

  get bassEnergy() { return this._bassEnergy; }
  get midEnergy() { return this._midEnergy; }
  get trebleEnergy() { return this._trebleEnergy; }

  setMusicVolume(vol) {
    this.musicVolume = vol;
    if (this.gainNode) this.gainNode.gain.value = vol;
  }

  setSFXVolume(vol) {
    this.sfxVolume = vol;
    if (this.sfxGain) this.sfxGain.gain.value = vol;
  }

  dispose() {
    this.stop();
    if (this.context) {
      this.context.close();
    }
  }
}
