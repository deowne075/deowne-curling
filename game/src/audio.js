// The ice's own sound: no files, no assets — every cue is a short WebAudio synthesis,
// built when the first throw happens so the browser's autoplay rules are already warm.
// A mute flag keeps the shot scenes silent (a screenshot takes no noise) while the
// live game keeps its clacks and the broom's swish.
export function createAudio(muted) {
  let ctx = null;
  const flags = { muted: !!muted };

  function ensure() {
    if (flags.muted) return null;
    if (ctx === null) {
      try {
        ctx = new window.AudioContext();
      } catch {
        flags.muted = true;
        return null;
      }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  /** A short filtered noise burst: the body of a stone on stone, a clack. */
  function noiseBurst(ac, duration, freq, gain) {
    const size = Math.max(1, Math.floor(ac.sampleRate * duration));
    const buffer = ac.createBuffer(1, size, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / size);
    }
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.9;
    const amp = ac.createGain();
    amp.gain.value = gain;
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ac.destination);
    source.start();
  }

  /** A single struck string, the way a hammer hits: one decaying sine. */
  function tone(ac, frequency, duration, gain) {
    const osc = ac.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const amp = ac.createGain();
    amp.gain.setValueAtTime(gain, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + duration);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + duration);
  }

  /** The sweep the broom makes over the pebbles: a long, soft, high-passed wash. */
  function sweep(ac) {
    const size = Math.max(1, Math.floor(ac.sampleRate * 0.5));
    const buffer = ac.createBuffer(1, size, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 2400;
    const amp = ac.createGain();
    amp.gain.setValueAtTime(0.14, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.5);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ac.destination);
    source.start();
  }

  function play(name) {
    const ac = ensure();
    if (ac === null) return;
    switch (name) {
      case 'throw':
        noiseBurst(ac, 0.09, 320, 0.5);
        tone(ac, 70, 0.18, 0.3);
        break;
      case 'hit':
        noiseBurst(ac, 0.05, 900, 0.8);
        tone(ac, 190, 0.22, 0.4);
        break;
      case 'end':
        tone(ac, 392, 0.4, 0.25);
        tone(ac, 523.25, 0.6, 0.25);
        break;
      case 'sweep':
        sweep(ac);
        break;
      case 'over':
        tone(ac, 523.25, 0.5, 0.3);
        tone(ac, 659.25, 0.8, 0.25);
        break;
      default:
        break;
    }
  }

  return {
    play,
    resume() {
      ensure();
    },
    setMuted(value) {
      flags.muted = value;
    },
  };
}

/** No sound at all: the shot scenes and anything opened with ?mute. */
export function createMutedAudio() {
  const noop = () => {};
  return { play: noop, resume: noop, setMuted: noop };
}
