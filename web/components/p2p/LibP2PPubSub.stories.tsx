import type { Meta, StoryObj } from '@storybook/react';
import { useLibP2PNode } from './hooks/useLibP2PNode';

const bootNodeAddr = '/ip4/172.27.79.121/tcp/58080/ws/p2p/12D3KooWJgSiZ4qMVr6VC3QWh6tmrqBLGTu2CySAgCegbRVMUYsJ';

function LibP2PNode(props: { addr?: string }) {
  const { libp2p, multiaddrs, peers, urlParams } = useLibP2PNode(props.addr);

  return (
    <>
      <div>
        <h2>Listening Addresses</h2>
        <ul>
          {multiaddrs.map((addr) => (
            <li key={addr}>{addr}</li>
          ))}
        </ul>
      </div>

      <div>
        <h2>Peer List</h2>
        <ul>
          {peers.map((peer) => (
            <li key={peer}>{peer}</li>
          ))}
        </ul>
      </div>

      {urlParams && (
        <a href={`../?path=/story/libp2p-pubsub--subscriber&${urlParams}`} target="_blank">
          <button>Go to Subscriber</button>
        </a>
      )}
    </>
  );
}

const meta: Meta = {
  title: 'libp2p/pubsub',
  component: LibP2PNode,
  parameters: {
    layout: 'fullscreen'
  }
};
export default meta;

export const Publisher: StoryObj<typeof LibP2PNode> = {
  args: {
    addr: bootNodeAddr
  },
  render: (args) => <LibP2PNode {...args} />
};

export const Subscriber: StoryObj<typeof LibP2PNode> = {
  render: () => <LibP2PNode />
};
