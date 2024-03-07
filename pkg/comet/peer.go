package comet

import (
	"sync"

	"github.com/pion/webrtc/v3"
)

var iceServers = []webrtc.ICEServer{
	{
		URLs: []string{"stun:stun.l.google.com:19302"},
	},
}

// Peer is a subscriber of a stream.
type Peer struct {
	sync.RWMutex

	id string
	pc *webrtc.PeerConnection
	dc *webrtc.DataChannel

	candidates []webrtc.ICECandidateInit
	// notify when gathering is complete
	GatherComplete chan bool
}

// NewPeer creates a new Peer instance.
func NewPeer(id string) (*Peer, error) {
	configurations := webrtc.Configuration{
		ICEServers: iceServers,
	}

	pc, err := webrtc.NewPeerConnection(configurations)
	if err != nil {
		return nil, err
	}

	dc, err := pc.CreateDataChannel("rtp", nil)
	if err != nil {
		return nil, err
	}

	s := &Peer{
		id:             id,
		pc:             pc,
		dc:             dc,
		GatherComplete: make(chan bool),
	}

	// gather candidates
	pc.OnICECandidate(func(c *webrtc.ICECandidate) {
		if c == nil {
			s.GatherComplete <- true
			return
		}

		s.Lock()
		defer s.Unlock()

		s.candidates = append(s.candidates, c.ToJSON())
	})

	pc.OnICEGatheringStateChange(func(state webrtc.ICEGathererState) {
		if pc.ICEGatheringState() == webrtc.ICEGatheringStateComplete {
			s.GatherComplete <- true
		}
	})

	return s, nil
}

// Close the Peer.
func (s *Peer) Close() error {
	return s.pc.Close()
}

// CreateOffer creates an offer with ice candidates.
func (s *Peer) CreateOffer() (*webrtc.SessionDescription, error) {
	offer, err := s.pc.CreateOffer(nil)
	if err != nil {
		return nil, err
	}

	err = s.pc.SetLocalDescription(offer)
	if err != nil {
		return nil, err
	}

	// wait for gathering to complete
	<-s.GatherComplete

	return s.pc.LocalDescription(), nil
}

// SetRemoteDescription sets the remote description.
func (s *Peer) SetRemoteDescription(desc webrtc.SessionDescription) error {
	return s.pc.SetRemoteDescription(desc)
}

// AddIceCandidate adds an ICE candidate.
func (s *Peer) AddICECandidate(candidate webrtc.ICECandidateInit) error {
	return s.pc.AddICECandidate(candidate)
}

// Candidates returns the ICE candidates.
func (s *Peer) Candidates() []webrtc.ICECandidateInit {
	s.RLock()
	defer s.RUnlock()

	return s.candidates
}

// DataChannel returns the data channel.
func (s *Peer) DataChannel() *webrtc.DataChannel {
	return s.dc
}

// LocalDescription returns the local description.
func (s *Peer) LocalDescription() *webrtc.SessionDescription {
	return s.pc.LocalDescription()
}

// RemoteDescription returns the remote description.
func (s *Peer) RemoteDescription() *webrtc.SessionDescription {
	return s.pc.RemoteDescription()
}

// SendData sends data to the subscriber.
func (s *Peer) SendData(data []byte) error {
	return s.dc.Send(data)
}

// Get the subscriber ID.
func (s *Peer) ID() string {
	return s.id
}
