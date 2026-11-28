/* global AudioWorkletProcessor, registerProcessor */
class LecturePcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.samples = new Int16Array(2048);
    this.offset = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    for (const value of channel) {
      const sample = Math.max(-1, Math.min(1, value));
      this.samples[this.offset++] = Math.round(
        sample * (sample < 0 ? 32768 : 32767),
      );
      if (this.offset === this.samples.length) {
        this.port.postMessage(this.samples.buffer, [this.samples.buffer]);
        this.samples = new Int16Array(2048);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("lecture-pcm", LecturePcmProcessor);
