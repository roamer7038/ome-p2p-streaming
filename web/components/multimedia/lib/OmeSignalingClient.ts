import { EventEmitter } from 'events';
import { SignalingTransport, SignalingClient } from './types';
import { WebSocketTransport } from './WebSocketTransport';

// クライアントの接続状態を定義
export const ConnectionState = {
  // クライアントを初期化，まだWebSocketコネクションが開かれていない
  NEW: 'new',
  // WebSocketコネクションが開かれている
  WEBSOCKET_OPEN: 'open',
  // WebRTC接続を試みている
  SIGNALING: 'signaling',
  // WebRTCコネクションが開かれている
  CONNECTING: 'connecting',
  // WebRTC接続に失敗，もしくは切断された
  FAILED: 'failed',
  // WebSocket接続に失敗，もしくは切断された
  WEBSOCKET_CLOSE: 'close'
} as const;
// eslint-disable-next-line
export type ConnectionState = (typeof ConnectionState)[keyof typeof ConnectionState];

// シグナリングの状態遷移を定義
// 繋がらないときにどこの処理で詰まってるかの目安
export const SignalingStep = {
  CONNECT_WEBSOCKET: 'CONNECT_WEBSOCKET',
  REQUEST_OFFER: 'REQUEST_OFFER',
  CREATE_ANSWER_SDP: 'CREATE_ANSWER_SDP',
  ICE_CANDIDATE: 'ICE_CANDIDATE',
  RESPONSE_ANSWER: 'RESPONSE_ANSWER',
  FINISHED: 'FINISHED'
} as const;
// eslint-disable-next-line
export type SignalingStep = (typeof SignalingStep)[keyof typeof SignalingStep];

// シグナリングメッセージを定義
export interface OmeSignalingMessage {
  id?: number;
  command?: string;
  sdp?: RTCSessionDescriptionInit;
  candidates?: RTCIceCandidate[];
  iceServers?: RTCIceServer[];
  code?: number;
  error?: string;
}

// OvenMediaEngine(OME)互換のWebRTCシグナリングクライアント
export class OmeSignalingClient extends EventEmitter implements SignalingClient {
  readonly url: string;
  private socket: SignalingTransport | null = null;
  private signalingStep: SignalingStep = SignalingStep.CONNECT_WEBSOCKET;

  // setter/getter用
  private _connectionState: ConnectionState = ConnectionState.NEW;
  private _isOnline: boolean = false;

  // OMEから割り当てられたセッションID
  private id: number | undefined;

  // WebRTC RTCPeerConnection関連
  private peerConnection: RTCPeerConnection | undefined;
  private offer: RTCSessionDescriptionInit | undefined;
  private answer: RTCSessionDescriptionInit | undefined;
  private localIceCandidates: RTCIceCandidate[] = [];
  private remoteIceCandidates: RTCIceCandidate[] = [];
  private iceServers: RTCIceServer[] = [];
  iceTransportPolicy: RTCIceTransportPolicy = 'all'; // 'relay' | 'all'

  // 接続失敗時に再接続を試みるかどうか
  private autoRetry: boolean = true;
  private retryInterval: number = 5000; // 再接続の試行間隔（ミリ秒）
  private retryCount: number = Infinity; // 再接続の最大試行回数
  private currentRetryCount: number = 0;

  constructor(url: string) {
    super();
    this.url = url;
  }

  // シグナリングサーバに接続
  connect() {
    // 再接続フラグを有効化
    this.autoRetry = true;

    // WebSocketTransportを初期化
    this.socket = new WebSocketTransport(this.url);

    // イベントハンドラを設定
    this.socket.onMessage = this.onMessage.bind(this);
    this.socket.onOpen = this.onOpen.bind(this);
    this.socket.onClose = this.onClose.bind(this);
    this.socket.onError = this.onError.bind(this);
    this.nextSignalingStep(SignalingStep.CONNECT_WEBSOCKET);
  }

  // シグナリングサーバから切断
  disconnect() {
    this.socket?.disconnect();
  }

  // RTCPeerConnectionを生成（オーバーライドしてカスタマイズ可能）
  createRTCPeerConnection(config: RTCConfiguration): RTCPeerConnection {
    return new RTCPeerConnection(config);
  }

  // 接続状態を取得
  get connectionState(): ConnectionState {
    return this._connectionState;
  }

  // 接続状態を設定
  private set connectionState(state: ConnectionState) {
    this._connectionState = state;
    this.emit('connectionstatechange', state);
  }

