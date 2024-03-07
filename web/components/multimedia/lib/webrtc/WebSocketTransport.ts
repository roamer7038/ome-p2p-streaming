import { w3cwebsocket } from 'websocket';
import { SignalingTransport } from './types';

export class WebSocketTransport implements SignalingTransport {
  private socket: w3cwebsocket | null = null;
  private url: string;
  private reconnectInterval: number;
  private maxReconnectAttempts: number;
  private reconnectAttempts: number = 0;
  private manualDisconnect: boolean = false;

  private _onMessage: <T>(message: T) => void = () => {};
  private _onOpen: () => void = () => {};
  private _onClose: () => void = () => {};
  private _onError: (error: Error) => void = () => {};

  constructor(url: string, reconnectInterval = 5000, maxReconnectAttempts = 10) {
    this.url = url;
    this.reconnectInterval = reconnectInterval;
    this.maxReconnectAttempts = maxReconnectAttempts;
  }

  connect(): void {
    if (this.socket?.readyState === WebSocket.OPEN || this.socket?.readyState === WebSocket.CONNECTING) {
      console.error('WebSocket is already connected');
      return;
    }

    this.manualDisconnect = false;
    this.socket = new w3cwebsocket(this.url);
    console.debug('Connecting to WebSocket:', this.url);

    this.onMessage = this._onMessage;
    this.onOpen = this._onOpen;
    this.onClose = this._onClose;
    this.onError = this._onError;
  }

  sendMessage(message: unknown): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      console.debug('Sending message:', message);
      this.socket.send(JSON.stringify(message));
    } else {
      console.error('WebSocket is not connected');
    }
  }

  disconnect(): void {
    this.manualDisconnect = true;
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }

  private handleReconnect(): void {
    if (this.manualDisconnect) return;

    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      setTimeout(() => {
        console.debug(`Attempting to reconnect WebSocket (${this.reconnectAttempts + 1}/${this.maxReconnectAttempts})`);
        this.reconnectAttempts++;
        this.connect();
      }, this.reconnectInterval);
    } else {
      console.error('Max WebSocket reconnect attempts reached');
    }
  }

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
      this.handleReconnect();
      // Handle close
      this._onClose();
    };
  }
}
