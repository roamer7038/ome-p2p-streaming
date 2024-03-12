import OmeSignalingClient from './OmeSignalingClient';
import DataChannel from './DataChannel';

export interface WebRTCClientConfiguration extends RTCConfiguration {
  signalingServerUrl: string;
}

export class WebRTCClient {
  private signalingClient: OmeSignalingClient;
  private dataChannel: DataChannel;

  constructor(config: WebRTCClientConfiguration) {
    this.signalingClient = new OmeSignalingClient(config.signalingServerUrl);
    this.dataChannel = new DataChannel(config, this.signalingClient);
  }

  connect() {
    this.dataChannel.ondatachannel = this.ondatachannel.bind(this);
    this.dataChannel.connect();
  }

  close() {
    this.dataChannel.close();
  }

  ondatachannel(event: RTCDataChannelEvent) {
    const { channel } = event;

    channel.onopen = () => {
      console.debug('DataChannel: Opened data channel');
    };

    channel.onclose = () => {
      console.debug('DataChannel: Closed data channel');
    };

    channel.onmessage = (event) => {
      console.debug('DataChannel: Received message:', event.data);
    };
  }
}

export default WebRTCClient;
