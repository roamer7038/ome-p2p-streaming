import { useRef } from 'react';
import { useP2PReceiver } from './hooks/useP2PReceiver';
import type { LibP2PNode } from '../p2p/lib/LibP2PNode';
import { useLibP2PNode } from '../p2p/hooks/useLibP2PNode';

export interface P2PVideoPlayerProps {
  width?: number;
  height?: number;

  // libp2pRef?: React.RefObject<LibP2PNode | undefined>;
}

export function P2PVideoPlayer(props: P2PVideoPlayerProps) {
  const { width = 1280, height = 640 } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const { libp2pRef } = useLibP2PNode();

  // useRtpReceiverカスタムフックを使用して、WebRTCクライアントを初期化および接続する
  useP2PReceiver({ canvasRef, libp2pRef });

  return <canvas ref={canvasRef} width={width} height={height} />;
}

export default P2PVideoPlayer;
