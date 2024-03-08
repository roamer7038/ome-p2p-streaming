import { SignalingClient } from './types';
import 'buffer';
import { RtpPacket, H264RtpPayload } from 'werift-rtp';

// Represents the direction of the WebRTC connection.
type Direction = 'inactive';

// Represents the configuration of the WebRTC client.
export interface DataChannelConfiguration extends RTCConfiguration {}

// Represents a WebRTC client that handles the WebRTC connection and stream management.
export class DataChannel {
  private peerConnection: RTCPeerConnection | undefined;
  private config: DataChannelConfiguration = {};
  private signalingClient: SignalingClient;
  private direction: Direction = 'inactive';

  private dataChannel: RTCDataChannel | undefined;

  rtpDecoder: RTPDecoder = new RTPDecoder();
  decoder: H264Decoder = new H264Decoder();

  // Creates a new instance of the `DataChannel` class.
  constructor(config: DataChannelConfiguration, signalingClient: SignalingClient) {
    this.config = config;
    this.signalingClient = signalingClient;
    this.signalingClient.createRTCPeerConnection = this.createRTCPeerConnection.bind(this);
  }

  // Connects to the signaling server.
  connect() {
    this.signalingClient.connect();
  }

  // Closes the WebRTC connection and releases resources.
  close() {
    if (this.signalingClient) {
      this.signalingClient.close();
    }

    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = undefined;
    }
  }

  // Creates the RTCPeerConnection object.
  createRTCPeerConnection(config: RTCConfiguration) {
    this.config = { ...this.config, ...config };
    this.config.iceTransportPolicy = 'all';

    if (!this.peerConnection) {
      this.peerConnection = new RTCPeerConnection(this.config);
    }

    // Set the event handlers.
    this.peerConnection.ondatachannel = this.onDataChannel.bind(this);

    // Create a data channel
    this.dataChannel = this.peerConnection.createDataChannel('dc');

    return this.peerConnection;
  }

  // Data channel event handlers
  onDataChannel(event: RTCDataChannelEvent) {
    const dataChannel = event.channel;

    dataChannel.onopen = this.onDataChannelOpen.bind(this);
    dataChannel.onclose = this.onDataChannelClose.bind(this);
    dataChannel.onmessage = this.onDataChannelMessage.bind(this);
  }

  onDataChannelOpen() {
    console.debug('DataChannel: Open');
  }

  onDataChannelClose() {
    console.debug('DataChannel: Closed');
  }

  onDataChannelMessage(event: MessageEvent) {
    // console.debug('DataChannel: Message', event.data);

    try {
      const buffer = Buffer.from(event.data);

      const data = this.rtpDecoder.deSerialize(buffer);
      if (data) {
        this.decoder.decode(data.payload, data.timestamp, data.isKeyframe);
      }
    } catch (error) {
      console.error('DataChannel: Error', error);
      this.close();
    }
  }
}

class RTPDecoder {
  private start = false;
  private fragment: Buffer = Buffer.alloc(0);

  constructor() {}

  deSerialize(buffer: Buffer) {
    const rtpPacket = RtpPacket.deSerialize(buffer);
    if (rtpPacket.header.payloadType !== 98) {
      return null; // H264以外は無視
    }

    const h264payload = H264RtpPayload.deSerialize(rtpPacket.payload, this.fragment);
    if (!this.start && h264payload.s) {
      this.start = true;
    } else if (!this.start) {
      return null;
    }

    if (h264payload.fragment) {
      this.fragment = h264payload.fragment;
      return null; // フラグメントがまだ形成されていない場合はnullを返す
    } else {
      this.fragment = Buffer.alloc(0); // フラグメントバッファをリセット
    }

    return { payload: h264payload.payload, timestamp: rtpPacket.header.timestamp, isKeyframe: h264payload.isKeyframe };
  }
}

class H264Decoder {
  decoder: VideoDecoder;
  firstKeyframe: boolean = false;

  constructor() {
    this.decoder = new VideoDecoder({
      output: (frame: VideoFrame) => {
        console.debug('VideoDecoder: Frame', frame);
      },
      error: (error: DOMException) => {
        console.error('VideoDecoder: Error', error);
      }
    });

    this.decoder.configure({
      codec: 'avc1.42E01F'
    });
  }

  decode(buffer: Buffer, timestamp: number, isKeyframe: boolean) {
    if (!this.firstKeyframe) {
      if (!isKeyframe) {
        return; // 最初のキーフレームまではデコードしない
      }
      this.firstKeyframe = true;
    }

    const encodedVideoChunk = new EncodedVideoChunk({
      type: isKeyframe ? 'key' : 'delta',
      timestamp,
      data: buffer
    });

    try {
      // console.debug('VideoDecoder: Decoded', encodedVideoChunk);
      this.decoder.decode(encodedVideoChunk);
    } catch (error) {
      console.error('VideoDecoder: Error', error);
      throw error;
    }
  }
}
