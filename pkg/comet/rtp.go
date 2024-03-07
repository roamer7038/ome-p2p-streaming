package comet

import (
	"time"

	"github.com/bluenviron/gortsplib/v3/pkg/formats"
	"github.com/bluenviron/gortsplib/v3/pkg/formats/rtph264"
	"github.com/bluenviron/mediacommon/pkg/codecs/h264"

	"github.com/pion/rtp"
	"github.com/sirupsen/logrus"
)

// TODO: SDPなどから取得するようにする
const (
	H264PayloadType = 98
	OpusPayloadType = 111
)

// RtpReader provides the ability to extract media payload from RTP packets.
type RtpReader struct {
	h264Decoder *rtph264.Decoder

	logger *logrus.Logger
}

// NewRtpReader creates a new RtpReader instance.
func NewRtpReader(logger *logrus.Logger) (*RtpReader, error) {
	h264format := &formats.H264{
		PacketizationMode: 1,
	}

	decoder, err := h264format.CreateDecoder2()
	if err != nil {
		return nil, err
	}

	return &RtpReader{
		h264Decoder: decoder,
		logger:      logger,
	}, nil
}

// Read the RTP packet and returns the payload.
func (r *RtpReader) Read(data []byte) ([]byte, time.Duration, error) {
	packet := &rtp.Packet{}
	err := packet.Unmarshal(data)
	if err != nil {
		return nil, 0, err
	}

	return r.Decode(*packet)
}

// Decode the RTP packet and returns the payload.
// 再生可能なフレームを構築する．
func (r *RtpReader) Decode(packet rtp.Packet) ([]byte, time.Duration, error) {
	switch packet.PayloadType {
	case H264PayloadType:
		// PacketizationModeが有効なRTPの場合，Fu-A（分割）パケットが送られてくるため，
		// アクセスユニットを構築するために内部でパケットをバッファリングしている
		au, pts, err := r.h264Decoder.Decode(&packet)
		if err != nil {
			// パケットが不足している場合はnilを返す（次のパケットを待つ）
			if err == rtph264.ErrMorePacketsNeeded || err == rtph264.ErrNonStartingPacketAndNoPrevious {
				return nil, 0, nil
			}

			return nil, 0, err
		}

		// 主なNALユニットタイプの種類
		// IDR: Instantaneous Decoder Refresh (Key Frame)
		// Non-IDR: Non-Key Frame
		// SPS: Sequence Parameter Set
		// PPS: Picture Parameter Set
		// SEI: Supplemental Enhancement Information
		typ := h264.NALUType(au[0][0] & 0x1f)

		frame := &H264Avcc{
			IsKeyFrame: typ == h264.NALUTypeIDR,
			Au:         au,
			Pts:        pts,
			Type:       typ,
		}

		// frameのペイロード以外をログに出力する
		r.logger.Debugf("Type: %s, IsKeyFrame: %t, Pts: %d, Payload Length: %d", frame.Type, frame.IsKeyFrame, frame.Pts, len(packet.Payload))

		// Annex-B形式に変換する
		// WebCodecs APIのデコーダで取り扱いやすくするため
		annexb, err := frame.AnnexB()
		if err != nil {
			return nil, 0, err
		}

		return annexb, pts, nil
	}

	return nil, 0, nil
}
