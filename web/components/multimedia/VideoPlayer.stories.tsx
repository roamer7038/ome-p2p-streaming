import type { Meta, StoryObj } from '@storybook/react';
import { VideoPlayer } from './VideoPlayer';

const meta: Meta = {
  title: 'multimedia/RTPVideoPlayer',
  component: VideoPlayer,
  parameters: {
    layout: 'fullscreen'
  }
};
export default meta;
type Story = StoryObj<typeof VideoPlayer>;

export const RTPVideoPlayer: StoryObj<typeof VideoPlayer> = {
  args: {
    signalingServerUrl: 'ws://localhost:8080/app/qe651100810'
  },
  render: (args) => <VideoPlayer {...args} />
};
