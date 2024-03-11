import { SignalingClient } from './types';

export interface DataChannelConfiguration extends RTCConfiguration {}

export class DataChannel {
  private peerConnection: RTCPeerConnection | undefined;
  private config: DataChannelConfiguration = {};
  private signalingClient: SignalingClient;
  private _dataChannel: RTCDataChannel | undefined;

  private _ondatachannel: (event: RTCDataChannelEvent) => void = () => {};

  constructor(config: DataChannelConfiguration, signalingClient: SignalingClient) {
    this.config = config;
    this.signalingClient = signalingClient;
    this.signalingClient.createRTCPeerConnection = this.createRTCPeerConnection.bind(this);
  }

  // シグナリングサーバに接続
  connect() {
    this.signalingClient.connect();
  }

  // WebRTC接続を閉じ、リソースを解放
  close() {
    if (this.signalingClient) {
      this.signalingClient.disconnect();
    }

    if (this.peerConnection) {
      this.peerConnection.close();
      this.peerConnection = undefined;
    }
  }

  // RTCPeerConnectionオブジェクトを作成（シグナリングクライアントから呼び出される）
  createRTCPeerConnection(config: RTCConfiguration) {
    this.config = { ...this.config, ...config };
    this.config.iceTransportPolicy = 'all';

    if (!this.peerConnection) {
      this.peerConnection = new RTCPeerConnection(this.config);
    }

    // イベントハンドラを設定
    this.peerConnection.ondatachannel = this._ondatachannel.bind(this);

    // データチャネルを作成
    this._dataChannel = this.peerConnection.createDataChannel('subscriber');

    return this.peerConnection;
  }

  // データチャネルが作成されたときの処理
  set ondatachannel(handler: (event: RTCDataChannelEvent) => void) {
    console.debug('DataChannel: Created data channel');

    this._ondatachannel = handler;
  }
}

export default DataChannel;
