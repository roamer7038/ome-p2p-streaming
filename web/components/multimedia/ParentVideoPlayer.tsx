import { VideoPlayer } from './VideoPlayer';
import { useLibP2PNode } from '../p2p/hooks/useLibP2PNode';

export interface ParentVideoPlayerProps {
  signalingServerUrl: string;
  width?: number;
  height?: number;

  bootNodeAddr?: string;
}

export function ParentVideoPlayer(props: ParentVideoPlayerProps) {
  const { signalingServerUrl, width, height, bootNodeAddr } = props;

  const { libp2pRef } = useLibP2PNode(bootNodeAddr);

  return <VideoPlayer signalingServerUrl={signalingServerUrl} width={width} height={height} libp2pRef={libp2pRef} />;
}

export default ParentVideoPlayer;