  // オンライン状態を取得
  get isOnline(): boolean {
    return this._isOnline;
  }

  // オンライン状態を設定
  private set isOnline(online: boolean) {
    this._isOnline = online;
    this.emit('onlinestatechange', online);
  }

  // 再接続を試みる
  private retryConnect(signalingStep: SignalingStep): void {
    console.debug(`Recovary Step: ${this.signalingStep}`, signalingStep);

    if (this.autoRetry) {
      if (this.currentRetryCount < this.retryCount) {
        // 一定時間後に再接続を試みる
        setTimeout(() => {
          this.currentRetryCount++;
          this.nextSignalingStep(signalingStep);
        }, this.retryInterval);
      } else {
        console.error(`Connection Error: The number of connection failures has exceeded the limit.`);
      }
    }
  }

  // シグナリングメッセージを処理
  private onMessage = <T>(message: T) => {
    const signalingMessage: OmeSignalingMessage = message as OmeSignalingMessage;

    switch (signalingMessage.code) {
      case 200: {
        // Receive offer SDP
        if (signalingMessage.sdp) {
          this.isOnline = true;

          this.id = signalingMessage.id;
          this.offer = signalingMessage.sdp;
          this.remoteIceCandidates = signalingMessage.candidates || [];
          this.iceServers = signalingMessage.iceServers || [];
          this.nextSignalingStep(SignalingStep.CREATE_ANSWER_SDP);
        }
        break;
      }
      case 404: {
        // Offer not found
        console.error('Error: ', signalingMessage.error);
        if (signalingMessage.error === 'Cannnot create offer') {
          this.isOnline = false;
        }

        this.retryConnect(SignalingStep.REQUEST_OFFER);
        break;
      }
    }
  };

  // WebSocket接続が開かれたときの処理
  private onOpen() {
    // 前回の接続情報をクリア
    this.offer = undefined;
    this.answer = undefined;
    this.localIceCandidates = [];
    this.remoteIceCandidates = [];
    this.iceServers = [];
    this.peerConnection = undefined;

    // WebSocket接続が開かれたときにシグナリングステップを進める
    this.connectionState = ConnectionState.WEBSOCKET_OPEN;
    this.nextSignalingStep(SignalingStep.REQUEST_OFFER);
  }

  // WebSocket接続が切断されたときの処理
  private onClose() {
    this.peerConnection?.close();
    this.isOnline = false;
    this.connectionState = ConnectionState.WEBSOCKET_CLOSE;
  }

  // WebSocket接続でエラーが発生したときの処理
  private onError(error: Error) {
    this.connectionState = ConnectionState.FAILED;
  }

  // PeerConnectionの接続状態が変化したときの処理
  private peerConnectionStateChange(ev: Event): void {
    if (!this.peerConnection) return;

    const state = this.peerConnection.connectionState;
    console.debug('OnConnectionStateChange: ', state);

    switch (state) {
      case 'new':
        break;
      case 'connecting':
        break;
      case 'connected':
        this.connectionState = ConnectionState.CONNECTING;
        this.currentRetryCount = 0;
        this.nextSignalingStep(SignalingStep.FINISHED);
        break;
      case 'disconnected':
        break;
      case 'failed':
        break;
      case 'closed':
        this.connectionState = ConnectionState.FAILED;
        break;
    }
  }

  // PeerConnectionのシグナリング状態が変化したときの処理
  private async signalingStateChange(ev: Event): Promise<void> {
    if (!this.peerConnection) return;

    const state = this.peerConnection.signalingState;
    console.debug('OnSignalingStateChange: ', state);

    switch (state) {
      case 'stable':
        break;
      case 'have-local-offer':
        break;
      case 'have-remote-offer':
        break;
      case 'have-local-pranswer':
        break;
      case 'have-remote-pranswer':
        break;
      case 'closed':
        break;
    }
  }

  // PeerConnectionの交渉が必要なときの処理
  private negotiationNeeded(ev: Event): void {
    console.debug('OnNegotiationNeeded: ', ev);

    // Create answer SDP
    this.nextSignalingStep(SignalingStep.CREATE_ANSWER_SDP);
  }

  // PeerConnectionのICE接続状態が変化したときの処理
  private iceConnectionStateChange(ev: Event): void {
    if (!this.peerConnection) return;

    const state = this.peerConnection?.iceConnectionState;
    console.debug('OnIceConnectionStateChange: ', state);
  }

