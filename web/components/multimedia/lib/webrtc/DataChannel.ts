import { SignalingClient } from './types';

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

    dataChannel.onopen = this.onDataChannelOpen;
    dataChannel.onclose = this.onDataChannelClose;
    dataChannel.onmessage = this.onDataChannelMessage;
  }

  onDataChannelOpen() {
    console.debug('Data channel is open');
  }

  onDataChannelClose() {
    console.debug('Data channel is closed');
  }

  onDataChannelMessage(event: MessageEvent) {
    console.debug('Data channel message:', event.data);
  }
}
