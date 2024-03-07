package comet

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/pion/webrtc/v3"
	"github.com/sirupsen/logrus"
	"nhooyr.io/websocket"
)

// SignalingMessage defines the WebRTC signaling protocol for OvenMediaEngine.
// https://airensoft.gitbook.io/ovenmediaengine/streaming/webrtc-publishing
type SignalingMessage struct {
	Command string `json:"command,omitempty"`
	// Included in the response to request_offer
	Id         int64                      `json:"id,omitempty"`
	PeerId     int64                      `json:"peerId,omitempty"`
	Sdp        *webrtc.SessionDescription `json:"sdp,omitempty"`
	Candidates []webrtc.ICECandidateInit  `json:"candidates,omitempty"`
	ICEServers []webrtc.ICEServer         `json:"iceServers,omitempty"`
	// Response Code
	Code int64 `json:"code,omitempty"`
	// Notification Message
	Message interface{} `json:"message,omitempty"`
}

// MarshalJSON outputs the SignalingMessage structure in JSON format.
func (msg SignalingMessage) MarshalJSON() ([]byte, error) {
	type Alias SignalingMessage

	return json.Marshal(&struct {
		*Alias
	}{
		Alias: (*Alias)(&msg),
	})
}

// UnmarshalJSON parses the SignalingMessage structure from JSON format.
func (msg *SignalingMessage) UnmarshalJSON(data []byte) error {
	type Alias SignalingMessage

	aux := &struct {
		*Alias
	}{
		Alias: (*Alias)(msg),
	}
	if err := json.Unmarshal(data, &aux); err != nil {
		return err
	}

	return nil
}

// SignalingClient is a WebSocket-based client for WebRTC signaling with OvenMediaEngine.
type SignalingClient struct {
	url    string
	id     int64
	socket *websocket.Conn
	ctx    context.Context

	logger *logrus.Logger
}

// NewSignalingClient creates a new SignalingClient instance.
func NewSignalingClient(url string) *SignalingClient {
	return &SignalingClient{
		url: url,
	}
}

func (c *SignalingClient) SetLogger(logger *logrus.Logger) {
	c.logger = logger
}

// Connect to the OvenMediaEngine server.
func (c *SignalingClient) Connect(ctx context.Context) error {
	c.ctx = ctx

	socket, _, err := websocket.Dial(ctx, c.url, nil)
	if err != nil {
		return err
	}

	c.socket = socket

	return nil
}

// Close the connection.
func (c *SignalingClient) Close() error {
	return c.socket.Close(websocket.StatusNormalClosure, "")
}

// Send a message to request an offer SDP and ICE candidates.
func (c *SignalingClient) GetOffer() (*SignalingMessage, error) {
	if c.socket == nil {
		return nil, fmt.Errorf("SignalingClient is not connected")
	}

	// create a request_offer message
	msg, err := SignalingMessage{Command: "request_offer"}.MarshalJSON()
	if err != nil {
		return nil, err
	}

	// send the message
	if err := c.socket.Write(c.ctx, websocket.MessageText, msg); err != nil {
		return nil, err
	}

	// receive a response
	_, msg, err = c.socket.Read(c.ctx)
	if err != nil {
		return nil, err
	}

	// parse the response
	var response SignalingMessage
	if err := json.Unmarshal(msg, &response); err != nil {
		return nil, err
	}

	// set the id
	c.id = response.Id

	return &response, nil
}

// Send an answer SDP.
func (c *SignalingClient) SendAnswer(sdp *webrtc.SessionDescription) error {
	if c.socket == nil {
		return fmt.Errorf("SignalingClient is not connected")
	}

	// create a answer message
	msg, err := SignalingMessage{Command: "answer", Id: c.id, Sdp: sdp}.MarshalJSON()
	if err != nil {
		return err
	}

	// send the message
	if err := c.socket.Write(c.ctx, websocket.MessageText, msg); err != nil {
		return err
	}

	return nil
}

// Send ICE candidates.
func (c *SignalingClient) SendCandidates(candidates []webrtc.ICECandidateInit) error {
	if c.socket == nil {
		return fmt.Errorf("SignalingClient is not connected")
	}

	// create candidates message
	msg, err := SignalingMessage{Command: "candidate", Id: c.id, Candidates: candidates}.MarshalJSON()
	if err != nil {
		return err
	}

	// send the message
	if err := c.socket.Write(c.ctx, websocket.MessageText, msg); err != nil {
		return err
	}

	return nil
}

// OnMessage registers a callback function to receive messages.
func (c *SignalingClient) OnMessage(callback func(msg *SignalingMessage)) error {
	if c.socket == nil {
		return fmt.Errorf("SignalingClient is not connected")
	}

	go func() {
		for {
			// wait for the close message
			_, msg, err := c.socket.Read(c.ctx)
			if err != nil {
				return
			}

			var response SignalingMessage
			if err := json.Unmarshal(msg, &response); err != nil {
				return
			}

			callback(&response)
		}
	}()

	return nil
}
