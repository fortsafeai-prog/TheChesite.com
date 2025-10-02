import { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useAdmin } from '@/hooks/useAdmin';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Phone, Video } from 'lucide-react';
import { useWebRTC } from '@/hooks/useWebRTC';
import VideoCallInterface from '@/components/VideoCallInterface';
import IncomingCallDialog from '@/components/IncomingCallDialog';
import { VoiceRecorder } from '@/components/VoiceRecorder';
import { MessageReactions } from '@/components/MessageReactions';
import { ArrowLeft, Send, Image as ImageIcon, Home, Users, User, LogOut, MessageSquare, Bell, Search, Shield, Edit2, Trash2, Moon, Sun, Crown, Mic, MoreVertical, Reply, Forward, Copy, RotateCcw, Smile, Clock } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { useTheme } from '@/components/ThemeProvider';
import { formatDistanceToNow } from 'date-fns';

interface Profile {
  id: string;
  display_name: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  email: string;
}

interface Message {
  id: string;
  content: string;
  sender_id: string;
  receiver_id: string;
  read: boolean;
  created_at: string;
  image_url?: string | null;
  edited_at?: string | null;
  is_deleted: boolean;
  message_type?: string;
  call_duration?: number | null;
  audio_url?: string | null;
  audio_duration?: number | null;
}

interface MessageReaction {
  id: string;
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

interface Conversation {
  otherUser: Profile;
  lastMessage: Message | null;
  unreadCount: number;
}

const Messages = () => {
  const { user, loading: authLoading, signOut } = useAuth();
  const { isAdmin } = useAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const { theme, toggleTheme } = useTheme();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<string | null>(null);
  const [messages, setMessages] = useState<Array<Message & { sender: Profile }>>([]);
  const [newMessage, setNewMessage] = useState('');
  const [selectedProfile, setSelectedProfile] = useState<Profile | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [currentUserProfile, setCurrentUserProfile] = useState<Profile | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState('');
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [messageReactions, setMessageReactions] = useState<Record<string, MessageReaction[]>>({});
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);

