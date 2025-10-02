import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

interface CallSignal {
  id: string;
  caller_id: string;
  callee_id: string;
  signal_type: 'offer' | 'answer' | 'ice-candidate' | 'end-call';
  signal_data: any;
  call_type: 'audio' | 'video';
  call_status: 'pending' | 'accepted' | 'rejected' | 'ended';
  created_at: string;
}

export const useWebRTC = (userId: string | undefined, otherUserId: string | null) => {
  const { toast } = useToast();
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isCallActive, setIsCallActive] = useState(false);
  const [isIncomingCall, setIsIncomingCall] = useState(false);
  const [incomingCallData, setIncomingCallData] = useState<CallSignal | null>(null);
  const [callType, setCallType] = useState<'audio' | 'video'>('video');
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isCaller, setIsCaller] = useState(false);

  const peerConnection = useRef<RTCPeerConnection | null>(null);
  const currentCallId = useRef<string | null>(null);

  const configuration: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  };

  // Initialize peer connection
  const initializePeerConnection = useCallback(() => {
    if (peerConnection.current) return;

    peerConnection.current = new RTCPeerConnection(configuration);

    peerConnection.current.onicecandidate = async (event) => {
      if (event.candidate && userId && otherUserId) {
      await supabase.from('call_signals').insert([{
        caller_id: userId,
        callee_id: otherUserId,
        signal_type: 'ice-candidate',
        signal_data: event.candidate.toJSON() as any,
        call_type: callType,
      }]);
      }
    };

    peerConnection.current.ontrack = (event) => {
      setRemoteStream(event.streams[0]);
    };

    peerConnection.current.onconnectionstatechange = () => {
      if (peerConnection.current?.connectionState === 'disconnected' ||
          peerConnection.current?.connectionState === 'failed') {
        endCall();
      }
    };
  }, [userId, otherUserId, callType]);

  // Start call (caller)
  const startCall = async (type: 'audio' | 'video') => {
    if (!userId || !otherUserId) return;

    try {
      setCallType(type);
      setIsCaller(true);
      
      const stream = await navigator.mediaDevices.getUserMedia({
        video: type === 'video',
        audio: true,
      });

      setLocalStream(stream);
      initializePeerConnection();

      stream.getTracks().forEach(track => {
        peerConnection.current?.addTrack(track, stream);
      });

      const offer = await peerConnection.current!.createOffer();
      await peerConnection.current!.setLocalDescription(offer);

      const { data } = await supabase
        .from('call_signals')
        .insert([{
          caller_id: userId,
          callee_id: otherUserId,
          signal_type: 'offer',
          signal_data: offer as any,
          call_type: type,
          call_status: 'pending',
        }])
        .select()
        .single();

      if (data) {
        currentCallId.current = data.id;
        setIsCallActive(true);
      }
    } catch (error) {
      console.error('Error starting call:', error);
      toast({
        title: 'Call Failed',
        description: 'Could not access media devices',
        variant: 'destructive',
      });
    }
  };

  // Answer call (callee)
  const answerCall = async (callData: CallSignal) => {
    if (!userId) return;

    try {
      setIsCaller(false);
      setCallType(callData.call_type);
      
      const stream = await navigator.mediaDevices.getUserMedia({
        video: callData.call_type === 'video',
        audio: true,
      });

      setLocalStream(stream);
      initializePeerConnection();

      stream.getTracks().forEach(track => {
        peerConnection.current?.addTrack(track, stream);
      });

      await peerConnection.current!.setRemoteDescription(
        new RTCSessionDescription(callData.signal_data)
      );

      const answer = await peerConnection.current!.createAnswer();
      await peerConnection.current!.setLocalDescription(answer);

      await supabase
        .from('call_signals')
        .insert([{
          caller_id: userId,
          callee_id: callData.caller_id,
          signal_type: 'answer',
          signal_data: answer as any,
          call_type: callData.call_type,
        }]);

      await supabase
        .from('call_signals')
        .update({ call_status: 'accepted' })
        .eq('id', callData.id);

      currentCallId.current = callData.id;
      setIsCallActive(true);
      setIsIncomingCall(false);
    } catch (error) {
      console.error('Error answering call:', error);
      toast({
        title: 'Call Failed',
        description: 'Could not access media devices',
        variant: 'destructive',
      });
    }
  };

  // Reject call
  const rejectCall = async (callData: CallSignal) => {
    await supabase
      .from('call_signals')
      .update({ call_status: 'rejected' })
      .eq('id', callData.id);

    // Create missed call message
    if (userId) {
      await supabase.from('chat_messages').insert([{
        sender_id: callData.caller_id,
        receiver_id: userId,
        content: `Missed ${callData.call_type} call`,
        message_type: 'call_missed',
        read: false,
      }]);
    }

    setIsIncomingCall(false);
    setIncomingCallData(null);
  };

  // End call
  const endCall = useCallback(async () => {
    const wasActive = isCallActive;
    
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      setLocalStream(null);
    }

    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }

    if (userId && otherUserId) {
      await supabase.from('call_signals').insert([{
        caller_id: userId,
        callee_id: otherUserId,
        signal_type: 'end-call',
        signal_data: null,
        call_type: callType,
      }]);

      // Create call ended message if call was active
      if (wasActive && isCaller) {
        await supabase.from('chat_messages').insert([{
          sender_id: userId,
          receiver_id: otherUserId,
          content: `${callType === 'video' ? 'Video' : 'Audio'} call ended`,
          message_type: 'call_ended',
          read: false,
        }]);
      }
    }

    setRemoteStream(null);
    setIsCallActive(false);
    setIsMuted(false);
    setIsVideoOff(false);
    currentCallId.current = null;
  }, [userId, otherUserId, callType, localStream, isCallActive, isCaller]);

  // Toggle mute
  const toggleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsMuted(!isMuted);
    }
  };

  // Toggle video
  const toggleVideo = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => {
        track.enabled = !track.enabled;
      });
      setIsVideoOff(!isVideoOff);
    }
  };

  // Listen for incoming signals
  useEffect(() => {
    if (!userId) return;

    const channel = supabase
      .channel('call-signals')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'call_signals',
          filter: `callee_id=eq.${userId}`,
        },
        async (payload) => {
          const signal = payload.new as CallSignal;

          if (signal.signal_type === 'offer') {
            setIncomingCallData(signal);
            setIsIncomingCall(true);
          } else if (signal.signal_type === 'answer') {
            if (peerConnection.current && signal.signal_data) {
              await peerConnection.current.setRemoteDescription(
                new RTCSessionDescription(signal.signal_data)
              );
            }
          } else if (signal.signal_type === 'ice-candidate') {
            if (peerConnection.current && signal.signal_data) {
              await peerConnection.current.addIceCandidate(
                new RTCIceCandidate(signal.signal_data)
              );
            }
          } else if (signal.signal_type === 'end-call') {
            endCall();
            toast({
              title: 'Call Ended',
              description: 'The other person ended the call',
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, endCall, toast]);

  return {
    localStream,
    remoteStream,
    isCallActive,
    isIncomingCall,
    incomingCallData,
    callType,
    isMuted,
    isVideoOff,
    isCaller,
    startCall,
    answerCall,
    rejectCall,
    endCall,
    toggleMute,
    toggleVideo,
  };
};
