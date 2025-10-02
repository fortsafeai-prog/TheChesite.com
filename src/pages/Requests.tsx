import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Check, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface FollowRequest {
  id: string;
  follower_id: string;
  created_at: string;
  profiles: {
    id: string;
    display_name: string;
    first_name: string;
    last_name: string;
    avatar_url: string | null;
    bio: string | null;
  };
}

interface Follower {
  id: string;
  follower_id: string;
  created_at: string;
  profiles: {
    id: string;
    display_name: string;
    first_name: string;
    last_name: string;
    avatar_url: string | null;
    bio: string | null;
  };
}

const Requests = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [pendingRequests, setPendingRequests] = useState<FollowRequest[]>([]);
  const [newFollowers, setNewFollowers] = useState<Follower[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/auth');
      return;
    }
    fetchRequests();
    fetchNewFollowers();
  }, [user, authLoading, navigate]);

  const fetchRequests = async () => {
    if (!user) return;

    const { data } = await supabase
      .from('follows')
      .select(`
        id,
        follower_id,
        created_at,
        profiles:follower_id (
          id,
          display_name,
          first_name,
          last_name,
          avatar_url,
          bio
        )
      `)
      .eq('following_id', user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: false });

    if (data) {
      setPendingRequests(data as any);
    }
  };

  const fetchNewFollowers = async () => {
    if (!user) return;

    const oneWeekAgo = new Date();
    oneWeekAgo.setDate(oneWeekAgo.getDate() - 7);

    const { data } = await supabase
      .from('follows')
      .select(`
        id,
        follower_id,
        created_at,
        profiles:follower_id (
          id,
          display_name,
          first_name,
          last_name,
          avatar_url,
          bio
        )
      `)
      .eq('following_id', user.id)
      .eq('status', 'accepted')
      .gte('created_at', oneWeekAgo.toISOString())
      .order('created_at', { ascending: false });

    if (data) {
      setNewFollowers(data as any);
    }
  };

  const handleAcceptRequest = async (requestId: string) => {
    setLoading(true);

    const { error } = await supabase
      .from('follows')
      .update({ status: 'accepted' })
      .eq('id', requestId);

    if (error) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      toast({
        title: 'Follow request accepted',
      });
      fetchRequests();
      fetchNewFollowers();
    }

    setLoading(false);
  };

  const handleRejectRequest = async (requestId: string) => {
    setLoading(true);

    const { error } = await supabase
      .from('follows')
      .delete()
      .eq('id', requestId);

    if (error) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      toast({
        title: 'Follow request rejected',
      });
      fetchRequests();
    }

    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-background border-b sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 
            className="text-2xl font-bold text-primary cursor-pointer hover:opacity-80 transition-opacity"
            onClick={() => navigate('/feed')}
          >
            Chesite
          </h1>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8 max-w-2xl">
        <Tabs defaultValue="requests" className="w-full">
          <TabsList className="w-full grid grid-cols-2">
            <TabsTrigger value="requests">
              Follow Requests {pendingRequests.length > 0 && `(${pendingRequests.length})`}
            </TabsTrigger>
            <TabsTrigger value="followers">
              New Followers {newFollowers.length > 0 && `(${newFollowers.length})`}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="requests" className="mt-6">
            {pendingRequests.length === 0 ? (
              <Card className="p-8 text-center">
                <p className="text-muted-foreground">No pending follow requests</p>
              </Card>
            ) : (
              <div className="space-y-4">
                {pendingRequests.map((request) => (
                  <Card key={request.id} className="p-4">
                    <div className="flex items-center gap-3">
                      <Avatar 
                        className="h-12 w-12 cursor-pointer"
                        onClick={() => navigate(`/profile/${request.profiles.id}`)}
                      >
                        <AvatarImage src={request.profiles.avatar_url || undefined} />
                        <AvatarFallback>
                          {request.profiles.first_name[0]}{request.profiles.last_name[0]}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1">
                        <p 
                          className="font-semibold cursor-pointer hover:underline"
                          onClick={() => navigate(`/profile/${request.profiles.id}`)}
                        >
                          {request.profiles.display_name}
                        </p>
                        {request.profiles.bio && (
                          <p className="text-sm text-muted-foreground line-clamp-1">
                            {request.profiles.bio}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {new Date(request.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={() => handleAcceptRequest(request.id)}
                          disabled={loading}
                        >
                          <Check className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRejectRequest(request.id)}
                          disabled={loading}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="followers" className="mt-6">
            {newFollowers.length === 0 ? (
              <Card className="p-8 text-center">
                <p className="text-muted-foreground">No new followers in the last 7 days</p>
              </Card>
            ) : (
              <div className="space-y-4">
                {newFollowers.map((follower) => (
                  <Card key={follower.id} className="p-4">
                    <div className="flex items-center gap-3">
                      <Avatar 
                        className="h-12 w-12 cursor-pointer"
                        onClick={() => navigate(`/profile/${follower.profiles.id}`)}
                      >
                        <AvatarImage src={follower.profiles.avatar_url || undefined} />
                        <AvatarFallback>
                          {follower.profiles.first_name[0]}{follower.profiles.last_name[0]}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1">
                        <p 
                          className="font-semibold cursor-pointer hover:underline"
                          onClick={() => navigate(`/profile/${follower.profiles.id}`)}
                        >
                          {follower.profiles.display_name}
                        </p>
                        {follower.profiles.bio && (
                          <p className="text-sm text-muted-foreground line-clamp-1">
                            {follower.profiles.bio}
                          </p>
                        )}
                        <p className="text-xs text-muted-foreground">
                          Started following {new Date(follower.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/profile/${follower.profiles.id}`)}
                      >
                        View Profile
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Requests;
