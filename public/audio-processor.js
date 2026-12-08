const TARGET_SAMPLE_RATE = 16000;

class AudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / TARGET_SAMPLE_RATE;
    this.time = 0;
    this.chunkSize = 4096;
    this.chunk = new Float32Array(this.chunkSize);
    this.chunkIdx = 0;
  }

  flushChunk() {
    const copy = this.chunk.slice(0);
    this.port.postMessage(copy.buffer, [copy.buffer]);
    this.chunk = new Float32Array(this.chunkSize);
    this.chunkIdx = 0;
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input || input.length === 0) {
      return true;
    }

    if (Math.abs(this.ratio - 1) < 0.001) {
      for (let i = 0; i < input.length; i++) {
        this.chunk[this.chunkIdx++] = input[i];
        if (this.chunkIdx >= this.chunkSize) {
          this.flushChunk();
        }
      }
      return true;
    }

    const inLen = input.length;
    let t = this.time;
    while (t < inLen) {
      const idx = Math.floor(t);
      const frac = t - idx;
      const s0 = input[idx];
      const s1 = input[Math.min(idx + 1, inLen - 1)];
      this.chunk[this.chunkIdx++] = s0 + frac * (s1 - s0);
      if (this.chunkIdx >= this.chunkSize) {
        this.flushChunk();
      }
      t += this.ratio;
    }
    this.time = t - inLen;
    return true;
  }
}

registerProcessor('audio-processor', AudioProcessor);