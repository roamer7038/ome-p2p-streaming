import { useEffect, useCallback, useRef } from 'react';
import { WebRTCClient, WebRTCClientConfiguration } from '../lib/WebRTCClient';
import { RtpH264Player } from '../lib/RtpH264Player';

export interface Config extends WebRTCClientConfiguration {
  canvasRef: React.RefObject<HTMLCanvasElement>;
}

export function useRtpReceiver(config: Config) {
  const rtpH264Player = useRef<RtpH264Player | null>(null);
  const webrtcClientRef = useRef<WebRTCClient | null>(null);

  // Initialize and connect the WebRTC client.
  const initialize = useCallback(() => {
    if (!config.canvasRef.current) {
      console.warn('The canvas element is not available.');
      return;
    }

    if (webrtcClientRef.current) {
      console.error('The WebRTC client has already been initialized.');
      return;
    }

    // Create the WebRTC client.
    rtpH264Player.current = new RtpH264Player(config.canvasRef.current);
    webrtcClientRef.current = new WebRTCClient(config);
    webrtcClientRef.current.ondatachannel = (event) => {
      const { channel } = event;

      channel.onopen = () => {
        console.debug('DataChannel: Opened data channel');
        rtpH264Player.current?.initialize();
      };

      channel.onclose = () => {
        console.debug('DataChannel: Closed data channel');
        rtpH264Player.current?.close();
      };

      channel.onmessage = (event) => {
        // console.debug('DataChannel: Received message:', event.data);
        const buffer = Buffer.from(event.data);
        rtpH264Player.current?.decode(buffer);
      };
    };

    // connect
    webrtcClientRef.current.connect();
  }, [config]);

  // Close the WebRTC client.
  const close = useCallback(() => {
    if (rtpH264Player.current) {
      rtpH264Player.current.close();
      rtpH264Player.current = null;
    }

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
