import * as Comlink from 'comlink';

export class H264Decoder {
  private decoder: VideoDecoder;
  private config: VideoDecoderConfig = { codec: 'avc1.42E01F' };
  private firstKeyframe: boolean = false;
  private _onoutput: (frame: VideoFrame) => void = () => {};

  constructor(config?: VideoDecoderConfig) {
    console.debug('VideoDecoder: Created');

    this.decoder = new VideoDecoder({
      output: (frame: VideoFrame) => {
        console.debug('VideoDecoder: Frame', frame);
        this._onoutput(frame);
        // 適切にフレームを閉じる必要あり
        frame.close();
      },
      error: (error: DOMException) => {
        console.error('VideoDecoder: Error', error);
      }
    });

    this.config = config ?? this.config;
    this.decoder.configure(this.config);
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
}

Comlink.expose(new H264Decoder());