  // WebRTC hook for video/audio calls
  const webRTC = useWebRTC(user?.id, selectedConversation);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/auth');
      return;
    }
    fetchConversations();
    fetchCurrentUserProfile();
    fetchUnreadCounts();
    
    // Check if navigated from profile with selected user
    const state = location.state as { selectedUserId?: string };
    if (state?.selectedUserId) {
      setSelectedConversation(state.selectedUserId);
    }
    
    const cleanup = setupRealtimeSubscription();
    return () => {
      if (cleanup) cleanup();
    };
  }, [user, authLoading, navigate]);

  const fetchCurrentUserProfile = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();
    
    if (data) {
      setCurrentUserProfile(data);
    }
  };

  const fetchUnreadCounts = async () => {
    if (!user) return;

    const { count: msgCount } = await supabase
      .from('chat_messages')
      .select('*', { count: 'exact', head: true })
      .eq('receiver_id', user.id)
      .eq('read', false);

    setUnreadMessages(msgCount || 0);

    const { count: notifCount } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('read', false);

    setUnreadNotifications(notifCount || 0);
  };

  useEffect(() => {
    if (selectedConversation) {
      fetchMessages(selectedConversation);
    }
  }, [selectedConversation]);

  const setupRealtimeSubscription = () => {
    const channel = supabase
      .channel('messages-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_messages',
        },
        () => {
          fetchConversations();
          if (selectedConversation) {
            fetchMessages(selectedConversation);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
        },
        () => {
          fetchConversations();
          fetchCurrentUserProfile();
          if (selectedConversation) {
            fetchMessages(selectedConversation);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const fetchConversations = async () => {
    if (!user) return;

    const { data: messagesData } = await supabase
      .from('chat_messages')
      .select('*')
      .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order('created_at', { ascending: false });

    if (!messagesData) return;

    const userIds = new Set<string>();
    messagesData.forEach((msg) => {
      const otherId = msg.sender_id === user.id ? msg.receiver_id : msg.sender_id;
      userIds.add(otherId);
    });

    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, display_name, first_name, last_name, avatar_url, email')
      .in('id', Array.from(userIds));

    if (!profiles) return;

    const convos: Conversation[] = profiles.map((profile) => {
      const convMessages = messagesData.filter(
        (msg) =>
          (msg.sender_id === user.id && msg.receiver_id === profile.id) ||
          (msg.sender_id === profile.id && msg.receiver_id === user.id)
      );
      const unreadCount = convMessages.filter(
        (msg) => msg.receiver_id === user.id && !msg.read
      ).length;
      const lastMessage = convMessages[0] || null;
      return {
        otherUser: profile,
        lastMessage,
        unreadCount,
      };
    });

    setConversations(convos.sort((a, b) => {
      const aTime = a.lastMessage?.created_at || '';
      const bTime = b.lastMessage?.created_at || '';
      return bTime.localeCompare(aTime);
    }));
  };

  const fetchMessages = async (otherUserId: string) => {
    if (!user) return;

    const { data: profile } = await supabase
      .from('profiles')
      .select('id, display_name, first_name, last_name, avatar_url, email')
      .eq('id', otherUserId)
      .single();

    if (profile) {
      setSelectedProfile(profile);
    }

    const { data } = await supabase
      .from('chat_messages')
      .select(`
        *,
        sender:sender_id (id, display_name, avatar_url)
      `)
      .or(
        `and(sender_id.eq.${user.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user.id})`
      )
      .order('created_at', { ascending: true });

    if (data) {
      setMessages(data as any);
      
      // Fetch reactions for all messages
      const messageIds = data.map(m => m.id);
      const { data: reactionsData } = await supabase
        .from('message_reactions')
        .select('*')
        .in('message_id', messageIds);
      
      if (reactionsData) {
        const groupedReactions = reactionsData.reduce((acc, reaction) => {
          if (!acc[reaction.message_id]) {
            acc[reaction.message_id] = [];
          }
          acc[reaction.message_id].push(reaction);
          return acc;
        }, {} as Record<string, MessageReaction[]>);
        setMessageReactions(groupedReactions);
      }
      
      // Mark messages as read
      await supabase
        .from('chat_messages')
        .update({ read: true })
        .eq('receiver_id', user.id)
        .eq('sender_id', otherUserId)
        .eq('read', false);
    }
  };

  const handleVoiceRecordingComplete = async (audioBlob: Blob, duration: number) => {
    if (!user || !selectedConversation) return;

    try {
      setIsRecordingVoice(false);
      
      // Upload audio file
      const fileName = `${user.id}/${Date.now()}.webm`;
      const { error: uploadError } = await supabase.storage
        .from('voice-messages')
        .upload(fileName, audioBlob);

      if (uploadError) {
        toast({
          title: 'Error uploading voice message',
          description: uploadError.message,
          variant: 'destructive',
        });
        return;
      }

      const { data } = supabase.storage.from('voice-messages').getPublicUrl(fileName);
      
      // Create message with audio
      const { error } = await supabase.from('chat_messages').insert({
        sender_id: user.id,
        receiver_id: selectedConversation,
        content: '[Voice Message]',
        audio_url: data.publicUrl,
        audio_duration: duration,
        message_type: 'text',
      });

      if (error) {
        toast({
          title: 'Error sending voice message',
          description: error.message,
          variant: 'destructive',
        });
      } else {
        // Create notification for receiver
        await supabase.from('notifications').insert({
          user_id: selectedConversation,
          type: 'message',
          from_user_id: user.id,
          message: `${currentUserProfile?.display_name || 'Someone'} sent you a voice message`,
        });
        
        fetchMessages(selectedConversation);
        fetchConversations();
      }
    } catch (error) {
      console.error('Error handling voice message:', error);
    }
  };

  const handleAddReaction = async (messageId: string, emoji: string) => {
    if (!user) return;

    const { error } = await supabase.from('message_reactions').insert({
      message_id: messageId,
      user_id: user.id,
      emoji,
    });

    if (!error && selectedConversation) {
      fetchMessages(selectedConversation);
    }
  };

  const handleRemoveReaction = async (messageId: string, emoji: string) => {
    if (!user) return;

    const { error } = await supabase
      .from('message_reactions')
      .delete()
      .eq('message_id', messageId)
      .eq('user_id', user.id)
      .eq('emoji', emoji);

    if (!error && selectedConversation) {
      fetchMessages(selectedConversation);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedConversation || (!newMessage.trim() && !imageFile)) return;

    let imageUrl = null;
    
    // Upload image if present
    if (imageFile) {
      const fileExt = imageFile.name.split('.').pop();
      const fileName = `${user.id}/${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from('post-images')
        .upload(fileName, imageFile);

      if (uploadError) {
        toast({
          title: 'Error uploading image',
          description: uploadError.message,
          variant: 'destructive',
        });
        return;
      }

      const { data } = supabase.storage.from('post-images').getPublicUrl(fileName);
      imageUrl = data.publicUrl;
    }

    const { error } = await supabase.from('chat_messages').insert({
      sender_id: user.id,
      receiver_id: selectedConversation,
      content: newMessage.trim() || '[Image]',
      image_url: imageUrl,
    });

    if (error) {
      toast({
        title: 'Error sending message',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      // Create notification for receiver
      await supabase.from('notifications').insert({
        user_id: selectedConversation,
        type: 'message',
        from_user_id: user.id,
        message: `New message from ${currentUserProfile?.display_name || [currentUserProfile?.first_name, currentUserProfile?.last_name].filter(Boolean).join(' ') || 'a student'}`,
      });

      setNewMessage('');
      setImageFile(null);
      fetchMessages(selectedConversation);
      fetchConversations();
    }
  };

  const handleEditMessage = async (messageId: string) => {
    if (!editContent.trim()) return;

    const { error } = await supabase
      .from('chat_messages')
      .update({ 
        content: editContent,
        edited_at: new Date().toISOString()
      })
      .eq('id', messageId);

    if (error) {
      toast({
        title: 'Error editing message',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      setEditingMessageId(null);
      setEditContent('');
      if (selectedConversation) {
        fetchMessages(selectedConversation);
      }
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    const { error } = await supabase
      .from('chat_messages')
      .update({ is_deleted: true, content: '[Message deleted]' })
      .eq('id', messageId);

    if (error) {
      toast({
        title: 'Error deleting message',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      if (selectedConversation) {
        fetchMessages(selectedConversation);
      }
      fetchConversations();
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/auth');
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-background border-b sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <h1 
            className="text-2xl font-bold text-primary cursor-pointer hover:opacity-80 transition-opacity"
            onClick={() => navigate('/feed')}
          >
            Chesite
          </h1>
          <Button variant="ghost" size="icon" onClick={toggleTheme}>
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </Button>
        </div>
      </header>

      <div className="flex">
        {/* Left Sidebar */}
        <aside className="hidden lg:block w-64 border-r min-h-screen sticky top-[73px] h-[calc(100vh-73px)]">
          <div className="p-6">
            {currentUserProfile && (
              <div className="flex items-center gap-3 mb-8">
                <Avatar 
                  className="h-12 w-12 cursor-pointer"
                  onClick={() => navigate(`/profile/${user?.id}`)}
                >
                  <AvatarImage src={currentUserProfile.avatar_url || ''} />
                  <AvatarFallback>
                    {currentUserProfile.display_name?.charAt(0) || 
                     currentUserProfile.first_name?.charAt(0) || 
                     'U'}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{currentUserProfile.display_name || `${currentUserProfile.first_name} ${currentUserProfile.last_name}`}</p>
                    {currentUserProfile.email === 'animad080603@student.jenseneducation.se' && (
                      <Crown className="h-4 w-4 text-primary" />
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">@{currentUserProfile.display_name?.toLowerCase() || 'user'}</p>
                </div>
              </div>
            )}
            
            <nav className="space-y-2">
              <Button 
                variant="ghost" 
                className="w-full justify-start"
                onClick={() => navigate('/feed')}
              >
                <Home className="w-4 h-4 mr-2" />
                Home
              </Button>
              <Button 
                variant="ghost" 
                className="w-full justify-start"
                asChild
              >
                <Link to="/search">
                  <Search className="w-4 h-4 mr-2" />
                  Search
                </Link>
              </Button>
              <Button 
                variant="ghost" 
                className="w-full justify-start"
                onClick={() => navigate('/feed')}
              >
                <Users className="w-4 h-4 mr-2" />
                Following
              </Button>
              <Button 
                variant="default" 
                className="w-full justify-start relative"
              >
                <MessageSquare className="w-4 h-4 mr-2" />
                Messages
                {unreadMessages > 0 && (
                  <span className="absolute right-2 bg-destructive text-destructive-foreground text-xs rounded-full h-5 w-5 flex items-center justify-center">
                    {unreadMessages}
                  </span>
                )}
              </Button>
              <Button 
                variant="ghost" 
                className="w-full justify-start relative"
                onClick={() => navigate('/notifications')}
              >
                <Bell className="w-4 h-4 mr-2" />
                Notifications
                {unreadNotifications > 0 && (
                  <span className="absolute right-2 bg-destructive text-destructive-foreground text-xs rounded-full h-5 w-5 flex items-center justify-center">
                    {unreadNotifications}
                  </span>
                )}
              </Button>
              <Button 
                variant="ghost" 
                className="w-full justify-start"
                onClick={() => navigate(`/profile/${user?.id}`)}
              >
                <User className="w-4 h-4 mr-2" />
                Profile
              </Button>
              {isAdmin && (
                <>
                  <Button 
                    variant="ghost" 
                    className="w-full justify-start"
                    onClick={() => navigate('/admin')}
                  >
                    <Shield className="w-4 h-4 mr-2" />
                    Admin
                  </Button>
                </>
              )}
              <Button 
                variant="ghost" 
                className="w-full justify-start text-destructive hover:text-destructive"
                onClick={handleLogout}
              >
                <LogOut className="w-4 h-4 mr-2" />
                Logout
              </Button>
            </nav>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 border-x flex">
          {/* Conversations List */}
          <div className="w-80 border-r p-4 flex flex-col">
            <h2 className="font-semibold mb-4">Conversations</h2>
            <div className="space-y-2 overflow-y-auto">
              {conversations.length === 0 ? (
                <p className="text-muted-foreground text-sm">No messages yet</p>
              ) : (
                conversations.map((convo) => (
                  <button
                    key={convo.otherUser.id}
                    onClick={() => setSelectedConversation(convo.otherUser.id)}
                    className={`w-full flex items-center gap-3 p-3 rounded-lg hover:bg-muted transition-colors ${
                      selectedConversation === convo.otherUser.id ? 'bg-muted' : ''
                    }`}
                  >
                    <Avatar 
                      className="cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/profile/${convo.otherUser.id}`);
                      }}
                    >
                      <AvatarImage src={convo.otherUser.avatar_url || ''} />
                      <AvatarFallback>
                        {convo.otherUser.display_name.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 text-left">
                      <div className="flex items-center justify-between">
                        <p 
                          className="font-medium hover:underline cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/profile/${convo.otherUser.id}`);
                          }}
                        >
                          {convo.otherUser.display_name}
                        </p>
                        {convo.unreadCount > 0 && (
                          <span className="bg-destructive text-destructive-foreground text-xs rounded-full w-5 h-5 flex items-center justify-center">
                            {convo.unreadCount}
                          </span>
                        )}
                      </div>
                      {convo.lastMessage && (
                        <p className="text-sm text-muted-foreground truncate">
                          {convo.lastMessage.content}
                        </p>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Messages View */}
          <div className="flex-1 flex flex-col">{selectedConversation && selectedProfile ? (
              <>
                <div className="border-b p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Avatar 
                        className="cursor-pointer"
                        onClick={() => navigate(`/profile/${selectedProfile.id}`)}
                      >
                        <AvatarImage src={selectedProfile.avatar_url || ''} />
                        <AvatarFallback>
                          {selectedProfile.display_name.charAt(0).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <p 
                        className="font-semibold hover:underline cursor-pointer"
                        onClick={() => navigate(`/profile/${selectedProfile.id}`)}
                      >
                        {selectedProfile.display_name}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => webRTC.startCall('audio')}
                        disabled={webRTC.isCallActive}
                      >
                        <Phone className="h-5 w-5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => webRTC.startCall('video')}
                        disabled={webRTC.isCallActive}
                      >
                        <Video className="h-5 w-5" />
                      </Button>
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {messages.map((msg) => {
                    const isSender = msg.sender_id === user?.id;
                    const isEditing = editingMessageId === msg.id;
                    const isCallMessage = msg.message_type === 'call_missed' || msg.message_type === 'call_ended';
                    const msgReactions = messageReactions[msg.id] || [];
                    
                    // For call messages, show them centered
                    if (isCallMessage) {
                      return (
                        <div key={msg.id} className="flex justify-center">
                          <div className="bg-muted rounded-lg px-4 py-2 text-center max-w-md">
                            <div className="flex items-center justify-center gap-2 text-sm">
                              {msg.message_type === 'call_missed' ? (
                                <>
                                  <Phone className="h-4 w-4 text-destructive" />
                                  <span className="text-muted-foreground">
                                    {isSender ? 'You' : selectedProfile?.display_name} called
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Phone className="h-4 w-4 text-muted-foreground" />
                                  <span className="text-muted-foreground">{msg.content}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isSender ? 'justify-end' : 'justify-start'} group`}
                      >
                        {/* Reply arrow - visible on hover */}
                        {!msg.is_deleted && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity mr-2"
                          >
                            <Reply className="h-4 w-4" />
                          </Button>
                        )}

                        <div className={`relative max-w-[70%] rounded-3xl px-5 py-3 ${isSender ? 'bg-red-500 text-white' : 'bg-muted'}`}>
                          {msg.image_url && !msg.is_deleted && !msg.audio_url && (
                            <img 
                              src={msg.image_url} 
                              alt="Shared image" 
                              className="rounded-2xl mb-2 max-h-64 w-auto"
                            />
                          )}
                          
                          {msg.audio_url && !msg.is_deleted && (
                            <div className="mb-2 flex items-center gap-3 px-4 py-3 bg-red-500/90 hover:bg-red-500 rounded-full max-w-xs transition-colors">
                              <audio 
                                id={`audio-${msg.id}`} 
                                src={msg.audio_url} 
                                className="hidden"
                                onPlay={() => setPlayingAudioId(msg.id)}
                                onPause={() => setPlayingAudioId(null)}
                                onEnded={() => setPlayingAudioId(null)}
                              />
                              <button
                                onClick={() => {
                                  const audio = document.getElementById(`audio-${msg.id}`) as HTMLAudioElement;
                                  if (audio.paused) {
                                    audio.play();
                                  } else {
                                    audio.pause();
                                  }
                                }}
                                className="flex-shrink-0 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center transition-colors"
                              >
                                {playingAudioId === msg.id ? (
                                  <svg className="w-4 h-4 text-red-500" viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" />
                                  </svg>
                                ) : (
                                  <svg className="w-4 h-4 text-red-500" viewBox="0 0 24 24" fill="currentColor">
                                    <path d="M8 5v14l11-7z" />
                                  </svg>
                                )}
                              </button>
                              <div className="flex-1 flex items-center gap-1 h-8">
                                {[...Array(20)].map((_, i) => (
                                  <div
                                    key={i}
                                    className="w-0.5 bg-white/70 rounded-full transition-all"
                                    style={{ height: `${Math.random() * 60 + 40}%` }}
                                  />
                                ))}
                              </div>
                            </div>
                          )}
                          
                          {!msg.audio_url && (
                            isEditing ? (
                              <div className="space-y-2">
                                <Input
                                  value={editContent}
                                  onChange={(e) => setEditContent(e.target.value)}
                                  className="bg-background"
                                />
                                <div className="flex gap-2">
                                  <Button 
                                    size="sm" 
                                    onClick={() => handleEditMessage(msg.id)}
                                  >
                                    Save
                                  </Button>
                                  <Button 
                                    size="sm" 
                                    variant="ghost" 
                                    onClick={() => {
                                      setEditingMessageId(null);
                                      setEditContent('');
                                    }}
                                  >
                                    Cancel
                                  </Button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <p className={msg.is_deleted ? 'italic opacity-70' : ''}>
                                  {msg.content}
                                </p>
                                {msg.edited_at && !msg.is_deleted && (
                                  <p className="text-xs opacity-60 mt-1">(edited)</p>
                                )}
                              </>
                            )
                          )}
                        </div>

                        {/* Three dots menu for sent messages */}
                        {isSender && !msg.is_deleted && !isEditing && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity ml-2"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              <DropdownMenuItem
                                onClick={() => {
                                  setEditingMessageId(msg.id);
                                  setEditContent(msg.content);
                                }}
                                className="cursor-pointer"
                              >
                                <Edit2 className="mr-2 h-4 w-4" />
                                <span>Redigera</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem className="cursor-pointer">
                                <Forward className="mr-2 h-4 w-4" />
                                <span>Vidarebefordra</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => {
                                  navigator.clipboard.writeText(msg.content);
                                  toast({
                                    title: "Copied!",
                                    description: "Message copied to clipboard",
                                  });
                                }}
                                className="cursor-pointer"
                              >
                                <Copy className="mr-2 h-4 w-4" />
                                <span>Kopiera</span>
                              </DropdownMenuItem>
                              <DropdownMenuItem className="cursor-pointer">
                                <Clock className="mr-2 h-4 w-4" />
                                <span className="text-xs opacity-70">
                                  {new Date(msg.created_at).toLocaleTimeString([], { 
                                    hour: '2-digit', 
                                    minute: '2-digit' 
                                  })}
                                  {msg.edited_at && ' (edited)'}
                                </span>
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() => handleDeleteMessage(msg.id)}
                                className="cursor-pointer text-red-500 focus:text-red-500"
                              >
                                <RotateCcw className="mr-2 h-4 w-4" />
                                <span>Återkalla</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}

                        {/* Three dots menu for received messages */}
                        {!isSender && !msg.is_deleted && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity ml-2"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                              <div className="px-2 py-1.5 text-xs font-semibold">React with</div>
                              <div className="flex gap-1 px-2 py-2 flex-wrap">
                                {['❤️', '😂', '😮', '😢', '🙏', '👍'].map((emoji) => (
                                  <button
                                    key={emoji}
                                    onClick={() => handleAddReaction(msg.id, emoji)}
                                    className={`text-xl hover:scale-125 transition-transform ${
                                      msgReactions.some(r => r.emoji === emoji && r.user_id === user!.id)
                                        ? 'scale-125'
                                        : ''
                                    }`}
                                  >
                                    {emoji}
                                  </button>
                                ))}
                              </div>
                              <DropdownMenuItem className="cursor-pointer">
                                <Clock className="mr-2 h-4 w-4" />
                                <span className="text-xs opacity-70">
                                  {new Date(msg.created_at).toLocaleTimeString([], { 
                                    hour: '2-digit', 
                                    minute: '2-digit' 
                                  })}
                                </span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleSendMessage} className="border-t p-4 space-y-2">
                  {isRecordingVoice && (
                    <VoiceRecorder
                      onRecordingComplete={handleVoiceRecordingComplete}
                      onCancel={() => setIsRecordingVoice(false)}
                    />
                  )}
                  {imageFile && (
                    <div className="flex items-center gap-2 p-2 bg-muted rounded">
                      <img 
                        src={URL.createObjectURL(imageFile)} 
                        alt="Preview" 
                        className="h-16 w-16 object-cover rounded"
                      />
                      <p className="text-sm flex-1">{imageFile.name}</p>
                      <Button 
                        type="button" 
                        variant="ghost" 
                        size="sm"
                        onClick={() => setImageFile(null)}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                  {!isRecordingVoice && (
                    <div className="flex gap-2">
                      <Input
                        type="file"
                        accept="image/*"
                        onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                        className="hidden"
                        id="message-image-upload"
                      />
                      <label htmlFor="message-image-upload">
                        <Button type="button" size="icon" variant="outline" asChild>
                          <span className="cursor-pointer">
                            <ImageIcon className="h-4 w-4" />
                          </span>
                        </Button>
                      </label>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        onClick={() => setIsRecordingVoice(true)}
                      >
                        <Mic className="h-4 w-4" />
                      </Button>
                      <Input
                        value={newMessage}
                        onChange={(e) => setNewMessage(e.target.value)}
                        placeholder="Type a message..."
                        className="flex-1"
                      />
                      <Button type="submit" size="icon">
                        <Send className="h-4 w-4" />
                      </Button>
                    </div>
                  )}
                </form>
              </>
            ) : (
              <div className="flex items-center justify-center h-full text-muted-foreground">
                Select a conversation to start messaging
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Incoming Call Dialog */}
      <IncomingCallDialog
        open={webRTC.isIncomingCall}
        callerName={conversations.find(c => c.otherUser.id === webRTC.incomingCallData?.caller_id)?.otherUser.display_name || 'Unknown'}
        callType={webRTC.incomingCallData?.call_type || 'video'}
        onAccept={() => webRTC.incomingCallData && webRTC.answerCall(webRTC.incomingCallData)}
        onReject={() => webRTC.incomingCallData && webRTC.rejectCall(webRTC.incomingCallData)}
      />

      {/* Video Call Interface */}
      {webRTC.isCallActive && (
        <VideoCallInterface
          localStream={webRTC.localStream}
          remoteStream={webRTC.remoteStream}
          isMuted={webRTC.isMuted}
          isVideoOff={webRTC.isVideoOff}
          callType={webRTC.callType}
          onEndCall={webRTC.endCall}
          onToggleMute={webRTC.toggleMute}
          onToggleVideo={webRTC.toggleVideo}
        />
      )}
    </div>
  );
};

export default Messages;
