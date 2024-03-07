import { EventEmitter } from 'events';
import { SignalingTransport, SignalingClient, ConnectionState, SignalingStep } from './types';
import { WebSocketTransport } from './WebSocketTransport';

// Represents a signaling message.
export interface OMESignalingMessage {
  id?: number;
  command?: string;
  sdp?: RTCSessionDescriptionInit;
  candidates?: RTCIceCandidate[];
  iceServers?: RTCIceServer[];
  code?: number;
  error?: string;
}

// Represents a signaling client for WebRTC communication.
export class OmeSignalingClient extends EventEmitter implements SignalingClient {
  // The transport used for signaling.
  private transport: SignalingTransport;

  // The current step in the signaling process.
  private signalingStep: SignalingStep = SignalingStep.CONNECT_WEBSOCKET;

  // The current connection state.
  private _connectionState: ConnectionState = ConnectionState.NEW;

  // Indicates whether the client is online or not.
  private _isOnline: boolean = false;

  // The ID assigned by the signaling server.
  private id: number | undefined;

  // The RTCPeerConnection instance used for WebRTC communication.
  private peerConnection: RTCPeerConnection | undefined;
  private offer: RTCSessionDescriptionInit | undefined;
  private answer: RTCSessionDescriptionInit | undefined;
  private localIceCandidates: RTCIceCandidate[] = [];
  private remoteIceCandidates: RTCIceCandidate[] = [];
  private iceServers: RTCIceServer[] = [];
  iceTransportPolicy: RTCIceTransportPolicy = 'relay';

  // Indicates whether the client should automatically retry signaling on failure.
  autoRetry: boolean = true;

  // The interval (in milliseconds) between signaling retries.
  retryInterval: number = 5000;

  // The maximum number of signaling retries.
  retryCount: number = Infinity;

  // The current number of signaling retries.
  private currentRetryCount: number = 0;

  // The factory function for creating RTCPeerConnection instances.
  // createRTCPeerConnection: (config?: RTCConfiguration) => RTCPeerConnection;

  // Creates a new instance of OmeSignalingClient.
  constructor(url: string, transport?: SignalingTransport) {
    super();
    this.transport = transport || new WebSocketTransport(url);

    // Set the default RTCPeerConnection factory function
    // this.createRTCPeerConnection = (config?: RTCConfiguration) => {
    //   // Set ICE servers and ICE transport policy
    //   return new RTCPeerConnection(config);
    // };
  }

  init() {
    this.offer = undefined;
    this.answer = undefined;
    this.localIceCandidates = [];
    this.remoteIceCandidates = [];
    this.iceServers = [];

    this.peerConnection = undefined;

    // Set up event handlers
    this.transport.onMessage = this.onMessage.bind(this);
    this.transport.onOpen = this.onOpen.bind(this);
    this.transport.onClose = this.onClose.bind(this);
    this.transport.onError = this.onError.bind(this);
  }

  // Connects to the signaling server.
  connect() {
    this.nextSignalingStep(SignalingStep.CONNECT_WEBSOCKET);
  }

  // Disconnects from the signaling server.
  disconnect() {
    this.peerConnection?.close();
    this.transport.disconnect();

    this.retryConnect(SignalingStep.CONNECT_WEBSOCKET);
  }

  // Closes the signaling client (no retry)
  close() {
    // Stop retrying
    this.autoRetry = false;

    if (this.transport) {
      this.transport.disconnect();
    }
  }

  // Create RTCPeerConnection
  createRTCPeerConnection(config: RTCConfiguration): RTCPeerConnection {
    return new RTCPeerConnection(config);
  }

  // Gets the current connection state.
  get connectionState(): ConnectionState {
    return this._connectionState;
  }

  // Sets the current connection state.
  private set connectionState(state: ConnectionState) {
    this._connectionState = state;
    this.emit('connectionstatechange', state);
  }

  // Gets the current online state.
  get isOnline(): boolean {
    return this._isOnline;
  }

  // Sets the current online state.
  private set isOnline(online: boolean) {
    this._isOnline = online;
    this.emit('onlinestatechange', online);
  }

  // Handles the retry logic for failed signaling steps.
  private retryConnect(signalingStep: SignalingStep): void {
    console.debug(`Recovary Step: ${this.signalingStep}`, signalingStep);

    if (this.autoRetry) {
      if (this.currentRetryCount < this.retryCount) {
        // Wait for a certain interval before retrying the signaling step
        setTimeout(() => {
          this.currentRetryCount++;
          this.nextSignalingStep(signalingStep);
        }, this.retryInterval);
      } else {
        console.error(`Connection Error: The number of connection failures has exceeded the limit.`);
      }
    }
  }

