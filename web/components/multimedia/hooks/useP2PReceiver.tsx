import { useEffect, useCallback, useRef } from 'react';
import { RtpH264Player } from '../lib/RtpH264Player';
import { LibP2PNode } from '../../p2p/lib/LibP2PNode';

export interface Config {
  canvasRef: React.RefObject<HTMLCanvasElement>;
  libp2pRef: React.RefObject<LibP2PNode | undefined>;
}

export function useP2PReceiver(config: Config) {
  const rtpH264Player = useRef<RtpH264Player | null>(null);

  // Initialize and connect the WebRTC client.
  const initialize = useCallback(() => {
    if (!config.canvasRef.current) {
      console.warn('The canvas element is not available.');
      return;
    }

    if (!config.libp2pRef?.current) {
      console.warn('The libp2p node is not available.');
      return;
    }

    rtpH264Player.current = new RtpH264Player(config.canvasRef.current);
    rtpH264Player.current?.initialize();
    // Subscribe to the 'rtp' topic
    config.libp2pRef.current.subscribe('rtp', (data) => {
      // console.debug('Received message:', data);

      if (config.libp2pRef?.current) {
        // console.debug('Publishing to libp2p:', event.data);
        // config.libp2pRef.current.publish('rtp', data);
      }

      const buffer = Buffer.from(data);
      rtpH264Player.current?.decode(buffer);
    });
  }, [config]);

  // Close the WebRTC client.
  const close = useCallback(() => {
    if (rtpH264Player.current) {
      rtpH264Player.current.close();
      rtpH264Player.current = null;
    }
  }, [config]);

  // This effect is used to create a WebRTC client and connect
  useEffect(() => {
    initialize();

    return () => {
      close();
    };
  }, [config.libp2pRef.current]);

  return null;
}

export default useP2PReceiver;
