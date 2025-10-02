import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ArrowLeft, Heart, MessageCircle, UserPlus, UserCheck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Profile {
  id: string;
  display_name: string;
  avatar_url: string | null;
}

interface Notification {
  id: string;
  type: 'follow' | 'follow_request' | 'message' | 'like' | 'comment';
  from_user_id: string;
  post_id: string | null;
  message: string | null;
  read: boolean;
  created_at: string;
  from_user?: Profile;
}

const Notifications = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/auth');
      return;
    }
    fetchNotifications();
    const cleanup = setupRealtimeSubscription();
    return () => {
      if (cleanup) cleanup();
    };
  }, [user, authLoading, navigate]);

  const setupRealtimeSubscription = () => {
    const channel = supabase
      .channel('notifications-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
        },
        () => {
          fetchNotifications();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const fetchNotifications = async () => {
    if (!user) return;

    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    if (data) {
      // Fetch profiles for all from_user_ids
      const userIds = [...new Set(data.map(n => n.from_user_id))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, display_name, avatar_url')
        .in('id', userIds);

      const notificationsWithProfiles = data.map(notif => ({
        ...notif,
        type: notif.type as 'follow' | 'follow_request' | 'message' | 'like' | 'comment',
        from_user: profiles?.find(p => p.id === notif.from_user_id),
      }));

      setNotifications(notificationsWithProfiles);

      // Mark all as read
      await supabase
        .from('notifications')
        .update({ read: true })
        .eq('user_id', user.id)
        .eq('read', false);
    }
  };

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'follow':
      case 'follow_request':
        return <UserPlus className="h-5 w-5 text-primary" />;
      case 'like':
        return <Heart className="h-5 w-5 text-destructive" />;
      case 'comment':
        return <MessageCircle className="h-5 w-5 text-primary" />;
      case 'message':
        return <MessageCircle className="h-5 w-5 text-primary" />;
      default:
        return <UserCheck className="h-5 w-5" />;
    }
  };

  const getNotificationText = (notification: Notification) => {
    const userName = notification.from_user?.display_name || 'Someone';
    switch (notification.type) {
      case 'follow':
        return `${userName} started following you`;
      case 'follow_request':
        return `${userName} requested to follow you`;
      case 'like':
        return `${userName} liked your post`;
      case 'comment':
        return `${userName} commented on your post`;
      case 'message':
        return notification.message || `${userName} sent you a message`;
      default:
        return notification.message || 'New notification';
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    if (notification.type === 'follow_request') {
      navigate('/requests');
    } else if (notification.type === 'follow') {
      // Navigate to the follower's profile
      navigate(`/profile/${notification.from_user_id}`);
    } else if (notification.type === 'message') {
      // Navigate to messages with the specific user
      navigate('/messages', { state: { selectedUserId: notification.from_user_id } });
    } else if (notification.type === 'like' || notification.type === 'comment') {
      if (notification.post_id) {
        // First check if it's on the current user's profile
        const { data: post } = await supabase
          .from('posts')
          .select('user_id')
          .eq('id', notification.post_id)
          .single();
        
        if (post?.user_id === user?.id) {
          // Navigate to own profile to see the post
          navigate(`/profile/${user.id}`);
        } else {
          // Navigate to feed to see the post
          navigate('/feed');
        }
      }
    } else if (notification.from_user_id) {
      navigate(`/profile/${notification.from_user_id}`);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-4 max-w-2xl">
        <div className="flex items-center gap-4 mb-6">
          <Button variant="ghost" size="icon" onClick={() => navigate('/feed')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-3xl font-bold">Notifications</h1>
        </div>

        <div className="space-y-2">
          {notifications.length === 0 ? (
            <Card className="p-6">
              <p className="text-center text-muted-foreground">No notifications yet</p>
            </Card>
          ) : (
            notifications.map((notification) => (
              <Card
                key={notification.id}
                className={`p-4 hover:bg-muted/50 transition-colors cursor-pointer ${
                  !notification.read ? 'border-primary' : ''
                }`}
                onClick={() => handleNotificationClick(notification)}
              >
                <div className="flex items-start gap-3">
                  <Avatar>
                    <AvatarImage src={notification.from_user?.avatar_url || ''} />
                    <AvatarFallback>
                      {notification.from_user?.display_name?.charAt(0).toUpperCase() || '?'}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <div className="flex items-start gap-2">
                      {getNotificationIcon(notification.type)}
                      <div className="flex-1">
                        <p className="text-sm">{getNotificationText(notification)}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {new Date(notification.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default Notifications;
