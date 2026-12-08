class AudioProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufferSize = 4096;
    this.buffer = new Float32Array(this.bufferSize);
    this.offset = 0;
  }

  floatTo16BitPCM(input) {
    const buffer = new ArrayBuffer(input.length * 2);
    const view = new DataView(buffer);
    const GAIN = 1.0; 
    for (let i = 0; i < input.length; i++) {
      let s = Math.max(-1, Math.min(1, input[i] * GAIN));
      // Skriv som 16-bit Signed Integer, Little Endian (true)
      view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    return buffer;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (input.length > 0) {
      const channelData = input[0];
      
      for (let i = 0; i < channelData.length; i++) {
        this.buffer[this.offset++] = channelData[i];
        
        if (this.offset >= this.bufferSize) {
          // KONVERTER HER før melding sendes
          const int16Buffer = this.floatTo16BitPCM(this.buffer);
          this.port.postMessage(int16Buffer, [int16Buffer]); // Transferable for ytelse
          this.offset = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('audio-processor', AudioProcessor);