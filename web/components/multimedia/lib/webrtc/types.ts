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
// 繋がらないときにどこで詰まってるかの目安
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

// シグナリング処理を行うクライアントのインターフェース
export interface SignalingClient {
  createRTCPeerConnection: (config: RTCConfiguration) => RTCPeerConnection;
  connect(): void;
  disconnect(): void;
  close(): void;
}

// シグナリング通信のインターフェース
export interface SignalingTransport {
  connect(): void;
  disconnect(): void;
  sendMessage<T>(message: T): void;
  onMessage: <T>(message: T) => void;
  onOpen: () => void;
  onClose: () => void;
  onError: (error: Error) => void;
}