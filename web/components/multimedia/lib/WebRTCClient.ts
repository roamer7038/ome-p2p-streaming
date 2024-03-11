import * as Comlink from 'comlink';
import OmeSignalingClient from './OmeSignalingClient';
import DataChannel from './DataChannel';
import Rtp from './Rtp';
import type { H264Decoder as IH264Decoder } from './worker/H264Decoder';

export interface WebRTCClientConfiguration extends RTCConfiguration {
  signalingServerUrl: string;
}

export class WebRTCClient {
  private signalingClient: OmeSignalingClient;
  private dataChannel: DataChannel;

  private rtp = new Rtp();
  private worker: Worker | null = null;
  private decoder: Comlink.Remote<IH264Decoder> | null = null;

  constructor(config: WebRTCClientConfiguration) {
    this.signalingClient = new OmeSignalingClient(config.signalingServerUrl);
    this.dataChannel = new DataChannel(config, this.signalingClient);

    this.dataChannel.ondatachannel = this.ondatachannel.bind(this);
  }

  connect() {
    this.dataChannel.connect();
  }

  close() {
    this.dataChannel.close();
  }

  ondatachannel(event: RTCDataChannelEvent) {
    const { channel } = event;

    channel.onopen = async () => {
      console.debug('DataChannel: Opened data channel');
      const worker = new Worker(new URL('./worker/H264Decoder.ts', import.meta.url), { type: 'module' });
      this.decoder = Comlink.wrap<IH264Decoder>(worker);
      const canvas = document.getElementById('receiver') as HTMLCanvasElement;
      const offscreenCanvas = canvas.transferControlToOffscreen();
      this.decoder.initialize(Comlink.transfer(offscreenCanvas, [offscreenCanvas]));
    };

    channel.onclose = () => {
      console.debug('DataChannel: Closed data channel');
      if (this.decoder) {
        this.decoder.close();
        this.worker?.terminate();
        this.decoder = null;
      }
    };

    channel.onmessage = (event) => {
      // console.debug('DataChannel: Received message:', event.data);

      if (this.decoder?.decode) {
        const buffer = Buffer.from(event.data);
        const nalu = this.rtp.depacketize(buffer);
        if (nalu) {
          this.decoder.decode(nalu.payload, nalu.timestamp, nalu.isKeyframe);
        }
      }
    };
  }
}

export default WebRTCClient;
