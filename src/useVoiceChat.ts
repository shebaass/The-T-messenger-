import { useCallback, useEffect, useRef, useState } from 'react';
import { playVoiceJoinSound, playVoiceLeaveSound } from './sound';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

export interface UseVoiceChatOptions {
  selfId: string;
  sendWs: (payload: Record<string, unknown>) => void;
  soundEnabled: boolean;
}

export interface JoinCallOptions {
  video?: boolean;
}

export function useVoiceChat({ selfId, sendWs, soundEnabled }: UseVoiceChatOptions) {
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingUsers, setSpeakingUsers] = useState<Set<string>>(new Set());
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});

  const localStreamRef = useRef<MediaStream | null>(null);
  const cameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteAudioRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const activeChannelRef = useRef<string | null>(null);
  const deafenedRef = useRef(false);
  const mutedRef = useRef(false);
  const videoEnabledRef = useRef(false);
  const screenSharingRef = useRef(false);
  const audioAnalysersRef = useRef<
    Map<string, { ctx: AudioContext; analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }>
  >(new Map());

  useEffect(() => {
    activeChannelRef.current = activeChannelId;
  }, [activeChannelId]);

  useEffect(() => {
    videoEnabledRef.current = videoEnabled;
  }, [videoEnabled]);

  useEffect(() => {
    screenSharingRef.current = screenSharing;
  }, [screenSharing]);

  useEffect(() => {
    deafenedRef.current = deafened;
    for (const audio of remoteAudioRef.current.values()) {
      audio.muted = deafened;
    }
  }, [deafened]);

  useEffect(() => {
    mutedRef.current = muted;
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
  }, [muted]);

  const syncLocalMediaState = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) {
      setLocalStream(null);
      return;
    }
    // Create a fresh MediaStream wrapper so React video elements pick up added/replaced tracks
    setLocalStream(new MediaStream(stream.getTracks()));
  }, []);

  const broadcastMediaState = useCallback(
    (overrides?: {
      muted?: boolean;
      deafened?: boolean;
      videoEnabled?: boolean;
      screenSharing?: boolean;
    }) => {
      if (!activeChannelRef.current) return;
      sendWs({
        type: 'voice:mute',
        channelId: activeChannelRef.current,
        muted: overrides?.muted ?? mutedRef.current,
        deafened: overrides?.deafened ?? deafenedRef.current,
        videoEnabled: overrides?.videoEnabled ?? videoEnabledRef.current,
        screenSharing: overrides?.screenSharing ?? screenSharingRef.current,
      });
    },
    [sendWs]
  );

  const attachAnalyser = useCallback((userId: string, stream: MediaStream) => {
    if (stream.getAudioTracks().length === 0) return;
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) return;
      const prev = audioAnalysersRef.current.get(userId);
      if (prev) {
        prev.ctx.close().catch(() => {});
      }
      const ctx = new AudioCtxCtor();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      audioAnalysersRef.current.set(userId, { ctx, analyser, data });
    } catch {
      // Ignore analyser errors gracefully
    }
  }, []);

  const detachAnalyser = useCallback((userId: string) => {
    const entry = audioAnalysersRef.current.get(userId);
    if (entry) {
      entry.ctx.close().catch(() => {});
      audioAnalysersRef.current.delete(userId);
    }
  }, []);

  // Real audio-level speaking indicator sampler
  useEffect(() => {
    if (!activeChannelId) {
      setSpeakingUsers(new Set());
      return;
    }
    const timer = window.setInterval(() => {
      const next = new Set<string>();
      for (const [uid, entry] of audioAnalysersRef.current.entries()) {
        if (uid === selfId && mutedRef.current) continue;
        entry.analyser.getByteFrequencyData(entry.data);
        let sum = 0;
        for (let i = 0; i < entry.data.length; i++) sum += entry.data[i];
        const avg = sum / entry.data.length;
        if (avg > 18) next.add(uid);
      }
      setSpeakingUsers((prev) => {
        if (prev.size === next.size && Array.from(prev).every((id) => next.has(id))) {
          return prev;
        }
        return next;
      });
    }, 140);
    return () => window.clearInterval(timer);
  }, [activeChannelId, selfId]);

  const cleanupPeer = useCallback(
    (peerId: string) => {
      const pc = peersRef.current.get(peerId);
      if (pc) {
        pc.close();
        peersRef.current.delete(peerId);
      }
      const audio = remoteAudioRef.current.get(peerId);
      if (audio) {
        audio.srcObject = null;
        audio.remove();
        remoteAudioRef.current.delete(peerId);
      }
      setRemoteStreams((prev) => {
        if (!(peerId in prev)) return prev;
        const next = { ...prev };
        delete next[peerId];
        return next;
      });
      detachAnalyser(peerId);
    },
    [detachAnalyser]
  );

  const renegotiateWithPeer = useCallback(
    async (peerId: string, pc: RTCPeerConnection, channelId: string) => {
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendWs({
          type: 'voice:signal',
          targetUserId: peerId,
          channelId,
          signal: { sdp: pc.localDescription },
        });
      } catch (err) {
        console.error('Failed to renegotiate WebRTC peer:', err);
      }
    },
    [sendWs]
  );

  const createPeerConnection = useCallback(
    (peerId: string, channelId: string) => {
      cleanupPeer(peerId);
      const pc = new RTCPeerConnection(ICE_SERVERS);
      peersRef.current.set(peerId, pc);

      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) {
          pc.addTrack(track, localStreamRef.current);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'voice:signal',
            targetUserId: peerId,
            channelId,
            signal: { candidate: event.candidate },
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (!stream) return;

        // Always keep an audio playback element attached for remote audio tracks
        if (stream.getAudioTracks().length > 0) {
          let audio = remoteAudioRef.current.get(peerId);
          if (!audio) {
            audio = document.createElement('audio');
            audio.autoplay = true;
            audio.setAttribute('playsinline', 'true');
            audio.muted = deafenedRef.current;
            document.body.appendChild(audio);
            remoteAudioRef.current.set(peerId, audio);
          }
          audio.srcObject = stream;
          audio.play().catch(() => {});
          attachAnalyser(peerId, stream);
        }

        // Expose remote stream to React video conference tiles
        setRemoteStreams((prev) => ({
          ...prev,
          [peerId]: new MediaStream(stream.getTracks()),
        }));
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          cleanupPeer(peerId);
        }
      };

      return pc;
    },
    [attachAnalyser, cleanupPeer, sendWs]
  );

  const stopScreenTrackInternal = useCallback(() => {
    if (screenTrackRef.current) {
      screenTrackRef.current.onended = null;
      screenTrackRef.current.stop();
      screenTrackRef.current = null;
    }
  }, []);

  const leaveVoice = useCallback(() => {
    const wasActive = activeChannelRef.current;
    for (const peerId of Array.from(peersRef.current.keys())) {
      cleanupPeer(peerId);
    }
    stopScreenTrackInternal();
    if (cameraTrackRef.current) {
      cameraTrackRef.current.stop();
      cameraTrackRef.current = null;
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) track.stop();
      localStreamRef.current = null;
    }
    detachAnalyser(selfId);
    setLocalStream(null);
    setRemoteStreams({});
    setVideoEnabled(false);
    setScreenSharing(false);
    setActiveChannelId(null);
    setSpeakingUsers(new Set());
    if (wasActive) {
      sendWs({ type: 'voice:leave' });
      if (soundEnabled) playVoiceLeaveSound();
    }
  }, [cleanupPeer, detachAnalyser, selfId, sendWs, soundEnabled, stopScreenTrackInternal]);

  const joinVoice = useCallback(
    async (channelId: string, options?: JoinCallOptions) => {
      const wantVideo = Boolean(options?.video);
      setVoiceError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setVoiceError(
          'Calls require a browser that supports microphone/camera access over HTTPS.'
        );
        return false;
      }
      try {
        if (activeChannelRef.current) {
          leaveVoice();
        }
        let stream: MediaStream;
        let gotVideo = false;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: wantVideo
              ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
              : false,
          });
          gotVideo = wantVideo && stream.getVideoTracks().length > 0;
        } catch (err) {
          // If camera failed or is missing when starting a video call, gracefully fall back to audio
          if (wantVideo) {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
              video: false,
            });
            setVoiceError(
              'Camera unavailable — joined with audio only. You can toggle video anytime.'
            );
          } else {
            throw err;
          }
        }

        for (const track of stream.getAudioTracks()) {
          track.enabled = !mutedRef.current;
        }
        cameraTrackRef.current = stream.getVideoTracks()[0] || null;
        localStreamRef.current = stream;
        attachAnalyser(selfId, stream);
        setVideoEnabled(gotVideo);
        videoEnabledRef.current = gotVideo;
        setScreenSharing(false);
        screenSharingRef.current = false;
        setLocalStream(new MediaStream(stream.getTracks()));
        setActiveChannelId(channelId);
        sendWs({
          type: 'voice:join',
          channelId,
          muted: mutedRef.current,
          deafened: deafenedRef.current,
          videoEnabled: gotVideo,
          screenSharing: false,
        });
        if (soundEnabled) playVoiceJoinSound();
        return true;
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone or camera permission was denied. Allow access in your browser to join the call.'
            : 'Unable to access your microphone. Check that a mic is connected and not in use.';
        setVoiceError(msg);
        return false;
      }
    },
    [attachAnalyser, leaveVoice, selfId, sendWs, soundEnabled]
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      broadcastMediaState({ muted: next });
      return next;
    });
  }, [broadcastMediaState]);

  const toggleDeafen = useCallback(() => {
    setDeafened((prev) => {
      const next = !prev;
      broadcastMediaState({ deafened: next });
      return next;
    });
  }, [broadcastMediaState]);

  const applyOutgoingVideoTrack = useCallback(
    async (newTrack: MediaStreamTrack | null) => {
      const stream = localStreamRef.current;
      const channelId = activeChannelRef.current;
      if (!stream || !channelId) return;

      for (const old of stream.getVideoTracks()) {
        if (old !== newTrack) {
          stream.removeTrack(old);
        }
      }
      if (newTrack && !stream.getVideoTracks().includes(newTrack)) {
        stream.addTrack(newTrack);
      }

      for (const [peerId, pc] of peersRef.current.entries()) {
        const videoSender = pc
          .getSenders()
          .find((s) => s.track?.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(newTrack);
        } else if (newTrack) {
          pc.addTrack(newTrack, stream);
          await renegotiateWithPeer(peerId, pc, channelId);
        }
      }

      syncLocalMediaState();
    },
    [renegotiateWithPeer, syncLocalMediaState]
  );

  const toggleVideo = useCallback(async () => {
    const stream = localStreamRef.current;
    if (!stream || !activeChannelRef.current) return;
    setVoiceError(null);

    // If screen sharing is active, stop screen share first
    if (screenSharingRef.current) {
      stopScreenTrackInternal();
      setScreenSharing(false);
      screenSharingRef.current = false;
    }

    if (videoEnabledRef.current) {
      if (cameraTrackRef.current) {
        cameraTrackRef.current.enabled = false;
      }
      setVideoEnabled(false);
      videoEnabledRef.current = false;
      broadcastMediaState({ videoEnabled: false, screenSharing: false });
      syncLocalMediaState();
      return;
    }

    try {
      let camTrack = cameraTrackRef.current;
      if (!camTrack || camTrack.readyState === 'ended') {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: false,
        });
        camTrack = camStream.getVideoTracks()[0];
        cameraTrackRef.current = camTrack;
      }
      camTrack.enabled = true;
      await applyOutgoingVideoTrack(camTrack);
      setVideoEnabled(true);
      videoEnabledRef.current = true;
      broadcastMediaState({ videoEnabled: true, screenSharing: false });
    } catch {
      setVoiceError('Unable to enable camera. Check browser camera permissions.');
    }
  }, [applyOutgoingVideoTrack, broadcastMediaState, stopScreenTrackInternal, syncLocalMediaState]);

  const toggleScreenShare = useCallback(async () => {
    const stream = localStreamRef.current;
    if (!stream || !activeChannelRef.current) return;
    setVoiceError(null);

    if (screenSharingRef.current) {
      stopScreenTrackInternal();
      setScreenSharing(false);
      screenSharingRef.current = false;
      const fallbackCam =
        cameraTrackRef.current &&
        cameraTrackRef.current.readyState === 'live' &&
        videoEnabledRef.current
          ? cameraTrackRef.current
          : null;
      await applyOutgoingVideoTrack(fallbackCam);
      broadcastMediaState({ screenSharing: false, videoEnabled: Boolean(fallbackCam) });
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setVoiceError('Screen sharing is not supported on this browser.');
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;
      screenTrackRef.current = screenTrack;
      screenTrack.onended = () => {
        stopScreenTrackInternal();
        setScreenSharing(false);
        screenSharingRef.current = false;
        const restoreCam =
          cameraTrackRef.current &&
          cameraTrackRef.current.readyState === 'live' &&
          videoEnabledRef.current
            ? cameraTrackRef.current
            : null;
        void applyOutgoingVideoTrack(restoreCam);
        broadcastMediaState({ screenSharing: false, videoEnabled: Boolean(restoreCam) });
      };

      await applyOutgoingVideoTrack(screenTrack);
      setScreenSharing(true);
      screenSharingRef.current = true;
      broadcastMediaState({ screenSharing: true });
    } catch {
      // User cancelled screen picker or denied permission
    }
  }, [applyOutgoingVideoTrack, broadcastMediaState, stopScreenTrackInternal]);

  const handleVoiceEvent = useCallback(
    async (msg: Record<string, unknown>) => {
      const type = String(msg.type || '');
      const channelId = String(msg.channelId || '');
      if (channelId !== activeChannelRef.current) return;

      if (type === 'voice:peers') {
        const peerIds = Array.isArray(msg.peerIds) ? (msg.peerIds as string[]) : [];
        for (const peerId of peerIds) {
          if (peerId === selfId) continue;
          const pc = createPeerConnection(peerId, channelId);
          await renegotiateWithPeer(peerId, pc, channelId);
        }
      } else if (type === 'voice:user-joined') {
        if (soundEnabled) playVoiceJoinSound();
      } else if (type === 'voice:user-left') {
        const peerId = String(msg.userId || '');
        cleanupPeer(peerId);
        if (soundEnabled) playVoiceLeaveSound();
      } else if (type === 'voice:signal') {
        const fromUserId = String(msg.fromUserId || '');
        const signal = (msg.signal || {}) as {
          sdp?: RTCSessionDescriptionInit;
          candidate?: RTCIceCandidateInit;
        };
        if (!fromUserId) return;

        let pc = peersRef.current.get(fromUserId);
        if (!pc) {
          pc = createPeerConnection(fromUserId, channelId);
        }

        try {
          if (signal.sdp) {
            await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
            if (signal.sdp.type === 'offer') {
              const answer = await pc.createAnswer();
              await pc.setLocalDescription(answer);
              sendWs({
                type: 'voice:signal',
                targetUserId: fromUserId,
                channelId,
                signal: { sdp: pc.localDescription },
              });
            }
          } else if (signal.candidate) {
            await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
          }
        } catch (err) {
          console.error('WebRTC signaling error:', err);
        }
      }
    },
    [cleanupPeer, createPeerConnection, renegotiateWithPeer, selfId, sendWs, soundEnabled]
  );

  useEffect(() => {
    return () => {
      for (const peerId of Array.from(peersRef.current.keys())) {
        cleanupPeer(peerId);
      }
      stopScreenTrackInternal();
      if (cameraTrackRef.current) cameraTrackRef.current.stop();
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) track.stop();
      }
      detachAnalyser(selfId);
    };
  }, [cleanupPeer, detachAnalyser, selfId, stopScreenTrackInternal]);

  return {
    activeChannelId,
    muted,
    deafened,
    videoEnabled,
    screenSharing,
    localStream,
    remoteStreams,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    speakingUsers,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleDeafen,
    toggleVideo,
    toggleScreenShare,
    handleVoiceEvent,
  };
}
