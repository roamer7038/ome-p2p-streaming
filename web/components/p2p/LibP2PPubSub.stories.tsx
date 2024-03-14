import type { Meta, StoryObj } from '@storybook/react';
import { useLibP2PNode } from './hooks/useLibP2PNode';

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
    addr: process.env.STORYBOOK_BOOT_NODE_ADDR
  },
  render: (args) => <LibP2PNode {...args} />
};

export const Subscriber: StoryObj<typeof LibP2PNode> = {
  render: () => <LibP2PNode />
};
