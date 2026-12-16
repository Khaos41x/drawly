// A soft wooden mallet in a small room, synthesized so there is no audio file.
// Each note is a pure tone with a brief upper partial that gives it the touch.
const NOTES = {
  // D, A and F♯ spread over two octaves: an open, resolved chord.
  done: [587.33, 880, 1479.98],
  // Two notes only: a sign, not an ending.
  mark: [880, 1174.66],
};
const STEP = 0.17;
const RING = 3.6;

export function scheduleChime(
  context: BaseAudioContext,
  kind: keyof typeof NOTES,
) {
  const begin = context.currentTime + 0.05;
  const output = context.createGain();
  output.gain.value = 0.22;
  output.connect(context.destination);

  const room = context.createConvolver();
  const length = Math.floor(context.sampleRate * 1.8);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++)
      data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 4;
  }
  room.buffer = impulse;
  const soften = context.createBiquadFilter();
  soften.type = "lowpass";
  soften.frequency.value = 2400;
  const wet = context.createGain();
  wet.gain.value = 0.35;
  room.connect(soften).connect(wet).connect(output);

  NOTES[kind].forEach((frequency, index) => {
    const at = begin + index * STEP;
    const partials = [
      { ratio: 1, level: 0.8 - index * 0.14, ring: RING },
      { ratio: 2, level: 0.1, ring: RING / 3 },
      { ratio: 3.93, level: 0.06, ring: 0.12 },
    ];
    for (const { ratio, level, ring } of partials) {
      const tone = context.createOscillator();
      const envelope = context.createGain();
      tone.frequency.value = frequency * ratio;
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(level, at + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + ring);
      tone.connect(envelope);
      envelope.connect(output);
      envelope.connect(room);
      tone.start(at);
      tone.stop(at + ring);
    }
  });
}

let context: AudioContext | null = null;
/** Browsers only allow sound after a gesture, so "Iniciar" prepares it. */
export function prepareChime() {
  try {
    context ??= new AudioContext();
    void context.resume().catch(() => undefined);
  } catch {
    // Without audio the visual notice still arrives.
  }
}
export function playChime(kind: keyof typeof NOTES) {
  prepareChime();
  if (context) scheduleChime(context, kind);
}
