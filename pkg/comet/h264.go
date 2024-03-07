package comet

import (
	"time"

	"github.com/bluenviron/mediacommon/pkg/codecs/h264"
)

type H264Avcc struct {
	IsKeyFrame bool
	Au         [][]byte
	Pts        time.Duration
	Type       h264.NALUType
}

// returns the AnnexB format of the H264Avcc structure.
func (h *H264Avcc) AnnexB() ([]byte, error) {
	annexb, err := h264.AnnexBMarshal(h.Au)
	if err != nil {
		return nil, err
	}

	return annexb, nil
}
