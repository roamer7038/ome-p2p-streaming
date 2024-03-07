import { useEffect, useCallback, useRef } from 'react';
import { MediaChannel, MediaChannelConfiguration, OmeSignalingClient, ConnectionState } from '../lib';

export interface Config extends MediaChannelConfiguration {
  // WebRTC Signaling Server URL (include stream id)
  signalingServerUrl?: string | null;
  // auto connect after initialize
  autoConnect?: boolean;

  // Events Handlers (optional)
  onConnectionStateChange?: (state: ConnectionState) => void;
  onOnlineStateChange?: (state: boolean) => void;
}

export function useMediaChannel(config: Config) {
  const { autoConnect = true } = config;
  const signalingClientRef = useRef<OmeSignalingClient | null>(null);
  const mediaChannelRef = useRef<MediaChannel | null>(null);

  // Initialize and connect the signaling client and webrtc client.
  const initialize = useCallback(() => {
    if (config.signalingServerUrl) {
      if (signalingClientRef.current || mediaChannelRef.current) {
        console.error('The signaling client or webrtc client has already been initialized.');
        return;
      }

      // Create the signaling client and webrtc client.
      signalingClientRef.current = new OmeSignalingClient(config.signalingServerUrl);
      mediaChannelRef.current = new MediaChannel(config, signalingClientRef.current);

      // add event listener
      const { onConnectionStateChange = () => {}, onOnlineStateChange = () => {} } = config;
      signalingClientRef.current.on('connectionstatechange', onConnectionStateChange);
      signalingClientRef.current.on('onlinestatechange', onOnlineStateChange);

      // connect
      if (autoConnect) mediaChannelRef.current?.connect();
    }
  }, [config, autoConnect]);

  // Close the signaling client and webrtc client.
  const close = useCallback(() => {
    if (mediaChannelRef.current) {
      mediaChannelRef.current.close();
      mediaChannelRef.current = null;
    }

    if (signalingClientRef.current) {
      signalingClientRef.current.close();
      signalingClientRef.current = null;
    }
  }, []);

  // This effect is used to create a WebRTC client and connect
  useEffect(() => {
    initialize();

    return () => {
      close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.signalingServerUrl]);

  return mediaChannelRef;
}
