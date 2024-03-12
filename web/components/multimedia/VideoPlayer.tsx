import { useEffect, useRef, Ref } from 'react';
import { useRtpReceiver } from './hooks/useRtpReceiver';

export interface VideoPlayerProps {
  signalingServerUrl: string;
  width?: number;
  height?: number;
}

export function VideoPlayer(props: VideoPlayerProps) {
  const { signalingServerUrl, width = 1280, height = 640 } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // useRtpReceiverカスタムフックを使用して、WebRTCクライアントを初期化および接続する
  useRtpReceiver({ signalingServerUrl, canvasRef });

  return <canvas ref={canvasRef} width={width} height={height} />;
}

export default VideoPlayer;
