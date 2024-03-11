import { w3cwebsocket } from 'websocket';
import { SignalingTransport } from './types';

export class WebSocketTransport implements SignalingTransport {
  readonly url: string;
  private socket: w3cwebsocket | null = null;
  private reconnectInterval: number = 5000; // 再接続の試行間隔（ミリ秒）
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 10; // 再接続の最大試行回数
  private manualDisconnect: boolean = false; // 手動切断フラグ

  // イベントハンドラを初期化/保持
  private _onMessage: <T>(message: T) => void = () => {};
  private _onOpen: () => void = () => {};
  private _onClose: () => void = () => {};
  private _onError: (error: Error) => void = () => {};

  constructor(url: string, reconnectInterval = 5000, maxReconnectAttempts = 10) {
    this.url = url;
    this.reconnectInterval = reconnectInterval;
    this.maxReconnectAttempts = maxReconnectAttempts;
  }

  // 接続を開始
  connect(): void {
    if (this.socket?.readyState === WebSocket.OPEN || this.socket?.readyState === WebSocket.CONNECTING) {
      console.error('WebSocket is already connected');
      return;
    }

    // 接続を試みるたびに、手動切断フラグをリセット
    this.manualDisconnect = false;
    this.socket = new w3cwebsocket(this.url);
    console.debug('Connecting to WebSocket:', this.url);

    this.onMessage = this._onMessage;
    this.onOpen = this._onOpen;
    this.onClose = this._onClose;
    this.onError = this._onError;
  }

  // 接続を切断
  disconnect(): void {
    // 手動で切断することを示すフラグを設定
    this.manualDisconnect = true;
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }

  // メッセージを送信
  send<T>(message: T): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      console.debug('Sending message:', message);
      this.socket.send(JSON.stringify(message));
    } else {
      console.error('WebSocket is not connected');
    }
  }

  // 再接続を試みる
  private reconnect(): void {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      setTimeout(() => this.connect(), this.reconnectInterval);
      this.reconnectAttempts++;
      console.warn(`Attempting to reconnect WebSocket (${this.reconnectAttempts}/${this.maxReconnectAttempts})`);
    } else {
      console.error('Max WebSocket reconnect attempts reached');
    }
  }

  // WebSocketの接続状態を取得
  get readyState(): number {
    return this.socket?.readyState || WebSocket.CLOSED;
  }

  // イベントハンドラを設定
  set onMessage(callback: <T>(message: T) => void) {
    this._onMessage = callback;

    if (!this.socket) return;
    this.socket.onmessage = (event) => {
      console.debug('Received message:', event.data);
      // Handle incoming message
      try {
        const message = JSON.parse(event.data as string);
        this._onMessage(message);
      } catch (error) {
        console.error('Failed to parse message:', error);
      }
    };
  }

  set onOpen(callback: () => void) {
    this._onOpen = callback;

    if (!this.socket) return;
    this.socket.onopen = () => {
      console.log('WebSocket connection established');
      // Reset reconnect attempts on successful connection
      this.reconnectAttempts = 0;
      // Handle open
      this._onOpen();
    };
  }

  set onError(callback: (error: Error) => void) {
    this._onError = callback;

    if (!this.socket) return;
    this.socket.onerror = (error) => {
      console.error('WebSocket error:', error);
      // Handle error
      this._onError(error);
    };
  }

  set onClose(callback: () => void) {
    this._onClose = callback;

    if (!this.socket) return;
    this.socket.onclose = (event) => {
      console.log('WebSocket connection closed:', event.code, event.reason);

      // Handle close
      this._onClose();

      // 自動再接続を行う
      if (!this.manualDisconnect) {
        this.reconnect();
      }
    };
  }
}

export default WebSocketTransport;
