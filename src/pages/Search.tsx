import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useAdmin } from '@/hooks/useAdmin';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Search as SearchIcon, Users, FileText, LogOut, Home, MessageSquare, Bell, User, Shield } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Profile {
  id: string;
  display_name: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  bio: string | null;
}

interface Post {
  id: string;
  content: string;
  image_url: string | null;
  created_at: string;
  user_id: string;
  likes_count: number;
  comments_count: number;
  profiles: Profile;
}

const Search = () => {
  const { user, loading: authLoading, signOut } = useAuth();
  const { isAdmin } = useAdmin();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [userResults, setUserResults] = useState<Profile[]>([]);
  const [postResults, setPostResults] = useState<Post[]>([]);
  const [loading, setLoading] = useState(false);
  const [currentUserProfile, setCurrentUserProfile] = useState<Profile | null>(null);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/auth');
      return;
    }
    fetchCurrentUserProfile();
    fetchUnreadCounts();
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

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      setUserResults([]);
      setPostResults([]);
      return;
    }

    setLoading(true);

    // Search users by name or username
    const { data: users } = await supabase
      .from('profiles')
      .select('id, display_name, first_name, last_name, avatar_url, bio')
      .or(`display_name.ilike.%${searchQuery}%,first_name.ilike.%${searchQuery}%,last_name.ilike.%${searchQuery}%`)
      .limit(20);

    if (users) {
      setUserResults(users);
    }

    // Search posts by content (including hashtags)
    const { data: posts } = await supabase
      .from('posts')
      .select(`
        *,
        profiles (id, display_name, first_name, last_name, avatar_url, bio)
      `)
      .ilike('content', `%${searchQuery}%`)
      .order('created_at', { ascending: false })
      .limit(20);

    if (posts) {
      setPostResults(posts as Post[]);
    }

    setLoading(false);
  };

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      handleSearch();
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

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
                  <p className="font-semibold">{currentUserProfile.display_name || `${currentUserProfile.first_name} ${currentUserProfile.last_name}`}</p>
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
                onClick={() => navigate('/feed')}
              >
                <Users className="w-4 h-4 mr-2" />
                Following
              </Button>
              <Button 
                variant="default" 
                className="w-full justify-start"
              >
                <SearchIcon className="w-4 h-4 mr-2" />
                Search
              </Button>
              <Button 
                variant="ghost" 
                className="w-full justify-start relative"
                onClick={() => navigate('/messages')}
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
        <main className="flex-1 max-w-2xl mx-auto border-x p-6">
          <div className="mb-6">
            <h2 className="text-2xl font-bold mb-4">Search</h2>
            <div className="relative">
              <SearchIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-5 w-5" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search users, posts, or hashtags..."
                className="pl-10"
              />
            </div>
          </div>

          <Tabs defaultValue="users" className="w-full">
            <TabsList className="w-full grid grid-cols-2">
              <TabsTrigger value="users">
                <Users className="h-4 w-4 mr-2" />
                Users ({userResults.length})
              </TabsTrigger>
              <TabsTrigger value="posts">
                <FileText className="h-4 w-4 mr-2" />
                Posts ({postResults.length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="users" className="mt-4">
              {loading ? (
                <div className="text-center py-8">Searching...</div>
              ) : userResults.length === 0 ? (
                <Card className="p-6">
                  <p className="text-center text-muted-foreground">
                    {searchQuery ? 'No users found' : 'Start typing to search users'}
                  </p>
                </Card>
              ) : (
                <div className="space-y-2">
                  {userResults.map((profile) => (
                    <Card
                      key={profile.id}
                      className="p-4 hover:bg-muted/50 transition-colors cursor-pointer"
                      onClick={() => navigate(`/profile/${profile.id}`)}
                    >
                      <div className="flex items-center gap-3">
                        <Avatar>
                          <AvatarImage src={profile.avatar_url || ''} />
                          <AvatarFallback>
                            {profile.first_name?.charAt(0)}{profile.last_name?.charAt(0)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1">
                          <p className="font-semibold">{profile.display_name}</p>
                          <p className="text-sm text-muted-foreground">
                            {profile.first_name} {profile.last_name}
                          </p>
                          {profile.bio && (
                            <p className="text-sm text-muted-foreground line-clamp-1 mt-1">
                              {profile.bio}
                            </p>
                          )}
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="posts" className="mt-4">
              {loading ? (
                <div className="text-center py-8">Searching...</div>
              ) : postResults.length === 0 ? (
                <Card className="p-6">
                  <p className="text-center text-muted-foreground">
                    {searchQuery ? 'No posts found' : 'Start typing to search posts'}
                  </p>
                </Card>
              ) : (
                <div className="space-y-4">
                  {postResults.map((post) => (
                    <Card key={post.id} className="p-6 hover:bg-muted/50 transition-colors">
                      <div className="flex items-start gap-3 mb-4">
                        <Avatar 
                          className="cursor-pointer"
                          onClick={() => navigate(`/profile/${post.user_id}`)}
                        >
                          <AvatarImage src={post.profiles.avatar_url || undefined} />
                          <AvatarFallback>
                            {post.profiles.first_name[0]}{post.profiles.last_name[0]}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <span 
                              className="font-semibold hover:underline cursor-pointer"
                              onClick={() => navigate(`/profile/${post.user_id}`)}
                            >
                              {post.profiles.display_name}
                            </span>
                            <span className="text-muted-foreground text-sm">
                              {new Date(post.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <p className="text-sm whitespace-pre-wrap">{post.content}</p>
                          {post.image_url && (
                            <img
                              src={post.image_url}
                              alt="Post"
                              className="rounded-lg mt-3 max-h-96 w-full object-cover"
                            />
                          )}
                          <div className="flex gap-4 mt-3 text-muted-foreground">
                            <span className="text-sm">{post.likes_count} likes</span>
                            <span className="text-sm">{post.comments_count} comments</span>
                          </div>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </main>
      </div>
    </div>
  );
};

export default Search;
