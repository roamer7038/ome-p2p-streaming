import type { Meta, StoryObj } from '@storybook/react';
import { VideoPlayer } from './VideoPlayer';
import { ParentVideoPlayer } from './ParentVideoPlayer';
import { P2PVideoPlayer } from './P2PVideoPlayer';

const meta: Meta = {
  title: 'multimedia/RTPVideoPlayer',
  component: VideoPlayer,
  parameters: {
    layout: 'fullscreen'
  }
};
export default meta;

export const RTPVideoPlayer: StoryObj<typeof VideoPlayer> = {
  args: {
    signalingServerUrl: 'ws://localhost:8080/app/qe651100810'
  },
  render: (args) => <VideoPlayer {...args} />
};

export const ParentRTPVideoPlayer: StoryObj<typeof ParentVideoPlayer> = {
  args: {
    // signalingServerUrl: 'ws://localhost:8080/app/qe651100810',
    signalingServerUrl: 'ws://localhost:8080/app/stream',
    bootNodeAddr: process.env.STORYBOOK_BOOT_NODE_ADDR
  },
  render: (args) => <ParentVideoPlayer {...args} />
};

export const ChildRTPVideoPlayer: StoryObj<typeof P2PVideoPlayer> = {
  args: {},
  render: (args) => <P2PVideoPlayer {...args} />
};