  // ICE candidateが見つかったときの処理
  private foundIceCandidate(ev: RTCPeerConnectionIceEvent): void {
    if (!ev.candidate) return;

    console.debug('OnIceCandidate: ', ev.candidate);
    // Store ICE candidates
    this.localIceCandidates.push(ev.candidate);
  }

  // ICE candidateの収集状態が変化したときの処理
  private async iceGatheringStateChange(ev: Event): Promise<void> {
    if (!this.peerConnection) return;

    const state = this.peerConnection.iceGatheringState;
    console.debug('OnIceGatheringStateChange: ', state);

    switch (state) {
      case 'new':
        break;
      case 'gathering':
        break;
      case 'complete':
        // AnswerSDPとICE candidatesをシグナリングサーバに送信
        const message: OmeSignalingMessage = {
          id: this.id,
          command: 'candidate',
          sdp: this.answer,
          candidates: this.localIceCandidates
        };
        this.socket?.send(message);
        break;
    }
  }

  // シグナリングステップを進める
  private async nextSignalingStep(step: SignalingStep): Promise<void> {
    this.signalingStep = step;
    this.emit('signalingstepchange', step);
    console.log('SignalingStep: ', step);

    switch (step) {
      case SignalingStep.CONNECT_WEBSOCKET: {
        // シグナリングサーバに接続
        this.socket?.connect();
        // WebSocket接続が開くのを待つ -> OnOpen
        break;
      }
      case SignalingStep.REQUEST_OFFER: {
        // シグナリングサーバにオファーSDPを要求
        this.connectionState = ConnectionState.SIGNALING;

        const message: OmeSignalingMessage = {
          command: 'request_offer'
        };
        this.socket?.send(message);
        // シグナリングサーバからのオファーSDPを待つ -> OnMessage

        // 一定時間内にオファーを受け取らなかった場合，一度WebSocket接続を切断して再接続を試みる（たまにハングするため）
        setTimeout(() => {
          if (!this.isOnline) {
            this.socket?.disconnect();
            // Retry signaling
            this.retryConnect(SignalingStep.CONNECT_WEBSOCKET);
          }
        }, 2000);
        break;
      }
      case SignalingStep.CREATE_ANSWER_SDP: {
        if (!this.offer) return;

        if (!this.peerConnection) {
          // RTCPeerConnectionを生成
          this.peerConnection = this.createRTCPeerConnection({
            iceServers: this.iceServers,
            iceTransportPolicy: this.iceTransportPolicy
          });

          // Set event handlers
          this.peerConnection.onnegotiationneeded = this.negotiationNeeded.bind(this);
          this.peerConnection.oniceconnectionstatechange = this.iceConnectionStateChange.bind(this);
          this.peerConnection.onconnectionstatechange = this.peerConnectionStateChange.bind(this);
          this.peerConnection.onsignalingstatechange = this.signalingStateChange.bind(this);
        }

        // オファーSDPをセット
        await this.peerConnection.setRemoteDescription(this.offer);
        // アンサーSDPを生成/セット
        const answer = await this.peerConnection.createAnswer();
        await this.peerConnection.setLocalDescription(answer);
        this.answer = answer;
        // シグナリングステップを進める
        this.nextSignalingStep(SignalingStep.ICE_CANDIDATE);

        break;
      }
      case SignalingStep.ICE_CANDIDATE: {
        if (!this.peerConnection) return;

        // Set event handlers
        this.peerConnection.onicecandidate = this.foundIceCandidate.bind(this);
        this.peerConnection.onicegatheringstatechange = this.iceGatheringStateChange.bind(this);
        // send ICE candidates to signaling server -> OnIceGatheringStateChange/OnIceCandidate

        // ICE candidatesを追加
        this.remoteIceCandidates.forEach((candidate) => {
          this.peerConnection?.addIceCandidate(candidate);
        });

        this.nextSignalingStep(SignalingStep.RESPONSE_ANSWER);
        break;
      }
      case SignalingStep.RESPONSE_ANSWER: {
        if (!this.peerConnection) return;

        // Send answer SDP and ICE candidates to signaling server
        const message: OmeSignalingMessage = {
          id: this.id,
          command: 'answer',
          sdp: this.answer,
          candidates: this.localIceCandidates
        };
        this.socket?.send(message);
        // Finish signaling
        this.nextSignalingStep(SignalingStep.FINISHED);
        break;
      }
      case SignalingStep.FINISHED:
        // Finish signaling
        break;
    }
  }
}

export default OmeSignalingClient;
