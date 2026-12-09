import { openMic as openMicStream, quietMic } from '@/lib/micStream';
import type { DjEngine } from './engine';

/**
 * Client 2026-12-09: the Moon radio magic uses the old Venus DJ booth as it is (DjConsole on a DjEngine). This is the
 * show around it — the same parts as lib/venus/booth.ts's recorder, on the engine's own context:
 *
 *   engine (decks, pads) ─▶ post ─▶ speakers
 *                              └──▶ show ─▶ MediaRecorder (the radio work)
 *   mic ─▶ voice ────────────────────▶ show            (never to the speakers: the host doesn't hear themself)
 *   one-shots (Bati's lines, kororin voices) ─▶ fx ─▶ speakers + show
 */
export class EngineShow {
  readonly ctx: AudioContext;
  micLevel = 0;
  speaking = false;
  private readonly show: MediaStreamAudioDestinationNode;
  private readonly voice: GainNode;
  private readonly fx: GainNode;
  private readonly meter: AnalyserNode;
  private mic: MediaStream | null = null;
  private micNode: MediaStreamAudioSourceNode | null = null;
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private recStarted = 0;
  private raf = 0;
  private lastSpeech = 0;
  private readonly buf = new Float32Array(1024);

  constructor(readonly engine: DjEngine) {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    // play-and-record keeps the music playing while the microphone is open (iOS)
    if (nav.audioSession) nav.audioSession.type = 'play-and-record';
    this.ctx = engine.ctx;
    this.show = this.ctx.createMediaStreamDestination();
    engine.post.connect(this.show);
    this.voice = this.ctx.createGain();
    this.voice.connect(this.show);
    this.fx = this.ctx.createGain();
    this.fx.connect(this.ctx.destination);
    this.fx.connect(this.show);
    this.meter = this.ctx.createAnalyser();
    this.meter.fftSize = 2048;
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = () => {
    if (this.micNode) {
      this.meter.getFloatTimeDomainData(this.buf);
      let sum = 0;
      for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
      const rms = Math.sqrt(sum / this.buf.length);
      this.micLevel = Math.min(1, rms * 8);
      if (rms > 0.035) this.lastSpeech = this.ctx.currentTime;
      this.speaking = this.ctx.currentTime - this.lastSpeech < 0.45;
    }
    this.raf = requestAnimationFrame(this.tick);
  };

  async openMic(): Promise<void> {
    if (this.mic) return;
    this.mic = await openMicStream();
    this.micNode = this.ctx.createMediaStreamSource(this.mic);
    this.micNode.connect(this.voice);
    this.micNode.connect(this.meter);
  }

  closeMic() {
    this.micNode?.disconnect();
    this.micNode = null;
    if (this.mic) quietMic();
    this.mic = null;
    this.micLevel = 0;
    this.speaking = false;
  }

  /** a decoded sound once, heard and into the show */
  playBuffer(buf: AudioBuffer, volume = 1): Promise<void> {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(this.fx);
    return new Promise((done) => {
      src.onended = () => {
        g.disconnect();
        done();
      };
      src.start();
    });
  }

  playPcm(samples: Float32Array, sampleRate: number, volume = 1): Promise<void> {
    if (!samples.length) return Promise.resolve();
    const b = this.ctx.createBuffer(1, samples.length, sampleRate);
    b.getChannelData(0).set(samples);
    return this.playBuffer(b, volume);
  }

  async decode(url: string): Promise<AudioBuffer | null> {
    try {
      return await this.ctx.decodeAudioData(await (await fetch(url)).arrayBuffer());
    } catch {
      return null;
    }
  }

  get recording() {
    return !!this.rec;
  }

  elapsed() {
    return this.rec ? (performance.now() - this.recStarted) / 1000 : 0;
  }

  startRecording() {
    if (this.rec) return;
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
    this.rec = new MediaRecorder(this.show.stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 96_000 });
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.start(1000);
    this.recStarted = performance.now();
  }

  stopRecording(): Promise<{ blob: Blob; seconds: number }> {
    const rec = this.rec;
    if (!rec) return Promise.reject(new Error('not recording'));
    const seconds = this.elapsed();
    return new Promise((resolve) => {
      rec.onstop = () => {
        const type = (rec.mimeType || 'audio/webm').split(';')[0];
        resolve({ blob: new Blob(this.chunks, { type }), seconds });
        this.rec = null;
        this.chunks = [];
      };
      rec.stop();
    });
  }

  close() {
    cancelAnimationFrame(this.raf);
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
    this.rec = null;
    this.closeMic();
    try {
      this.engine.post.disconnect(this.show);
    } catch {
      /* already gone */
    }
  }
}