  // Handles the incoming signaling message.
  private onMessage = <T>(message: T) => {
    const signalingMessage: OMESignalingMessage = message as OMESignalingMessage;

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

  /**
   * Handles the event when the WebSocket connection is opened.
   * Sets the connection state to WEBSOCKET_OPEN and initiates the next signaling step by requesting an offer.
   */
  private onOpen() {
    this.connectionState = ConnectionState.WEBSOCKET_OPEN;
    this.nextSignalingStep(SignalingStep.REQUEST_OFFER);
  }

  /**
   * Handles the close event of the signaling client.
   * Updates the connection state to WEBSOCKET_CLOSE.
   * If the client is online, it disconnects the transport and retries signaling.
   */
  private onClose() {
    this.connectionState = ConnectionState.WEBSOCKET_CLOSE;

    // If the client is online, disconnect the transport and retry signaling
    this.disconnect();
  }

  // Handles the error that occurs during signaling.
  private onError(error: Error) {
    this.connectionState = ConnectionState.FAILED;
  }

  // Handles the change in the state of the peer connection.
  private peerConnectionStateChange(ev: Event): void {
    if (!this.peerConnection) return;

    const state = this.peerConnection.connectionState;
    console.log('OnConnectionStateChange: ', state);

    switch (state) {
      case 'new':
        break;
      case 'connecting':
        this.connectionState = ConnectionState.CONNECTING;
        this.currentRetryCount = 0;
        break;
      case 'connected':
        break;
      case 'disconnected':
        break;
      case 'failed':
        break;
      case 'closed':
        this.connectionState = ConnectionState.FAILED;

        if (!this.transport) {
          this.disconnect();
        }
        break;
    }
  }

  // Handles the change in signaling state of the peer connection.
  private async signalingStateChange(ev: Event): Promise<void> {
    if (!this.peerConnection) return;

    const state = this.peerConnection.signalingState;
    console.log('OnSignalingStateChange: ', state);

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

  // Handles the negotiation needed event.
  private negotiationNeeded(ev: Event): void {
    console.debug('OnNegotiationNeeded: ', ev);

    // Create answer SDP
    this.nextSignalingStep(SignalingStep.CREATE_ANSWER_SDP);
  }

  // Handles the ice connection state change event.
  private iceConnectionStateChange(ev: Event): void {
    if (!this.peerConnection) return;

    const state = this.peerConnection?.iceConnectionState;
    console.log('OnIceConnectionStateChange: ', state);
  }

  // Handles the found ICE candidate event.
  private foundIceCandidate(ev: RTCPeerConnectionIceEvent): void {
    if (!ev.candidate) return;

    console.debug('OnIceCandidate: ', ev.candidate);
    // Store ICE candidates
    this.localIceCandidates.push(ev.candidate);
  }

  // Handles the change in ICE gathering state.
  private async iceGatheringStateChange(ev: Event): Promise<void> {
    if (!this.peerConnection) return;

    const state = this.peerConnection.iceGatheringState;
    console.log('OnIceGatheringStateChange: ', state);

    switch (state) {
      case 'new':
        break;
      case 'gathering':
        break;
      case 'complete':
        // Send answer SDP and ICE candidates to signaling server
        const message: OMESignalingMessage = {
          id: this.id,
          command: 'candidate',
          sdp: this.answer,
          candidates: this.localIceCandidates
        };
        this.transport.sendMessage(message);
        // Finish signaling
        this.nextSignalingStep(SignalingStep.FINISHED);
        break;
    }
  }

  // Advances the signaling process to the next step.
  private async nextSignalingStep(step: SignalingStep): Promise<void> {
    this.signalingStep = step;
    this.emit('signalingstepchange', step);
    console.log('SignalingStep: ', step);

    switch (step) {
      case SignalingStep.CONNECT_WEBSOCKET: {
        this.init();
        // Connect to signaling server
        this.transport.connect();
        // Wait for WebSocket connection to open -> OnOpen
        break;
      }
      case SignalingStep.REQUEST_OFFER: {
        // Request offer SDP from signaling server
        this.connectionState = ConnectionState.SIGNALING;

        const message: OMESignalingMessage = {
          command: 'request_offer'
        };
        this.transport.sendMessage(message);
        // Wait for offer SDP from signaling server -> OnMessage

        // If the offer is not received within a certain time, disconnect the transport and retry signaling
        setTimeout(() => {
          if (!this.isOnline) {
            this.transport.disconnect();
            // Retry signaling
            this.retryConnect(SignalingStep.CONNECT_WEBSOCKET);
          }
        }, 2000);
        break;
      }
      case SignalingStep.CREATE_ANSWER_SDP: {
        if (!this.offer) return;

        if (!this.peerConnection) {
          // Create RTCPeerConnection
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

        // Set remote description
        await this.peerConnection.setRemoteDescription(this.offer);
        // Create answer SDP
        const answer = await this.peerConnection.createAnswer();
        await this.peerConnection.setLocalDescription(answer);
        this.answer = answer;
        // Generate ICE candidates step
        this.nextSignalingStep(SignalingStep.ICE_CANDIDATE);

        break;
      }
      case SignalingStep.ICE_CANDIDATE: {
        if (!this.peerConnection) return;

        // Set event handlers
        this.peerConnection.onicecandidate = this.foundIceCandidate.bind(this);
        this.peerConnection.onicegatheringstatechange = this.iceGatheringStateChange.bind(this);
        // send ICE candidates to signaling server -> OnIceGatheringStateChange/OnIceCandidate

        // Add remote ICE candidates
        this.remoteIceCandidates.forEach((candidate) => {
          this.peerConnection?.addIceCandidate(candidate);
        });

        this.nextSignalingStep(SignalingStep.RESPONSE_ANSWER);
        break;
      }
      case SignalingStep.RESPONSE_ANSWER: {
        if (!this.peerConnection) return;

        // Send answer SDP and ICE candidates to signaling server
        const message: OMESignalingMessage = {
          id: this.id,
          command: 'answer',
          sdp: this.answer,
          candidates: this.localIceCandidates
        };
        this.transport.sendMessage(message);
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
