package session

import (
	"context"
	"sync"
	"time"

	"github.com/sirupsen/logrus"
	"nhooyr.io/websocket"

	"ome-p2p-streaming/pkg/comet"
)

type Session struct {
	// mutex
	sync.RWMutex

	conn       *websocket.Conn
	subscriber *comet.Peer
	logger     *logrus.Logger
}

func NewSession(subscriber *comet.Peer, conn *websocket.Conn, logger *logrus.Logger) *Session {
	logger.Infof("[session] new session: %s", subscriber.ID())

	return &Session{
		subscriber: subscriber,
		conn:       conn,

		logger: logger,
	}
}

func (s *Session) Close() {
	s.Lock()
	defer s.Unlock()

	s.logger.Infof("[session] close session: %s", s.subscriber.ID())

	s.conn.Close(websocket.StatusNormalClosure, "")
}

func (s *Session) HandleMessage(signalingMessage comet.SignalingMessage) error {
	s.Lock()
	defer s.Unlock()

	switch signalingMessage.Command {
	case "request_offer":
		// creat eoffer and set local description
		_, err := s.subscriber.CreateOffer()
		if err != nil {
			return err
		}

		// wait for ice candidates
		<-s.subscriber.GatherComplete

		// get local description
		sdp := s.subscriber.LocalDescription()

		// create message
		msg, err := comet.SignalingMessage{
			Command:    "offer",
			Sdp:        sdp,
			Candidates: s.subscriber.Candidates(),
			Code:       200,
		}.MarshalJSON()
		if err != nil {
			return err
		}

		// context
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		// send message
		if err := s.conn.Write(ctx, websocket.MessageText, msg); err != nil {
			return err
		}

		s.logger.Infof("[session] sent offer to %s", s.subscriber.ID())

	case "answer":
		// set remote description
		if err := s.subscriber.SetRemoteDescription(*signalingMessage.Sdp); err != nil {
			return err
		}

		s.logger.Infof("[session] received answer from %s", s.subscriber.ID())

	case "candidate":
		// add ice candidate
		for _, candidate := range signalingMessage.Candidates {
			if err := s.subscriber.AddICECandidate(candidate); err != nil {
				return err
			}
		}

		s.logger.Infof("[session] received ice candidate from %s", s.subscriber.ID())
	case "ping":
		// pong
		msg, err := comet.SignalingMessage{Command: "pong", Code: 200}.MarshalJSON()
		if err != nil {
			return err
		}

		// context
		ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()

		// send message
		if err := s.conn.Write(ctx, websocket.MessageText, msg); err != nil {
			return err
		}

		s.logger.Infof("[session] sent pong to %s", s.subscriber.ID())
	default:
		s.logger.Warnf("[session] unknown command: %s from %s", signalingMessage.Command, s.subscriber.ID())
	}

	return nil
}
