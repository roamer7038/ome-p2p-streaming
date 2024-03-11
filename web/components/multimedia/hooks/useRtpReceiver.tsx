import { useEffect, useCallback, useRef } from 'react';
import { WebRTCClient, WebRTCClientConfiguration } from '../lib/WebRTCClient';

export interface Config extends WebRTCClientConfiguration {}

export function useRtpReceiver(config: Config) {
  const webrtcClientRef = useRef<WebRTCClient | null>(null);

  // Initialize and connect the WebRTC client.
  const initialize = useCallback(() => {
    if (webrtcClientRef.current) {
      console.error('The WebRTC client has already been initialized.');
      return;
    }

    // Create the WebRTC client.
    webrtcClientRef.current = new WebRTCClient(config);

    // connect
    webrtcClientRef.current.connect();
  }, [config]);

  // Close the WebRTC client.
  const close = useCallback(() => {
    if (webrtcClientRef.current) {
      webrtcClientRef.current.close();
      webrtcClientRef.current = null;
    }
  }, []);

  // This effect is used to create a WebRTC client and connect
  useEffect(() => {
    initialize();

    return () => {
      close();
    };
  }, [initialize, close]);

  return webrtcClientRef.current;
}

export default useRtpReceiver;
