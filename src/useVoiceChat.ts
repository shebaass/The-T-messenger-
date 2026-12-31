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

export function useVoiceChat({ selfId, sendWs, soundEnabled }: UseVoiceChatOptions) {
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [deafened, setDeafened] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [speakingUsers, setSpeakingUsers] = useState<Set<string>>(new Set());

  const localStreamRef = useRef<MediaStream | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteAudioRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const activeChannelRef = useRef<string | null>(null);
  const deafenedRef = useRef(false);
  const mutedRef = useRef(false);
  const audioAnalysersRef = useRef<Map<string, { ctx: AudioContext; analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }>>(
    new Map()
  );

  useEffect(() => {
    activeChannelRef.current = activeChannelId;
  }, [activeChannelId]);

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

  const attachAnalyser = useCallback((userId: string, stream: MediaStream) => {
    try {
      const AudioCtxCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
      detachAnalyser(peerId);
    },
    [detachAnalyser]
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

  const leaveVoice = useCallback(() => {
    const wasActive = activeChannelRef.current;
    for (const peerId of Array.from(peersRef.current.keys())) {
      cleanupPeer(peerId);
    }
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) track.stop();
      localStreamRef.current = null;
    }
    detachAnalyser(selfId);
    setActiveChannelId(null);
    setSpeakingUsers(new Set());
    if (wasActive) {
      sendWs({ type: 'voice:leave' });
      if (soundEnabled) playVoiceLeaveSound();
    }
  }, [cleanupPeer, detachAnalyser, selfId, sendWs, soundEnabled]);

  const joinVoice = useCallback(
    async (channelId: string) => {
      setVoiceError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setVoiceError('Voice chat requires a browser that supports microphone access over HTTPS.');
        return false;
      }
      try {
        if (activeChannelRef.current) {
          leaveVoice();
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        for (const track of stream.getAudioTracks()) {
          track.enabled = !mutedRef.current;
        }
        localStreamRef.current = stream;
        attachAnalyser(selfId, stream);
        setActiveChannelId(channelId);
        sendWs({
          type: 'voice:join',
          channelId,
          muted: mutedRef.current,
          deafened: deafenedRef.current,
        });
        if (soundEnabled) playVoiceJoinSound();
        return true;
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone permission was denied. Allow microphone access in your browser to join voice chat.'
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
      if (activeChannelRef.current) {
        sendWs({
          type: 'voice:mute',
          channelId: activeChannelRef.current,
          muted: next,
          deafened: deafenedRef.current,
        });
      }
      return next;
    });
  }, [sendWs]);

  const toggleDeafen = useCallback(() => {
    setDeafened((prev) => {
      const next = !prev;
      if (activeChannelRef.current) {
        sendWs({
          type: 'voice:mute',
          channelId: activeChannelRef.current,
          muted: mutedRef.current,
          deafened: next,
        });
      }
      return next;
    });
  }, [sendWs]);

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
            console.error('Failed to create WebRTC offer:', err);
          }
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
    [cleanupPeer, createPeerConnection, selfId, sendWs, soundEnabled]
  );

  useEffect(() => {
    return () => {
      for (const peerId of Array.from(peersRef.current.keys())) {
        cleanupPeer(peerId);
      }
      if (localStreamRef.current) {
        for (const track of localStreamRef.current.getTracks()) track.stop();
      }
      detachAnalyser(selfId);
    };
  }, [cleanupPeer, detachAnalyser, selfId]);

  return {
    activeChannelId,
    muted,
    deafened,
    voiceError,
    clearVoiceError: () => setVoiceError(null),
    speakingUsers,
    joinVoice,
    leaveVoice,
    toggleMute,
    toggleDeafen,
    handleVoiceEvent,
  };
}
