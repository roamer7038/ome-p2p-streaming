import * as Comlink from 'comlink';

export class H264Decoder {
  private decoder: VideoDecoder;
  private codec: string | undefined;
  private firstKeyframe: boolean = false;
  private _onoutput: (frame: VideoFrame) => void = () => {};

  constructor() {
    console.debug('VideoDecoder: Created');

    this.decoder = new VideoDecoder({
      output: (frame: VideoFrame) => {
        // console.debug('VideoDecoder: Frame', frame);
        this._onoutput(frame);
        // 適切にフレームを閉じる必要あり
        frame.close();
      },
      error: (error: DOMException) => {
        console.error('VideoDecoder: Error', error);
      }
    });
  }

  initialize(offscreenCanvas: OffscreenCanvas) {
    console.debug('VideoDecoder: Initialized with OffscreenCanvas');
    const ctx = offscreenCanvas.getContext('2d');
    // 初期化
    this.firstKeyframe = false;
    ctx?.clearRect(0, 0, offscreenCanvas.width, offscreenCanvas.height);

    // デコードしたフレームを描画
    this._onoutput = (frame: VideoFrame) => {
      if (ctx) {
        ctx.drawImage(frame, 0, 0, offscreenCanvas.width, offscreenCanvas.height);
      }
    };
  }

  decode(buffer: Buffer, timestamp: number, isKeyframe: boolean) {
    // NALUTypeを取得
    const nalUnitType = buffer[4] & 0x1f;
    // console.debug('VideoDecoder: NALUType', nalUnitType);

    // デコーダにcodecを設定
    if (!this.codec && nalUnitType === 7) {
      let sps = buffer;

      // Annex B形式なら先頭の0x00 0x00 0x00 0x01を除去
      if (this.isAnnexB(buffer)) {
        sps = buffer.slice(4);
      }

      // profile-level-idを取得（Uint8ArrayからBufferに変換）
      const profile_level_id = Buffer.from(sps.slice(1, 4)).toString('hex');
      // codecを設定
      this.codec = `avc1.${profile_level_id}`;

      // デコーダを設定
      this.decoder.configure({ codec: this.codec });
    }

    if (!this.codec) {
      return; // codecが設定されていない場合はデコードしない
    }

    // Annex B形式のNALUのみをデコード
    if (!this.firstKeyframe) {
      if (!isKeyframe) {
        return; // 最初のキーフレームまではデコードしない
      }
      this.firstKeyframe = true;
    }

    const encodedVideoChunk = new EncodedVideoChunk({
      type: isKeyframe ? 'key' : 'delta',
      timestamp: timestamp,
      data: buffer
    });

    try {
      this.decoder.decode(encodedVideoChunk);
    } catch (error) {
      console.error('VideoDecoder: Error', error);
      throw error;
    }
  }

  close() {
    this.decoder.close();
  }

  isAnnexB(buffer: Buffer): boolean {
    return buffer[0] === 0x00 && buffer[1] === 0x00 && buffer[2] === 0x00 && buffer[3] === 0x01;
  }
}

Comlink.expose(new H264Decoder());
