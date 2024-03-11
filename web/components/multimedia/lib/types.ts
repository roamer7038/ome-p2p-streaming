// シグナリング処理を行うクライアントのインターフェース
export interface SignalingClient {
  createRTCPeerConnection: (config: RTCConfiguration) => RTCPeerConnection;
  connect(): void;
  disconnect(): void;
}

// シグナリング通信のインターフェース
export interface SignalingTransport {
  connect(): void;
  disconnect(): void;
  send<T>(message: T): void;
  onMessage: <T>(message: T) => void;
  onOpen: () => void;
  onClose: () => void;
  onError: (error: Error) => void;
}
