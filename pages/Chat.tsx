import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Send, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { ScrollArea } from '@/components/ui/scroll-area';

interface Profile {
  id: string;
  display_name: string;
  first_name: string;
  last_name: string;
}

interface Message {
  id: string;
  content: string;
  sender_id: string;
  receiver_id: string;
  created_at: string;
  read: boolean;
}

const Chat = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [users, setUsers] = useState<Profile[]>([]);
  const [selectedUser, setSelectedUser] = useState<Profile | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');

  useEffect(() => {
    if (!user) {
      navigate('/auth');
      return;
    }
    fetchUsers();
  }, [user, navigate]);

  useEffect(() => {
    if (selectedUser) {
      fetchMessages(selectedUser.id);
      setupRealtimeSubscription(selectedUser.id);
    }
  }, [selectedUser]);

  const fetchUsers = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .neq('id', user!.id);

    if (data) {
      setUsers(data);
    }
  };

  const fetchMessages = async (userId: string) => {
    const { data } = await supabase
      .from('chat_messages')
      .select('*')
      .or(`and(sender_id.eq.${user!.id},receiver_id.eq.${userId}),and(sender_id.eq.${userId},receiver_id.eq.${user!.id})`)
      .order('created_at', { ascending: true });

    if (data) {
      setMessages(data);
      // Mark messages as read
      await supabase
        .from('chat_messages')
        .update({ read: true })
        .eq('receiver_id', user!.id)
        .eq('sender_id', userId)
        .eq('read', false);
    }
  };

  const setupRealtimeSubscription = (userId: string) => {
    const channel = supabase
      .channel('chat-messages')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'chat_messages',
          filter: `sender_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.new.receiver_id === user!.id) {
            setMessages(prev => [...prev, payload.new as Message]);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedUser) return;

    const { error } = await supabase.from('chat_messages').insert({
      sender_id: user!.id,
      receiver_id: selectedUser.id,
      content: newMessage,
    });

    if (error) {
      toast({
        title: 'Error sending message',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      setMessages(prev => [...prev, {
        id: crypto.randomUUID(),
        sender_id: user!.id,
        receiver_id: selectedUser.id,
        content: newMessage,
        created_at: new Date().toISOString(),
        read: false,
      }]);
      setNewMessage('');
    }
  };

  return (
    <div className="min-h-screen bg-secondary flex">
      {/* Users List */}
      <div className="w-80 bg-background border-r">
        <div className="p-4 border-b">
          <Button
            variant="ghost"
            onClick={() => navigate('/feed')}
            className="mb-4"
          >
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Feed
          </Button>
          <h2 className="text-xl font-bold">Messages</h2>
        </div>
        <ScrollArea className="h-[calc(100vh-8rem)]">
          <div className="p-2">
            {users.map((u) => (
              <button
                key={u.id}
                onClick={() => setSelectedUser(u)}
                className={`w-full p-4 flex items-center gap-3 rounded-lg hover:bg-secondary transition-colors ${
                  selectedUser?.id === u.id ? 'bg-secondary' : ''
                }`}
              >
                <Avatar>
                  <AvatarFallback>
                    {u.first_name[0]}{u.last_name[0]}
                  </AvatarFallback>
                </Avatar>
                <div className="text-left">
                  <p className="font-semibold">{u.display_name}</p>
                  <p className="text-sm text-muted-foreground">
                    {u.first_name} {u.last_name}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </ScrollArea>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {selectedUser ? (
          <>
            <div className="p-4 bg-background border-b flex items-center gap-3">
              <Avatar>
                <AvatarFallback>
                  {selectedUser.first_name[0]}{selectedUser.last_name[0]}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="font-semibold">{selectedUser.display_name}</p>
                <p className="text-sm text-muted-foreground">
                  {selectedUser.first_name} {selectedUser.last_name}
                </p>
              </div>
            </div>

            <ScrollArea className="flex-1 p-4">
              <div className="space-y-4">
                {messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${
                      message.sender_id === user!.id ? 'justify-end' : 'justify-start'
                    }`}
                  >
                    <Card
                      className={`p-3 max-w-md ${
                        message.sender_id === user!.id
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-secondary'
                      }`}
                    >
                      <p>{message.content}</p>
                      <p className="text-xs opacity-70 mt-1">
                        {new Date(message.created_at).toLocaleTimeString()}
                      </p>
                    </Card>
                  </div>
                ))}
              </div>
            </ScrollArea>

            <form onSubmit={handleSendMessage} className="p-4 bg-background border-t">
              <div className="flex gap-2">
                <Input
                  placeholder="Type a message..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                />
                <Button type="submit">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            Select a user to start chatting
          </div>
        )}
      </div>
    </div>
  );
};

export default Chat;