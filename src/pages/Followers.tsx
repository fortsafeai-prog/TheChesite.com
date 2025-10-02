import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Profile {
  id: string;
  display_name: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  bio: string | null;
}

const Followers = () => {
  const { userId } = useParams<{ userId: string }>();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [followers, setFollowers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/auth');
      return;
    }
    fetchFollowers();
  }, [userId, user, authLoading, navigate]);

  const fetchFollowers = async () => {
    if (!userId) return;
    setLoading(true);

    const { data: followsData } = await supabase
      .from('follows')
      .select('follower_id')
      .eq('following_id', userId)
      .eq('status', 'accepted');

    if (followsData && followsData.length > 0) {
      const followerIds = followsData.map(f => f.follower_id);
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, display_name, first_name, last_name, avatar_url, bio')
        .in('id', followerIds);

      if (profilesData) {
        setFollowers(profilesData);
      }
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-4 max-w-2xl">
        <div className="flex items-center gap-4 mb-6">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-3xl font-bold">Followers</h1>
        </div>

        {loading ? (
          <div className="text-center py-8">Loading...</div>
        ) : followers.length === 0 ? (
          <Card className="p-6">
            <p className="text-center text-muted-foreground">No followers yet</p>
          </Card>
        ) : (
          <div className="space-y-2">
            {followers.map((follower) => (
              <Card
                key={follower.id}
                className="p-4 hover:bg-muted/50 transition-colors cursor-pointer"
                onClick={() => navigate(`/profile/${follower.id}`)}
              >
                <div className="flex items-center gap-3">
                  <Avatar>
                    <AvatarImage src={follower.avatar_url || ''} />
                    <AvatarFallback>
                      {follower.first_name?.charAt(0)}{follower.last_name?.charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <p className="font-semibold">{follower.display_name}</p>
                    {follower.bio && (
                      <p className="text-sm text-muted-foreground line-clamp-1">
                        {follower.bio}
                      </p>
                    )}
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default Followers;
