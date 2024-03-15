import { EventEmitter } from 'events';
import { createLibp2p, Libp2p } from 'libp2p';
import { dcutr } from '@libp2p/dcutr';
import { identify } from '@libp2p/identify';
import { circuitRelayTransport } from '@libp2p/circuit-relay-v2';
import { webRTC } from '@libp2p/webrtc';
import { webSockets } from '@libp2p/websockets';
import * as filters from '@libp2p/websockets/filters';
import { noise } from '@chainsafe/libp2p-noise';
import { yamux } from '@chainsafe/libp2p-yamux';
import { gossipsub, GossipSub } from '@chainsafe/libp2p-gossipsub';
import { multiaddr } from '@multiformats/multiaddr';

export class LibP2PNode extends EventEmitter {
  private _libp2p: Libp2p;

  constructor(libp2p: Libp2p) {
    super();

    this._libp2p = libp2p;
    this.setEventListeners();
  }

  stop() {
    this._libp2p.stop();
  }

  // libp2pノードを作成し、指定されたアドレスにダイヤルする
  static async create(addr: string) {
    const libp2p = await createLibp2p({
      addresses: {
        listen: ['/webrtc']
      },
      transports: [
        webSockets({ filter: filters.all }),
        webRTC(),
        // support dialing/listening on Circuit Relay addresses
        circuitRelayTransport({
          // make a reservation on any discovered relays - this will let other
          // peers use the relay to contact us
          discoverRelays: 1
        })
      ],
      connectionEncryption: [noise()],
      streamMuxers: [yamux()],
      connectionGater: {
        denyDialMultiaddr: () => {
          return false;
        }
      },
      services: {
        identify: identify(),
        dcutr: dcutr(),
        pubsub: gossipsub()
      },
      connectionManager: {
        minConnections: 0
      }
    });

    await libp2p.dial(multiaddr(addr)).catch((err) => {
      console.error('Failed to dial:', err);
      throw err;
    });

    return new LibP2PNode(libp2p);
  }

  // Base64でエンコードされたマルチアドレスを使用してLibP2Pノードを作成する
  static createFromUrlParams() {
    const urlParams = new URLSearchParams(window.location.search);
    const base64Addr = urlParams.get('peer');
    if (!base64Addr) {
      console.warn('The "addr" URL parameter is not available.');
      return null;
    }

    const addr = atob(base64Addr);
    return this.create(addr);
  }

  // URLパラメータを生成する
  static createUrlParams(addr: string) {
    return new URLSearchParams({ peer: btoa(addr) }).toString();
  }

  get self() {
    return this._libp2p;
  }

  private setEventListeners() {
    // https://libp2p.github.io/js-libp2p/interfaces/_libp2p_interface.Libp2pEvents.html

    this._libp2p.addEventListener('start', () => {
      console.debug('libp2p has started');
    });

    this._libp2p.addEventListener('stop', () => {
      console.debug('libp2p has stopped');
    });

    this._libp2p.addEventListener('connection:open', () => {
      console.debug('libp2p has opened a connection');

      const peers = this._libp2p.getPeers().map((peer) => peer?.toString()) || [];
      console.debug('Connected to peers:', peers);
      this.emit('onconnect', peers);
    });

    this._libp2p.addEventListener('connection:close', () => {
      console.debug('libp2p has closed a connection');

      const peers = this._libp2p.getPeers().map((peer) => peer?.toString()) || [];
      console.debug('Connected to peers:', peers);
      this.emit('ondisconnect', peers);
    });

    this._libp2p.addEventListener('self:peer:update', () => {
      console.debug('libp2p has updated its peer list');

      const multiaddrs = this._libp2p.getMultiaddrs().map((addr) => addr?.toString());
      console.debug('Listening on addresses:', multiaddrs);
      this.emit('onlisten', multiaddrs);
    });
  }

  // メッセージを送信する
  async publish(topic: string, data: Uint8Array) {
    const pubsub = this._libp2p.services.pubsub as GossipSub;
    if (!pubsub) {
      console.warn('The pubsub service is not available.');
      return;
    }

    // サブスクライバーがいない場合は送らない
    if (pubsub.getSubscribers(topic).length === 0) {
      // console.warn('No subscribers for the topic:', topic);
      return;
    }

    await pubsub.publish(topic, data);
    // console.debug('Published message:', data);
  }

  // サブスクライブ登録する
  async subscribe(topic: string, handler: (data: Uint8Array) => void) {
    const pubsub = this._libp2p.services.pubsub as GossipSub;
    if (!pubsub) {
      console.warn('The pubsub service is not available.');
      return;
    }

    pubsub.addEventListener('message', (msg) => {
      // console.log('Received message:', msg);
      handler(msg.detail.data);
    });

    await pubsub.subscribe(topic);
  }
}

export default LibP2PNode;
