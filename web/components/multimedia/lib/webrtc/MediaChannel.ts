import { SignalingClient } from './types';

// Represents the direction of the WebRTC connection.
type Direction = 'sendrecv' | 'sendonly' | 'recvonly' | 'inactive';

// Represents the configuration of the WebRTC client.
export interface MediaChannelConfiguration extends RTCConfiguration {
  engine?: 'ome';
  localStream?: MediaStream;
}

// Represents a WebRTC client that handles the WebRTC connection and stream management.
export class MediaChannel {
  private peerConnection: RTCPeerConnection | undefined;
  private config: MediaChannelConfiguration = {};
  private signalingClient: SignalingClient;
  private localStream: MediaStream | undefined;
  private remoteStream: MediaStream | undefined;
  private direction: Direction = 'recvonly';
  // local video element to attach stream
  private videoElement: HTMLVideoElement | undefined;
  // local audio element to attach stream
  private audioElement: HTMLAudioElement | undefined;

  // Event handler for the `ontrack` event.
  ontrack: (event: RTCTrackEvent) => void = () => {};

  // Creates a new instance of the `MediaChannel` class.
  constructor(config: MediaChannelConfiguration, signalingClient: SignalingClient) {
    this.config = config;
    this.signalingClient = signalingClient;
    this.signalingClient.createRTCPeerConnection = this.createRTCPeerConnection.bind(this);

    if (config.localStream) {
      this.setLocalStream(config.localStream);
    }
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

    if (this.localStream) {
      this.localStream = undefined;
    }

    if (this.remoteStream) {
      this.remoteStream.getTracks().forEach((track) => track.stop());
      this.remoteStream = undefined;
    }
  }

  // Creates the RTCPeerConnection object.
  createRTCPeerConnection(config: RTCConfiguration) {
    this.config = { ...this.config, ...config };

    if (!this.peerConnection) {
      this.peerConnection = new RTCPeerConnection(this.config);
    }

    this.updateDirection();

    // Set the event handlers.
    if (this.direction === 'recvonly' || this.direction === 'sendrecv') {
      this.peerConnection.ontrack = this.onTrack.bind(this);
    }

    if (this.direction === 'sendonly' || this.direction === 'sendrecv') {
      if (this.localStream) {
        this.setLocalStream(this.localStream);
      }
    }

    return this.peerConnection;
  }

  // Adds a local media stream to be sent to the remote peer.
  addLocalTrack(track: MediaStreamTrack) {
    // Do not add tracks with the same ID
    const trackExists = this.localStream?.getTracks().find((t) => t.id === track.id);

    if (trackExists) {
      console.debug('MediaChannel: addLocalTrack: track already exists', track);
      return;
    }

    this.localStream?.addTrack(track);
    this.peerConnection?.addTrack(track);
  }

  // Sets the local media stream.
  setLocalStream(stream: MediaStream) {
    this.localStream = stream;
    if (this.peerConnection) {
      stream.getTracks().forEach((track) => {
        // OME does not support addTransceiver
        if (this.config.engine === 'ome') {
          console.debug('MediaChannel: OvenMediaEngine does not support addTransceiver.');
          console.debug('MediaChannel: addTrack', track);
          this.peerConnection?.addTrack(track);
        } else {
          console.debug('MediaChannel: addTransceiver', track);
          this.peerConnection?.addTransceiver(track, { direction: this.direction, streams: [stream] });
        }
      });
    }
    this.updateDirection();
  }

  // Gets the local media stream.
  getLocalStream(): MediaStream | undefined {
    return this.localStream;
  }

  // Gets the remote media stream.
  getRemoteStream(): MediaStream | undefined {
    return this.remoteStream;
  }

  // Replaces the track on the RTCPeerConnection.
  replaceTrack(track: MediaStreamTrack) {
    if (this.peerConnection) {
      const sender = this.peerConnection.getSenders().find((s) => s.track?.kind === track.kind);
      if (sender) {
        sender.replaceTrack(track);
      }
    }
  }

  // Replaces the stream on the RTCPeerConnection.
  replaceStream(stream: MediaStream) {
    if (this.peerConnection) {
      this.peerConnection.getSenders().forEach((sender: RTCRtpSender) => {
        const track = stream.getTracks().find((t) => t.kind === sender.track?.kind);
        if (track) {
          sender.replaceTrack(track);
        }
      });
    }
  }

  // Sets the parameters for a specific track.
  setTrackParameters(trackKind: 'audio' | 'video', parameters: RTCRtpSendParameters) {
    if (this.peerConnection && (this.direction === 'sendrecv' || this.direction === 'sendonly')) {
      const sender = this.peerConnection.getSenders().find((s) => s.track?.kind === trackKind);
      if (sender) {
        sender.setParameters(parameters);
      }
    }
  }

  // Modify setVideoElement method
  setVideoElement(videoElement: HTMLVideoElement) {
    this.videoElement = videoElement;
    this.attachStreamToElement(this.videoElement, this.remoteStream);
    this.updateDirection();
  }

  // Modify setAudioElement method
  setAudioElement(audioElement: HTMLAudioElement) {
    this.audioElement = audioElement;
    this.attachStreamToElement(this.audioElement, this.remoteStream);
    this.updateDirection();
  }

  // Modify attachStreamToElement method
  private attachStreamToElement(element: HTMLMediaElement | undefined, stream: MediaStream | undefined) {
    if (element && stream) {
      element.srcObject = stream;
      console.debug('MediaChannel: attachStreamToElement', element, stream);
    }
  }

  // Modify onTrack method
  private onTrack(event: RTCTrackEvent) {
    if (!this.remoteStream) {
      this.remoteStream = new MediaStream();
    }
    this.remoteStream.addTrack(event.track);

    // Attach the track to the appropriate element based on its kind
    if (event.track.kind === 'video') {
      this.attachStreamToElement(this.videoElement, this.remoteStream);
    } else if (event.track.kind === 'audio') {
      if (this.videoElement) {
        this.attachStreamToElement(this.videoElement, this.remoteStream);
      } else {
        this.attachStreamToElement(this.audioElement, this.remoteStream);
      }
    }

    this.ontrack(event);
  }

  private updateDirection() {
    if (this.localStream && (this.videoElement || this.audioElement)) {
      this.direction = 'sendrecv';
    } else if (this.localStream) {
      this.direction = 'sendonly';
    } else if (this.videoElement || this.audioElement) {
      this.direction = 'recvonly';
    }
  }
}
