//go:build !js
// +build !js

package comet

import (
	"context"
	"fmt"
	"sync"

	"github.com/pion/webrtc/v3"
	"github.com/sirupsen/logrus"
)

// Topic is a topic of a stream.
type Topic struct {
	// mutex
	sync.RWMutex
	// context
	ctx    context.Context
	cancel context.CancelFunc

	// topic name
	name string
	// subscribers
	subscribers map[string]*Peer
	// publisher (OvenMediaEngine Pull WebRTC)
	publisher *OmeClient
	// Broadcast Channel
	broadcast chan []byte
}

// NewTopic creates a new Topic instance.
func NewTopic(name string) *Topic {
	ctx, cancel := context.WithCancel(context.Background())

	return &Topic{
		ctx:    ctx,
		cancel: cancel,

		name:        name,
		subscribers: make(map[string]*Peer),
		broadcast:   make(chan []byte),
	}
}

// Close Topic
func (t *Topic) Close() {
	t.Lock()
	defer t.Unlock()

	t.cancel()

	for _, sub := range t.subscribers {
		sub.Close()
	}
	t.subscribers = nil

	if t.publisher != nil {
		t.publisher.Close()
	}
}

// AddPeer adds a subscriber to the topic.
func (t *Topic) AddPeer(sub *Peer) error {
	t.Lock()
	defer t.Unlock()

	// Check if the subscriber already exists.
	if _, ok := t.subscribers[sub.id]; ok {
		return fmt.Errorf("[%s] subscriber already exists: %s", t.name, sub.id)
	}

	// Check if the topic is closed.
	if t.subscribers == nil {
		return fmt.Errorf("[%s] topic is closed", t.name)
	}

	t.subscribers[sub.id] = sub

	return nil
}

// RemovePeer removes a subscriber from the topic.
func (t *Topic) RemovePeer(sub *Peer) {
	t.Lock()
	defer t.Unlock()

	delete(t.subscribers, sub.id)
}

// Broadcast sends a message to all subscribers.
func (t *Topic) Broadcast(msg []byte) {
	t.broadcast <- msg
}

// Run starts the topic.
func (t *Topic) Run(url string, logger *logrus.Logger) {
	// Connect to OvenMediaEngine Pull WebRTC
	t.publisher = NewOmeClient(url, logger)

	t.publisher.OnTrack(func(track *webrtc.TrackRemote, receiver *webrtc.RTPReceiver) {
		go BroadcastRtpPacket(track, t.broadcast, t.ctx)
	})

	if err := t.publisher.Connect(t.ctx, nil); err != nil {
		logger.Errorf("Failed to connect to OvenMediaEngine Pull WebRTC: %v", err)
		return
	}

	for {
		select {
		case <-t.ctx.Done():
			t.Close()
			return
		case msg := <-t.broadcast:
			t.RLock()
			for _, sub := range t.subscribers {
				sub.SendData(msg)
			}
			t.RUnlock()
		}
	}
}

func (t *Topic) ID() string {
	return t.name
}

func (t *Topic) Subscribers() map[string]*Peer {
	return t.subscribers
}

// Read rtp packets from webrtc media track and send to channel
func BroadcastRtpPacket(track *webrtc.TrackRemote, ch chan<- []byte, ctx context.Context) error {
	for {
		select {
		case <-ctx.Done():
			return nil
		default:
			rtp, _, err := track.ReadRTP()
			if err != nil {
				return err
			}

			packet, err := rtp.Marshal()
			if err != nil {
				return err
			}

			ch <- packet
		}
	}
}
