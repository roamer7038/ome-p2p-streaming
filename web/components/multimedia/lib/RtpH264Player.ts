import * as Comlink from 'comlink';
import Rtp from './Rtp';
import type { H264Decoder as IH264Decoder } from './worker/H264Decoder';

export class RtpH264Player {
  private rtp = new Rtp();
  private worker: Worker | null = null;
  private decoder: Comlink.Remote<IH264Decoder> | null = null;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  initialize() {
    const worker = new Worker(new URL('./worker/H264Decoder.ts', import.meta.url), { type: 'module' });
    this.decoder = Comlink.wrap<IH264Decoder>(worker);
    const offscreenCanvas = this.canvas.transferControlToOffscreen();
    this.decoder.initialize(Comlink.transfer(offscreenCanvas, [offscreenCanvas]));
  }

  close() {
    if (this.decoder) {
      this.decoder.close();
      this.worker?.terminate();
      this.decoder = null;
    }
  }

  decode(buffer: Buffer) {
    if (this.decoder?.decode) {
      const nalu = this.rtp.depacketize(buffer);
      if (nalu) {
        this.decoder.decode(nalu.payload, nalu.timestamp, nalu.isKeyframe);
      }
    }
  }
}

export default RtpH264Player;
