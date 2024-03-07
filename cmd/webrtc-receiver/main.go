//go:build !js
// +build !js

// OvenMediaEngine WebRTC Reveiver
package main

import (
	"context"
	"flag"
	"fmt"
	"ome-p2p-streaming/pkg/comet"
	"os"

	"github.com/pion/webrtc/v3"
	"github.com/sirupsen/logrus"
)

var iceServers = []webrtc.ICEServer{
	{
		URLs: []string{"stun:stun.l.google.com:19302"},
	},
}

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
	// flags
	var (
		signalingUrl = flag.String("url", "wss://edges.tis-mlec.net/app", "OvenMediaEngine Signaling URL")
		// streamKey
		streamKey = flag.String("stream", "insta360pro2", "Stream Key")
		// force turn relay
		forceTurnRelay = flag.Bool("relay", false, "Force TURN relay")
		// log level
		logLevel = flag.String("log-level", "info", "Log level")
	)

	flag.Usage = func() {
		fmt.Fprintf(os.Stderr, "Usage: %s [options]\n", os.Args[0])
		fmt.Fprintf(os.Stderr, "\nOptions:\n")
		flag.PrintDefaults()
	}

	// parse flags
	flag.Parse()

	// initialize logrus
	var logger = logrus.New()
	logger.SetLevel(getLogLevel(*logLevel))
	logger.Infof("--- Starting OvenMediaEngine WebRTC Receiver ---")

	logger.Infof("Signaling URL: %s", *signalingUrl+"/"+*streamKey)

	// context
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// create ome client
	omeClient := comet.NewOmeClient(*signalingUrl+"/"+*streamKey, logger)
	defer omeClient.Close()

	// rtp reader
	rtpReader, err := comet.NewRtpReader(logger)
	if err != nil {
		logger.Fatalf("Failed to create RTP reader: %v", err)
	}

	// set on onConnectionStateChange handler
	omeClient.OnConnectionStateChange = func(state webrtc.PeerConnectionState) {
		// close
		if state == webrtc.PeerConnectionStateClosed || state == webrtc.PeerConnectionStateDisconnected {
			logger.Infof("[%s] Connection closed", *streamKey)
			// close context
			cancel()
		}
	}

	var config *webrtc.Configuration
	if !*forceTurnRelay {
		config = &webrtc.Configuration{
			ICEServers:         iceServers,
			ICETransportPolicy: webrtc.NewICETransportPolicy("all"),
		}
	}

	// set on track handler
	omeClient.OnTrack(func(track *webrtc.TrackRemote, receiver *webrtc.RTPReceiver) {
		logger.Infof("[%s] Track received: %s", *streamKey, track.Codec().MimeType)
		// read RTP
		go func() {
			for {
				select {
				case <-ctx.Done():
					return
				default:
					rtp, _, err := track.ReadRTP()
					if err != nil {
						logger.Errorf("[%s] Failed to read RTP: %v", *streamKey, err)
						return
					}

					// logger.Infof("Received RTP: %v", rtp)
					rtpReader.Decode(*rtp)
				}
			}
		}()
	})

	// connect to signaling server
	if err := omeClient.Connect(ctx, config); err != nil {
		logger.Fatalf("Failed to connect to signaling server: %v", err)
	}

	// wait for interrupt signal
	<-ctx.Done()

	logger.Infof("Exiting OvenMediaEngine WebRTC Receiver")
}
