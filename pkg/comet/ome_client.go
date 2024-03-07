package comet

import (
	"context"

	"github.com/pion/webrtc/v3"
	"github.com/sirupsen/logrus"
)

type OmeClient struct {
	url string
	sc  *SignalingClient
	pc  *webrtc.PeerConnection

	ctx    context.Context
	logger *logrus.Logger

	// notify when gathering is complete
	GatherComplete chan bool

	// OnTrack not supported in WebAssembly builds
	onTrack                    func()
	OnDataChannel              func(*webrtc.DataChannel)
	OnICECandidate             func(*webrtc.ICECandidate)
	OnConnectionStateChange    func(webrtc.PeerConnectionState)
	OnICEConnectionStateChange func(webrtc.ICEConnectionState)
	OnICEGatheringStateChange  func(webrtc.ICEGathererState)
	OnNegotiationNeeded        func()
	OnSignalingStateChange     func(webrtc.SignalingState)
}

func NewOmeClient(url string, logger *logrus.Logger) *OmeClient {
	sc := NewSignalingClient(url)

	sc.SetLogger(logger)

	return &OmeClient{
		url: url,
		sc:  sc,

		logger: logger,
	}
}

func (c *OmeClient) Connect(ctx context.Context, config *webrtc.Configuration) error {
	c.ctx = ctx

	if err := c.sc.Connect(ctx); err != nil {
		return err
	}

	c.logger.Infof("[%s] Connected to signaling server", c.url)

	// request offer
	offer, err := c.sc.GetOffer()
	if err != nil {
		return err
	}

	// create configurations for peer connection
	var configurations webrtc.Configuration
	if config != nil {
		configurations = *config
	} else {
		configurations = webrtc.Configuration{
			ICEServers:         []webrtc.ICEServer{},
			ICETransportPolicy: webrtc.NewICETransportPolicy("relay"),
		}
	}

	// append ice servers
	configurations.ICEServers = append(configurations.ICEServers, offer.ICEServers...)

	c.logger.Debugf("[%s] Received offer: \n%s", c.url, offer.Sdp.SDP)

	c.pc, err = webrtc.NewPeerConnection(configurations)
	if err != nil {
		return err
	}

	// on track (wasm not supported)
	if c.onTrack != nil {
		c.onTrack()
	}
	// event handlers
	c.pc.OnICECandidate(c.onICECandidate)
	c.pc.OnConnectionStateChange(c.onConnectionStateChange)
	c.pc.OnDataChannel(c.onDataChannel)
	c.pc.OnICEConnectionStateChange(c.onICEConnectionStateChange)
	c.pc.OnNegotiationNeeded(c.onNegotiationNeeded)
	c.pc.OnSignalingStateChange(c.onSignalingStateChange)
	c.pc.OnICEGatheringStateChange(c.onICEGatheringStateChange)

	c.logger.Debugf("[%s] Created peer connection: %v", c.url, configurations)

	// set remote description
	if err := c.pc.SetRemoteDescription(*offer.Sdp); err != nil {
		return err
	}

	c.logger.Debugf("[%s] Set remote description", c.url)

	// add candidate
	if len(offer.Candidates) > 0 {
		for _, candidate := range offer.Candidates {
			if err := c.pc.AddICECandidate(candidate); err != nil {
				return err
			}
		}
	}

	// create answer
	answer, err := c.pc.CreateAnswer(nil)
	if err != nil {
		return err
	}

	c.logger.Debugf("[%s] Created answer: \n%s", c.url, answer.SDP)

	// set local description
	if err := c.pc.SetLocalDescription(answer); err != nil {
		return err
	}

	c.logger.Debugf("[%s] Set local description", c.url)

	// send answer
	if err := c.sc.SendAnswer(&answer); err != nil {
		return err
	}

	c.logger.Debugf("[%s] Sent answer", c.url)

	// OnMessage (wait notify and keeyalive)
	c.sc.OnMessage(func(msg *SignalingMessage) {
		if msg.Command == "notification" {
			c.logger.Debugf("[%s] Received notification: %v", c.url, msg.Message)
		}
	})

	return nil
}

func (c *OmeClient) Close() error {
	if err := c.sc.Close(); err != nil {
		return err
	}

	if err := c.pc.Close(); err != nil {
		return err
	}

	c.logger.Infof("[%s] Closed", c.url)
	return nil
}

func (c *OmeClient) onDataChannel(channel *webrtc.DataChannel) {
	c.logger.Infof("[%s] Received data channel: %v", c.url, channel)

	if c.OnDataChannel != nil {
		c.OnDataChannel(channel)
	}
}

func (c *OmeClient) onICECandidate(candidate *webrtc.ICECandidate) {
	if candidate == nil {
		return
	}

	candidateInit := webrtc.ICECandidateInit{
		Candidate:     candidate.ToJSON().Candidate,
		SDPMid:        candidate.ToJSON().SDPMid,
		SDPMLineIndex: candidate.ToJSON().SDPMLineIndex,
	}

	c.logger.Debugf("[%s] Received candidate: %v", c.url, candidateInit)

	candidates := []webrtc.ICECandidateInit{candidateInit}

	if err := c.sc.SendCandidates(candidates); err != nil {
		c.logger.Errorf("[%s] Failed to send candidate: %v", c.url, err)
	}

	c.logger.Debugf("[%s] Sent candidate: %v", c.url, candidateInit)

	if c.OnICECandidate != nil {
		c.OnICECandidate(candidate)
	}
}

func (c *OmeClient) onConnectionStateChange(connectionState webrtc.PeerConnectionState) {
	c.logger.Infof("[%s] Connection state changed: %s", c.url, connectionState.String())

	if c.OnConnectionStateChange != nil {
		c.OnConnectionStateChange(connectionState)
	}
}

func (c *OmeClient) onICEConnectionStateChange(connectionState webrtc.ICEConnectionState) {
	c.logger.Debugf("[%s] ICE connection state changed: %s", c.url, connectionState.String())

	if c.OnICEConnectionStateChange != nil {
		c.OnICEConnectionStateChange(connectionState)
	}
}

func (c *OmeClient) onICEGatheringStateChange(gathererState webrtc.ICEGathererState) {
	c.logger.Debugf("[%s] ICE gathering state changed: %s", c.url, c.pc.ICEGatheringState())

	if c.pc.ICEGatheringState() == webrtc.ICEGatheringStateComplete {
		c.GatherComplete <- true
	}
}

func (c *OmeClient) onNegotiationNeeded() {
	c.logger.Debugf("[%s] Negotiation needed", c.url)

	if c.OnNegotiationNeeded != nil {
		c.OnNegotiationNeeded()
	}
}

func (c *OmeClient) onSignalingStateChange(signalingState webrtc.SignalingState) {
	c.logger.Debugf("[%s] Signaling state changed: %s", c.url, signalingState.String())

	if c.OnSignalingStateChange != nil {
		c.OnSignalingStateChange(signalingState)
	}
}

// OnTrack is not supported in WebAssembly builds.
func (c *OmeClient) OnTrack(f func(*webrtc.TrackRemote, *webrtc.RTPReceiver)) {
	c.onTrack = func() {
		c.pc.OnTrack(f)
	}
}
