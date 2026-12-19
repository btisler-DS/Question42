import { forceLayout, type LayoutInput } from '../../lib/explorer/layout';

self.onmessage = ({ data }: MessageEvent<LayoutInput>) => {
  const positions = forceLayout(data);
  self.postMessage(positions, { transfer: [positions.buffer] });
};
