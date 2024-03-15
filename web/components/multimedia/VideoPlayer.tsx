import { useRef } from 'react';
import { useRtpReceiver } from './hooks/useRtpReceiver';
import type { LibP2PNode } from '../p2p/lib/LibP2PNode';

export interface VideoPlayerProps {
  signalingServerUrl: string;
  width?: number;
  height?: number;

  libp2pRef?: React.RefObject<LibP2PNode | undefined>;
}

export function VideoPlayer(props: VideoPlayerProps) {
  const { signalingServerUrl, width = 1280, height = 640, libp2pRef } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // useRtpReceiverカスタムフックを使用して、WebRTCクライアントを初期化および接続する
  useRtpReceiver({ signalingServerUrl, canvasRef, libp2pRef });

  return <canvas ref={canvasRef} width={width} height={height} />;
}

export default VideoPlayer;
