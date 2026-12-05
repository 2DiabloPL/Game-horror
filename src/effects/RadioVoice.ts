/**
 * Brzmienie krótkofalówki: wąskie pasmo głosu, lekkie przesterowanie, szum
 * w tle oraz „kssh” na początku i końcu transmisji. Efekt jest wyrenderowany
 * raz (OfflineAudioContext) i buforowany, więc odtwarzanie niczym się nie różni.
 */
export const RADIO_LEAD = 0.14;
export const RADIO_TAIL = 0.24;

export function radioTiming(duration: number, sampleRate: number) {
  const voiceEnd = RADIO_LEAD + duration;
  return { voiceEnd, frames: Math.ceil((voiceEnd + RADIO_TAIL) * sampleRate) };
}

function softClip(amount: number): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

/** Zwraca nowy bufor mono z głosem „przez krótkofalówkę”. */
export async function radioize(voice: AudioBuffer): Promise<AudioBuffer> {
  const { voiceEnd, frames } = radioTiming(voice.duration, voice.sampleRate);
  const context = new OfflineAudioContext(1, frames, voice.sampleRate);

  const source = context.createBufferSource();
  source.buffer = voice;
  const highpass = new BiquadFilterNode(context, { type: 'highpass', frequency: 380 });
  const lowpass = new BiquadFilterNode(context, { type: 'lowpass', frequency: 3000 });
  const presence = new BiquadFilterNode(context, {
    type: 'peaking',
    frequency: 1800,
    Q: 1,
    gain: 5,
  });
  const drive = new WaveShaperNode(context, { curve: softClip(3), oversample: '2x' });
  const makeup = new GainNode(context, { gain: 1.1 });
  source.connect(highpass).connect(lowpass).connect(presence).connect(drive).connect(makeup);
  makeup.connect(context.destination);
  source.start(RADIO_LEAD);

  const hiss = context.createBufferSource();
  const noise = context.createBuffer(1, frames, voice.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  hiss.buffer = noise;
  const band = new BiquadFilterNode(context, {
    type: 'bandpass',
    frequency: 1700,
    Q: 0.45,
  });
  // Trzaski: głośność szumu skacze losowo kilkadziesiąt razy na sekundę.
  const crackle = new GainNode(context, { gain: 1 });
  const wobble = new Float32Array(Math.max(2, Math.ceil(voiceEnd * 40)));
  for (let i = 0; i < wobble.length; i++) wobble[i] = 0.55 + Math.random() * 0.9;
  crackle.gain.setValueCurveAtTime(wobble, 0, voiceEnd);
  const level = new GainNode(context, { gain: 0 });
  const g = level.gain;
  // Początek transmisji: krótki wybuch szumu opadający do tła.
  g.setValueAtTime(0.0, 0);
  g.linearRampToValueAtTime(0.2, 0.012);
  g.setValueAtTime(0.2, RADIO_LEAD * 0.7);
  g.linearRampToValueAtTime(0.045, RADIO_LEAD + 0.03);
  // Koniec transmisji: „kssh” po ostatnim słowie.
  g.setValueAtTime(0.045, voiceEnd);
  g.linearRampToValueAtTime(0.2, voiceEnd + 0.015);
  g.setTargetAtTime(0, voiceEnd + 0.05, 0.05);
  hiss.connect(band).connect(crackle).connect(level).connect(context.destination);
  hiss.start(0);

  return context.startRendering();
}
