import 'buffer';
import { RtpPacket, H264RtpPayload } from 'werift-rtp';

export class Rtp {
  private start = false;
  private fragment: Buffer = Buffer.alloc(0);

  constructor() {}

  deserialize(buffer: Buffer) {
    return RtpPacket.deSerialize(buffer);
  }

  depacketize(buffer: Buffer) {
    const rtpPacket = RtpPacket.deSerialize(buffer);
    switch (rtpPacket.header.payloadType) {
      case 96:
      case 98:
        return this.depacketizeH264(rtpPacket);
      default:
        return null;
    }
  }

  private depacketizeH264(rtpPacket: RtpPacket) {
    const h264payload = H264RtpPayload.deSerialize(rtpPacket.payload, this.fragment);

    if (!this.start && h264payload.s) {
      this.start = true;
    } else if (!this.start) {
      return null; // スタートフラグが立っていない場合は無視
    }

    // packetization-modeが1の場合は分割されている可能性がある
    if (h264payload.fragment) {
      this.fragment = h264payload.fragment;
      return null; // フラグメントがまだ形成されていない場合はnullを返す
    } else {
      this.fragment = Buffer.alloc(0); // フラグメントバッファをリセット
    }

    return {
      payload: h264payload.payload,
      timestamp: rtpPacket.header.timestamp,
      isKeyframe: h264payload.isKeyframe
    };
  }
}

export default Rtp;
