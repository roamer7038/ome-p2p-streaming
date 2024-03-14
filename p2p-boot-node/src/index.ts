import fs from 'fs';
import path from 'path';
import url from 'url';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

import { createLibp2p } from 'libp2p';
import { createEd25519PeerId, exportToProtobuf, createFromProtobuf } from '@libp2p/peer-id-factory';
import { webSockets } from '@libp2p/websockets';
import * as filters from '@libp2p/websockets/filters';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { circuitRelayServer } from '@libp2p/circuit-relay-v2';
import { identify } from '@libp2p/identify';

import { initializeLogger } from 'logger';

// コマンドライン引数を解析する
const argv = yargs(hideBin(process.argv))
  .option('bind', {
    // `--bind`オプションが指定されていればその値を、そうでなければデフォルトの'0.0.0.0'を使用する
    alias: 'b',
    type: 'string',
    description: 'The address to bind to',
    default: '0.0.0.0'
  })
  .option('port', {
    // `--port`オプションが指定されていればその値を、そうでなければデフォルトの58080を使用する
    alias: 'p',
    type: 'number',
    description: 'The port to bind to',
    default: 58080
  })
  .help()
  .parseSync();

// console.logをオーバーライドし，ロギングを強化する．
initializeLogger();

// 現在のモジュールのディレクトリパスを取得する
const __dirname = path.dirname(url.fileURLToPath(import.meta.url));

// PeerIdを保存するファイルのパス
const PEER_ID_PATH = path.resolve(__dirname, 'peer-id.pb');

let peerId;

// ファイルが存在する場合は、その内容からPeerIdを再生成する
if (fs.existsSync(PEER_ID_PATH)) {
  const protobuf = fs.readFileSync(PEER_ID_PATH);
  peerId = await createFromProtobuf(protobuf);
} else {
  // ファイルが存在しない場合は、新たにPeerIdを生成する
  peerId = await createEd25519PeerId();

  // PeerIdをProtobuf形式でエクスポートし、ファイルに保存する
  const protobuf = exportToProtobuf(peerId);
  fs.writeFileSync(PEER_ID_PATH, protobuf);
}

// create a libp2p boot node
const server = await createLibp2p({
  peerId: peerId, // PeerId is generated if not provided
  // libp2p nodes are started by default, pass false to override this
  start: false,
  addresses: {
    // コマンドライン引数で指定されたアドレスを使用する
    listen: [`/ip4/${argv.bind}/tcp/${argv.port}/ws`]
  },
  transports: [webSockets({ filter: filters.all })],
  connectionEncryption: [noise()],
  streamMuxers: [yamux()],
  services: {
    identity: identify(),
    circuitRelay: circuitRelayServer({
      reservations: {
        maxReservations: Infinity
      }
    })
  },
  connectionManager: {
    minConnections: 0
  }
});

let currentPeers = server.getPeers().map((peer) => peer.toString());

// ピアの接続イベントを処理する
server.addEventListener('connection:open', () => {
  const newPeers = server.getPeers().map((peer) => peer.toString());
  const addedPeer = newPeers.filter((peer) => !currentPeers.includes(peer))[0];
  currentPeers = newPeers;
  console.debug('New peers:', addedPeer);
});

server.addEventListener('connection:close', () => {
  const newPeers = server.getPeers().map((peer) => peer.toString());
  const removedPeer = currentPeers.filter((peer) => !newPeers.includes(peer))[0];
  currentPeers = newPeers;
  console.debug('Removed peers:', removedPeer);
});

// start libp2p
await server.start();
console.log('libp2p has started');

const listenAddrs = server.getMultiaddrs().map((addr) => addr.toString());
console.log('libp2p is listening on:', listenAddrs);
