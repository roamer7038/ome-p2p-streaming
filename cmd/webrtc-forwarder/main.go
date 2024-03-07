//go:build !js
// +build !js

package main

import (
	"context"
	"flag"
	"fmt"
	"ome-p2p-streaming/cmd/webrtc-forwarder/session"
	"ome-p2p-streaming/pkg/comet"
	"os"
	"sync"
	"time"

	"github.com/labstack/echo/v4"
	"github.com/labstack/echo/v4/middleware"
	"github.com/sirupsen/logrus"
	"nhooyr.io/websocket"
	"nhooyr.io/websocket/wsjson"

	"github.com/google/uuid"
)

// get log level
func getLogLevel(level string) logrus.Level {
	switch level {
	case "debug":
		return logrus.DebugLevel
	case "info":
		return logrus.InfoLevel
	case "warn":
		return logrus.WarnLevel
	default:
		return logrus.InfoLevel
	}
}

func main() {
	var (
		logLevel = flag.String("log-level", "info", "Log level")
		omeUrl   = flag.String("ome-url", "wss://edges.tis-mlec.net/app", "OvenMediaEngine Url")
	)

	flag.Usage = func() {
		fmt.Fprintf(os.Stderr, "Usage: %s [options]\n", os.Args[0])
		fmt.Fprintf(os.Stderr, "\nOptions:\n")
		flag.PrintDefaults()
	}

	// Parse flag
	flag.Parse()

	// Initialize logrus
	var logger = logrus.New()
	logger.SetLevel(getLogLevel(*logLevel))

	logger.Info("--- Starting OvenMediaEngine WebRTC Forwarder ---")

	// Mutex
	var mu sync.Mutex

	// Topics
	var topics = make(map[string]*comet.Topic)

	// Echo instance
	e := echo.New()
	// Echo Middleware
	e.Use(middleware.Logger())
	e.Use(middleware.Recover())

	// echo x logrus
	e.Logger.SetOutput(logger.Writer())

	// Routes
	// Health Check
	e.GET("/", func(c echo.Context) error {
		return c.String(200, "OK")
	})

	e.GET("/app/:stream_id", func(c echo.Context) error {
		streamId := c.Param("stream_id")

		// Upgrade HTTP request to WebSocket
		conn, err := websocket.Accept(c.Response(), c.Request(), &websocket.AcceptOptions{
			// In the future, we will use the Origin header to check the origin of the request.
			OriginPatterns: []string{"localhost:*"},
		})
		if err != nil {
			logger.Errorf("[/app/%s] websocket accept error (%s): %s", streamId, c.Request().RemoteAddr, err)
			return err
		}
		defer conn.Close(websocket.StatusInternalError, "internal error")

		logger.Infof("[/app/%s] websocket accepted (%s)", streamId, c.Request().RemoteAddr)

		ctx, cancel := context.WithCancel(context.Background())
		defer cancel()

		// create subscriber
		subscriber, err := comet.NewPeer(uuid.New().String())
		if err != nil {
			logger.Errorf("[/app/%s] create subscriber error (%s): %s", streamId, c.Request().RemoteAddr, err)
			return err
		}
		logger.Infof("[/app/%s] subscriber created (%s): %s", streamId, c.Request().RemoteAddr, subscriber.ID())

		// mutex
		mu.Lock()

		// create topic
		// If there is no Topic, a new Topic is created.
		topic, ok := topics[streamId]
		if !ok {
			topic = comet.NewTopic(streamId)
			topics[streamId] = topic
			logger.Infof("[/app/%s] topic created (%s): %s", streamId, c.Request().RemoteAddr, topic.ID())

			// start topic
			go topic.Run(*omeUrl+"/"+streamId, logger)

			// Every 15 seconds, check if there is a subscriber, and if not, close this Topic.
			go func() {
				for {
					// sleep 15 seconds
					<-time.After(15 * time.Second)
					if len(topic.Subscribers()) == 0 {
						topic.Close()
						delete(topics, streamId)
						logger.Infof("[/app/%s] topic closed (%s): %s", streamId, c.Request().RemoteAddr, topic.ID())
						break
					}
				}
			}()
		}

		// add subscriber to topic
		if err := topic.AddPeer(subscriber); err != nil {
			logger.Errorf("[/app/%s] add subscriber error (%s): %s", streamId, c.Request().RemoteAddr, err)
			return err
		}

		logger.Infof("[/app/%s] subscriber added to topic (%s): %s", streamId, c.Request().RemoteAddr, subscriber.ID())

		mu.Unlock()

		// create session
		session := session.NewSession(subscriber, conn, logger)

		defer func() {
			// remove subscriber from topic
			topic.RemovePeer(subscriber)
			logger.Infof("[/app/%s] subscriber removed from topic (%s): %s", streamId, c.Request().RemoteAddr, subscriber.ID())

			// close session
			session.Close()
			logger.Infof("[/app/%s] session closed (%s): %s", streamId, c.Request().RemoteAddr, subscriber.ID())

			// close topic
			// if len(topic.Subscribers()) == 0 {
			// 	topic.Close()
			// 	delete(topics, streamId)
			// 	logger.Infof("[/app/%s] topic closed (%s): %s", streamId, c.Request().RemoteAddr, topic.ID())
			// }
		}()

		// handle websocket messages
		for {
			var msg comet.SignalingMessage
			err = wsjson.Read(ctx, conn, &msg)
			if err != nil {
				logger.Errorf("[/app/%s] websocket read error (%s): %s", streamId, c.Request().RemoteAddr, err)
				return err
			}
			logger.Debugf("[/app/%s] websocket read (%s): %v", streamId, c.Request().RemoteAddr, msg)

			session.HandleMessage(msg)
		}
	})

	// Start server
	e.Logger.Fatal(e.Start(":8080"))
}
