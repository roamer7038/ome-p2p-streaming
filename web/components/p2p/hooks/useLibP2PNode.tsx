import { useEffect, useState, useRef, useCallback } from 'react';
import { LibP2PNode } from '../lib/LibP2PNode';

export function useLibP2PNode(addr?: string) {
  const libp2pRef = useRef<LibP2PNode>();
  const [multiaddrs, setMultiaddrs] = useState<string[]>([]);
  const [peers, setPeers] = useState<string[]>([]);
  const [urlParams, setUrlParams] = useState('');

  // libp2pノードを作成する
  const createNode = useCallback(async () => {
    // URLパラメータからマルチアドレスを取得し、libp2pノードを作成する
    const libp2p = addr ? await LibP2PNode.create(addr) : await LibP2PNode.createFromUrlParams();
    if (libp2p) {
      libp2pRef.current = libp2p;

      libp2p.on('onconnect', (peers) => {
        setPeers(peers);
      });

      libp2p.on('ondisconnect', (peers) => {
        setPeers(peers);
      });

      libp2p.on('onlisten', (multiaddrs) => {
        setMultiaddrs(multiaddrs);

        // リッスン用のマルチアドレス付URLを生成する
        const urlParams = LibP2PNode.createUrlParams(multiaddrs[0]);
        const url = `http://localhost:6006/?path=/story/multimedia-rtpvideoplayer--child-rtp-video-player&${urlParams}`
        console.log('link to subscriber:', url);
        setUrlParams(urlParams);
      });
    }
  }, [addr]);

  useEffect(() => {
    createNode();

    return () => {
      // libp2pノードをクリアする
      if (libp2pRef.current) {
        libp2pRef.current.stop();
        libp2pRef.current = undefined;
      }
    };
  }, [createNode]);

  return { libp2pRef, multiaddrs, peers, urlParams };
}

export default useLibP2PNode;
