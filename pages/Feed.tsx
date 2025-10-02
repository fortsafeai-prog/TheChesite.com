import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Heart, MessageCircle, Send, Image as ImageIcon, LogOut, Trash2, Home, Users, User, Plus, MessageSquare, Bell, Search, Shield, Moon, Sun, Crown, Edit2, Share2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useTheme } from '@/components/ThemeProvider';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { ReportDialog } from '@/components/ReportDialog';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { useAdmin } from '@/hooks/useAdmin';

interface Profile {
  id: string;
  display_name: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  interests: string[];
  email: string;
}

interface Post {
  id: string;
  content: string;
  image_url: string | null;
  likes_count: number;
  comments_count: number;
  created_at: string;
  user_id: string;
  is_anonymous: boolean;
  profiles: Profile;
}

interface Comment {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  likes_count: number;
  profiles: Profile;
}

const Feed = () => {
  const { user, loading: authLoading, signOut } = useAuth();
  const { isAdmin } = useAdmin();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { theme, toggleTheme } = useTheme();
  const [posts, setPosts] = useState<Post[]>([]);
  const [newPostContent, setNewPostContent] = useState('');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedPost, setSelectedPost] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, Comment[]>>({});
  const [newComment, setNewComment] = useState('');
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [likedComments, setLikedComments] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<'all' | 'following' | 'recent' | 'popular'>('all');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [currentUserProfile, setCurrentUserProfile] = useState<Profile | null>(null);
  const [suggestedUsers, setSuggestedUsers] = useState<Array<Profile & { sharedInterests: string[] }>>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostContent, setEditPostContent] = useState('');
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [sharingPost, setSharingPost] = useState<Post | null>(null);
  const [followingUsers, setFollowingUsers] = useState<Profile[]>([]);
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (authLoading) return;
    
    if (!user) {
      navigate('/auth');
      return;
    }
    fetchPosts();
    fetchLikes();
    fetchCommentLikes();
    fetchCurrentUserProfile();
    fetchFollowing();
    fetchUnreadCounts();
    const cleanup = setupRealtimeSubscription();
    return () => {
      if (cleanup) cleanup();
    };
  }, [user, authLoading, navigate, filter]);

  useEffect(() => {
    if (currentUserProfile) {
      fetchSuggestedUsers();
    }
  }, [currentUserProfile, followingIds]);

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

  const fetchFollowing = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', user.id)
      .eq('status', 'accepted');
    
    if (data) {
      setFollowingIds(new Set(data.map(f => f.following_id)));
    }
  };

  const fetchSuggestedUsers = async () => {
    if (!user || !currentUserProfile) return;

    const { data: allProfiles } = await supabase
      .from('profiles')
      .select('*')
      .neq('id', user.id);

    if (!allProfiles) return;

    const userInterests = currentUserProfile.interests || [];
    
    const usersWithSharedInterests = allProfiles
      .map(profile => {
        const profileInterests = profile.interests || [];
        const sharedInterests = userInterests.filter(interest => 
          profileInterests.includes(interest)
        );
        return {
          ...profile,
          sharedInterests,
          sharedCount: sharedInterests.length
        };
      })
      .filter(profile => 
        profile.sharedCount > 0 && 
        !followingIds.has(profile.id)
      )
      .sort((a, b) => b.sharedCount - a.sharedCount)
      .slice(0, 5);

    setSuggestedUsers(usersWithSharedInterests);
  };

  const fetchUnreadCounts = async () => {
    if (!user) return;

    // Fetch unread messages
    const { count: msgCount } = await supabase
      .from('chat_messages')
      .select('*', { count: 'exact', head: true })
      .eq('receiver_id', user.id)
      .eq('read', false);

    setUnreadMessages(msgCount || 0);

    // Fetch unread notifications
    const { count: notifCount } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('read', false);

    setUnreadNotifications(notifCount || 0);
  };

  const handleFollowSuggested = async (userId: string) => {
    if (!user) return;

    // Check if target user is private
    const { data: targetProfile } = await supabase
      .from('profiles')
      .select('is_private')
      .eq('id', userId)
      .single();

    const status = targetProfile?.is_private ? 'pending' : 'accepted';

    await supabase
      .from('follows')
      .insert({
        follower_id: user.id,
        following_id: userId,
        status,
      });

    if (targetProfile?.is_private) {
      toast({
        title: 'Follow request sent',
        description: 'Waiting for approval',
      });
    }

    await fetchFollowing();
    await fetchSuggestedUsers();
  };

  const fetchPosts = async () => {
    if (!user) return;

    let query = supabase
      .from('posts')
      .select(`
        *,
        profiles (id, display_name, first_name, last_name, avatar_url, interests, email)
      `);

    if (filter === 'following') {
      const { data: followingData } = await supabase
        .from('follows')
        .select('following_id')
        .eq('follower_id', user.id)
        .eq('status', 'accepted');

      const followingIds = followingData?.map(f => f.following_id) || [];
      const userIds = [user.id, ...followingIds];
      query = query.in('user_id', userIds);
    }

    if (filter === 'popular') {
      query = query.order('likes_count', { ascending: false });
    } else {
      query = query.order('created_at', { ascending: false });
    }

    const { data, error } = await query;

    if (error) {
      toast({
        title: 'Error loading posts',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      setPosts(data || []);
    }
  };

  const fetchLikes = async () => {
    if (!user) return;
    
    const { data } = await supabase
      .from('likes')
      .select('post_id')
      .eq('user_id', user.id);

    if (data) {
      setLikedPosts(new Set(data.map(like => like.post_id)));
    }
  };

  const fetchCommentLikes = async () => {
    if (!user) return;
    
    const { data } = await supabase
      .from('comment_likes')
      .select('comment_id')
      .eq('user_id', user.id);

    if (data) {
      setLikedComments(new Set(data.map(like => like.comment_id)));
    }
  };

  const setupRealtimeSubscription = () => {
    const channel = supabase
      .channel('posts-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'posts',
        },
        () => {
          fetchPosts();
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
          fetchCurrentUserProfile();
          fetchPosts();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'follows',
        },
        () => {
          fetchPosts();
          fetchFollowing();
          fetchUnreadCounts();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_messages',
        },
        () => {
          fetchUnreadCounts();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'notifications',
        },
        () => {
          fetchUnreadCounts();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'likes',
        },
        () => {
          fetchPosts();
          fetchLikes();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'comments',
        },
        (payload) => {
          fetchPosts();
          if (payload.new && 'post_id' in payload.new) {
            fetchComments(payload.new.post_id as string);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'comment_likes',
        },
        () => {
          fetchCommentLikes();
          if (selectedPost) {
            fetchComments(selectedPost);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostContent.trim() && !imageFile) return;

    setLoading(true);
    let imageUrl = null as string | null;

    if (imageFile) {
      const fileExt = imageFile.name.split('.').pop();
      const fileName = `${user!.id}/${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from('post-images')
        .upload(fileName, imageFile);
      if (uploadError) {
        toast({ title: 'Error uploading image', description: uploadError.message, variant: 'destructive' });
        setLoading(false);
        return;
      }
      const { data } = supabase.storage.from('post-images').getPublicUrl(fileName);
      imageUrl = data.publicUrl;
    }

    const { error } = await supabase.from('posts').insert({
      user_id: user!.id,
      content: newPostContent,
      image_url: imageUrl,
      is_anonymous: isAnonymous,
    });

    if (error) {
      toast({ title: 'Error creating post', description: error.message, variant: 'destructive' });
    } else {
      setNewPostContent('');
      setImageFile(null);
      setIsAnonymous(false);
      setIsCreateDialogOpen(false);
      fetchPosts();
      toast({ title: 'Post created!' });
    }

    setLoading(false);
  };

  const handleLike = async (postId: string) => {
    if (!user) return;

    const isLiked = likedPosts.has(postId);

    setLikedPosts((prev) => {
      const next = new Set(prev);
      if (isLiked) next.delete(postId); else next.add(postId);
      return next;
    });
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, likes_count: p.likes_count + (isLiked ? -1 : 1) } : p
      )
    );

    try {
      if (isLiked) {
        const { error } = await supabase
          .from('likes')
          .delete()
          .eq('post_id', postId)
          .eq('user_id', user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('likes').insert({
          post_id: postId,
          user_id: user.id,
        });
        if (error) throw error;
      }
    } catch (err: any) {
      setLikedPosts((prev) => {
        const next = new Set(prev);
        if (isLiked) next.add(postId); else next.delete(postId);
        return next;
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, likes_count: p.likes_count + (isLiked ? 1 : -1) } : p
        )
      );
      toast({ title: 'Like failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleDeletePost = async (postId: string) => {
    const prevPosts = posts;
    setPosts((cur) => cur.filter((p) => p.id !== postId));

    const { error } = await supabase
      .from('posts')
      .delete()
      .eq('id', postId);

    if (error) {
      setPosts(prevPosts);
      toast({ title: 'Error deleting post', description: error.message, variant: 'destructive' });
    } else {
      toast({ title: 'Post deleted' });
    }
  };

  const handleLikeComment = async (commentId: string, postId: string) => {
    if (!user) return;

    const isLiked = likedComments.has(commentId);

    setLikedComments((prev) => {
      const next = new Set(prev);
      if (isLiked) next.delete(commentId); else next.add(commentId);
      return next;
    });
    setComments((prev) => ({
      ...prev,
      [postId]: (prev[postId] || []).map((c) =>
        c.id === commentId ? { ...c, likes_count: (c.likes_count || 0) + (isLiked ? -1 : 1) } : c
      ),
    }));

    try {
      if (isLiked) {
        const { error } = await supabase
          .from('comment_likes')
          .delete()
          .eq('comment_id', commentId)
          .eq('user_id', user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('comment_likes').insert({
          comment_id: commentId,
          user_id: user.id,
        });
        if (error) throw error;
      }
    } catch (err: any) {
      setLikedComments((prev) => {
        const next = new Set(prev);
        if (isLiked) next.add(commentId); else next.delete(commentId);
        return next;
      });
      setComments((prev) => ({
        ...prev,
        [postId]: (prev[postId] || []).map((c) =>
          c.id === commentId ? { ...c, likes_count: (c.likes_count || 0) + (isLiked ? 1 : -1) } : c
        ),
      }));
      toast({ title: 'Like failed', description: err.message, variant: 'destructive' });
    }
  };

  const handleDeleteComment = async (commentId: string, postId: string) => {
    const { error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId);

    if (error) {
      toast({
        title: 'Error deleting comment',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      toast({
        title: 'Comment deleted',
      });
      fetchComments(postId);
      fetchPosts();
    }
  };

  const fetchComments = async (postId: string) => {
    const { data } = await supabase
      .from('comments')
      .select(`
        *,
        profiles (id, display_name, first_name, last_name, avatar_url, interests, email)
      `)
      .eq('post_id', postId)
      .order('created_at', { ascending: true });

    if (data) {
      setComments(prev => ({ ...prev, [postId]: data }));
    }
  };

  const handleComment = async (postId: string) => {
    if (!newComment.trim()) return;

    setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, comments_count: p.comments_count + 1 } : p)));

    const pending = newComment;
    setNewComment('');

    const { error } = await supabase.from('comments').insert({
      post_id: postId,
      user_id: user!.id,
      content: pending,
    });

    if (error) {
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, comments_count: Math.max(0, p.comments_count - 1) } : p)));
      toast({ title: 'Error posting comment', description: error.message, variant: 'destructive' });
    } else {
      fetchComments(postId);
      fetchPosts();
    }
  };

  const handleEditPost = async (postId: string) => {
    if (!editPostContent.trim()) return;

    let imageUrl = posts.find(p => p.id === postId)?.image_url;
    
    if (editImageFile) {
      const fileExt = editImageFile.name.split('.').pop();
      const fileName = `${user?.id}/${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from('post-images')
        .upload(fileName, editImageFile);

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

    const { error } = await supabase
      .from('posts')
      .update({ 
        content: editPostContent,
        image_url: imageUrl,
        updated_at: new Date().toISOString()
      })
      .eq('id', postId);

    if (error) {
      toast({
        title: 'Error editing post',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      setEditingPostId(null);
      setEditPostContent('');
      setEditImageFile(null);
      fetchPosts();
      toast({
        title: 'Post updated',
        description: 'Your post has been successfully updated.',
      });
    }
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/auth');
  };

  const fetchFollowingUsers = async () => {
    if (!user) return;

    const { data: followsData } = await supabase
      .from('follows')
      .select('following_id')
      .eq('follower_id', user.id)
      .eq('status', 'accepted');

    if (followsData && followsData.length > 0) {
      const followingIds = followsData.map(f => f.following_id);
      
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('*')
        .in('id', followingIds);

      if (profilesData) {
        setFollowingUsers(profilesData);
      }
    }
  };

  const handleSharePost = (post: Post) => {
    setSharingPost(post);
    setSelectedUsers(new Set());
    fetchFollowingUsers();
    setShareDialogOpen(true);
  };

  const handleSendSharedPost = async () => {
    if (!user || !sharingPost || selectedUsers.size === 0) return;

    setLoading(true);

    const shareMessage = `📤 Shared a post:\n\n"${sharingPost.content}"\n\nPosted by: ${sharingPost.is_anonymous ? 'Anonymous' : sharingPost.profiles.display_name}`;

    try {
      // Send message to each selected user
      const promises = Array.from(selectedUsers).map(async (userId) => {
        await supabase.from('chat_messages').insert({
          sender_id: user.id,
          receiver_id: userId,
          content: shareMessage,
          message_type: 'text',
        });
      });

      await Promise.all(promises);

      toast({
        title: 'Post shared!',
        description: `Shared with ${selectedUsers.size} ${selectedUsers.size === 1 ? 'person' : 'people'}`,
      });

      setShareDialogOpen(false);
      setSharingPost(null);
      setSelectedUsers(new Set());
    } catch (error: any) {
      toast({
        title: 'Error sharing post',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const toggleUserSelection = (userId: string) => {
    const newSelection = new Set(selectedUsers);
    if (newSelection.has(userId)) {
      newSelection.delete(userId);
    } else {
      newSelection.add(userId);
    }
    setSelectedUsers(newSelection);
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-background border-b sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <h1 
            className="text-2xl font-bold text-primary cursor-pointer hover:opacity-80 transition-opacity"
            onClick={() => setFilter('all')}
          >
            Chesite
          </h1>
          <div className="flex gap-2 items-center">
            <Button variant="ghost" size="icon" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </Button>
            <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button size="icon" variant="ghost">
                  <Plus className="h-5 w-5" />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Post</DialogTitle>
                </DialogHeader>
                <form onSubmit={handleCreatePost} className="space-y-4">
                  <Textarea
                    placeholder="What's on your mind?"
                    value={newPostContent}
                    onChange={(e) => setNewPostContent(e.target.value)}
                    className="resize-none"
                    rows={4}
                  />
                  
                  <div className="flex items-center gap-2">
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                      className="hidden"
                      id="dialog-image-upload"
                    />
                    <label htmlFor="dialog-image-upload">
                      <Button type="button" variant="outline" size="sm" asChild>
                        <span className="cursor-pointer">
                          <ImageIcon className="h-4 w-4 mr-2" />
                          {imageFile ? 'Change Image' : 'Add Image'}
                        </span>
                      </Button>
                    </label>
                    {imageFile && (
                      <p className="text-sm text-muted-foreground">
                        {imageFile.name}
                      </p>
                    )}
                  </div>
                  
                  <div className="flex items-center justify-between p-4 border rounded-md">
                    <Label htmlFor="anonymous-toggle">Post anonymously</Label>
                    <Switch
                      id="anonymous-toggle"
                      checked={isAnonymous}
                      onCheckedChange={setIsAnonymous}
                    />
                  </div>
                  
                  <div className="flex justify-end">
                    <Button type="submit" disabled={loading || (!newPostContent.trim() && !imageFile)}>
                      {loading ? 'Posting...' : 'Post'}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
            <Button variant="ghost" onClick={() => navigate(`/profile/${user?.id}`)}>
              <User className="w-4 h-4 mr-2" />
              Profile
            </Button>
          </div>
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
                variant={filter === 'all' ? 'default' : 'ghost'} 
                className="w-full justify-start"
                onClick={() => setFilter('all')}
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
                variant={filter === 'following' ? 'default' : 'ghost'} 
                className="w-full justify-start"
                onClick={() => setFilter('following')}
              >
                <Users className="w-4 h-4 mr-2" />
                Following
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
        <main className="flex-1 max-w-2xl mx-auto border-x">
          <div className="border-b p-4">
            <Tabs value={filter} onValueChange={(v) => setFilter(v as any)} className="w-full">
              <TabsList className="w-full grid grid-cols-4">
                <TabsTrigger value="all">All Posts</TabsTrigger>
                <TabsTrigger value="following">Following</TabsTrigger>
                <TabsTrigger value="recent">Recent</TabsTrigger>
                <TabsTrigger value="popular">Popular</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="divide-y">
            {posts.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-muted-foreground">
                  {filter === 'following' 
                    ? "No posts from people you follow yet. Try following some users or switch to 'All Posts'!"
                    : "No posts yet. Be the first to post!"}
                </p>
              </div>
            ) : (
              posts.map((post) => (
                <div key={post.id} className="p-6">
                  <div className="flex items-start gap-3 mb-4">
                    <Avatar 
                      className={post.is_anonymous ? '' : 'cursor-pointer'}
                      onClick={() => !post.is_anonymous && navigate(`/profile/${post.user_id}`)}
                    >
                      {post.is_anonymous ? (
                        <AvatarFallback>?</AvatarFallback>
                      ) : (
                        <>
                          <AvatarImage src={post.profiles.avatar_url || undefined} />
                          <AvatarFallback>
                            {post.profiles.first_name[0]}{post.profiles.last_name[0]}
                          </AvatarFallback>
                        </>
                      )}
                    </Avatar>
                    <div className="flex-1">
                      {post.is_anonymous ? (
                        <>
                          <p className="font-semibold text-muted-foreground">Anonymous</p>
                          <p className="text-sm text-muted-foreground">
                            {new Date(post.created_at).toLocaleDateString()}
                          </p>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center gap-2">
                            <p 
                              className="font-semibold cursor-pointer hover:underline"
                              onClick={() => navigate(`/profile/${post.user_id}`)}
                            >
                              {post.profiles.display_name}
                            </p>
                            {currentUserProfile?.email === 'animad080603@student.jenseneducation.se' && user?.id === post.user_id && (
                              <Crown className="h-4 w-4 text-primary" />
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            {new Date(post.created_at).toLocaleDateString()}
                          </p>
                        </>
                      )}
                    </div>
                    <div className="flex gap-1">
                      {user?.id !== post.user_id && (
                        <ReportDialog type="post" contentId={post.id} />
                      )}
                      {user?.id === post.user_id && (
                        <>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingPostId(post.id);
                              setEditPostContent(post.content);
                            }}
                          >
                            <Edit2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleDeletePost(post.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </>
                      )}
                      {isAdmin && user?.id !== post.user_id && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeletePost(post.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {editingPostId === post.id ? (
                    <div className="space-y-4 mb-4">
                      <Textarea
                        value={editPostContent}
                        onChange={(e) => setEditPostContent(e.target.value)}
                        className="resize-none"
                        rows={4}
                      />
                      <div className="flex items-center gap-2">
                        <Input
                          type="file"
                          accept="image/*"
                          onChange={(e) => setEditImageFile(e.target.files?.[0] || null)}
                          className="hidden"
                          id={`edit-image-${post.id}`}
                        />
                        <label htmlFor={`edit-image-${post.id}`}>
                          <Button type="button" variant="outline" size="sm" asChild>
                            <span className="cursor-pointer">
                              <ImageIcon className="h-4 w-4 mr-2" />
                              {editImageFile ? 'Change Image' : 'Update Image'}
                            </span>
                          </Button>
                        </label>
                        {editImageFile && (
                          <p className="text-sm text-muted-foreground">
                            {editImageFile.name}
                          </p>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => handleEditPost(post.id)}>
                          Save
                        </Button>
                        <Button 
                          size="sm" 
                          variant="outline" 
                          onClick={() => {
                            setEditingPostId(null);
                            setEditPostContent('');
                            setEditImageFile(null);
                          }}
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <p className="mb-4">{post.content}</p>

                      {post.image_url && (
                        <img
                          src={post.image_url}
                          alt="Post"
                          className="w-full rounded-lg mb-4 max-h-96 object-cover"
                        />
                      )}
                    </>
                  )}

                  <div className="flex items-center gap-4 pt-4 border-t">
                    <button
                      onClick={() => handleLike(post.id)}
                      className="flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors"
                    >
                      <Heart
                        className={`h-5 w-5 ${
                          likedPosts.has(post.id) ? 'fill-primary text-primary' : ''
                        }`}
                      />
                      <span>{post.likes_count}</span>
                    </button>

                    <button
                      onClick={() => {
                        if (selectedPost === post.id) {
                          setSelectedPost(null);
                        } else {
                          setSelectedPost(post.id);
                          fetchComments(post.id);
                        }
                      }}
                      className="flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors"
                    >
                      <MessageCircle className="h-5 w-5" />
                      <span>{post.comments_count}</span>
                    </button>

                    <button
                      onClick={() => handleSharePost(post)}
                      className="flex items-center gap-2 text-muted-foreground hover:text-primary transition-colors"
                    >
                      <Share2 className="h-5 w-5" />
                      <span>Share</span>
                    </button>
                  </div>

                  {selectedPost === post.id && (
                    <div className="mt-4 pt-4 border-t space-y-4">
                      {comments[post.id]?.map((comment) => (
                        <div key={comment.id} className="flex gap-3">
                          <Avatar 
                            className="h-8 w-8 cursor-pointer"
                            onClick={() => navigate(`/profile/${comment.user_id}`)}
                          >
                            <AvatarImage src={comment.profiles.avatar_url || undefined} />
                            <AvatarFallback className="text-xs">
                              {comment.profiles.first_name[0]}{comment.profiles.last_name[0]}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1">
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <p 
                                  className="text-sm font-semibold cursor-pointer hover:underline"
                                  onClick={() => navigate(`/profile/${comment.user_id}`)}
                                >
                                  {comment.profiles.display_name}
                                </p>
                                <p className="text-sm">{comment.content}</p>
                              </div>
                              <div className="flex gap-1">
                                {user?.id !== comment.user_id && (
                                  <ReportDialog type="comment" contentId={comment.id} />
                                )}
                                {(user?.id === comment.user_id || isAdmin) && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleDeleteComment(comment.id, post.id)}
                                  >
                                    <Trash2 className="h-3 w-3 text-destructive" />
                                  </Button>
                                )}
                              </div>
                            </div>
                            <button
                              onClick={() => handleLikeComment(comment.id, post.id)}
                              className="flex items-center gap-1 mt-1 text-xs text-muted-foreground hover:text-primary transition-colors"
                            >
                              <Heart
                                className={`h-3 w-3 ${
                                  likedComments.has(comment.id) ? 'fill-primary text-primary' : ''
                                }`}
                              />
                              <span>{comment.likes_count || 0}</span>
                            </button>
                          </div>
                        </div>
                      ))}

                      <div className="flex gap-2">
                        <Input
                          placeholder="Write a comment..."
                          value={newComment}
                          onChange={(e) => setNewComment(e.target.value)}
                          onKeyPress={(e) => {
                            if (e.key === 'Enter') {
                              handleComment(post.id);
                            }
                          }}
                        />
                        <Button
                          size="sm"
                          onClick={() => handleComment(post.id)}
                        >
                          <Send className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </main>

        {/* Share Dialog */}
        <Dialog open={shareDialogOpen} onOpenChange={setShareDialogOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Share Post</DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              {sharingPost && (
                <div className="p-3 bg-secondary rounded-lg">
                  <p className="text-sm line-clamp-3">{sharingPost.content}</p>
                </div>
              )}
              
              <div className="space-y-2">
                <p className="text-sm font-medium">Share with:</p>
                {followingUsers.length === 0 ? (
                  <p className="text-sm text-muted-foreground">You don't follow anyone yet.</p>
                ) : (
                  <div className="max-h-64 overflow-y-auto space-y-2">
                    {followingUsers.map((followedUser) => (
                      <div
                        key={followedUser.id}
                        onClick={() => toggleUserSelection(followedUser.id)}
                        className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors ${
                          selectedUsers.has(followedUser.id)
                            ? 'bg-primary/10 border border-primary'
                            : 'hover:bg-secondary'
                        }`}
                      >
                        <Avatar className="h-10 w-10">
                          <AvatarImage src={followedUser.avatar_url || undefined} />
                          <AvatarFallback>
                            {followedUser.first_name[0]}{followedUser.last_name[0]}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1">
                          <p className="font-medium">{followedUser.display_name}</p>
                          <p className="text-xs text-muted-foreground">
                            @{followedUser.display_name.toLowerCase()}
                          </p>
                        </div>
                        {selectedUsers.has(followedUser.id) && (
                          <div className="h-5 w-5 rounded-full bg-primary flex items-center justify-center">
                            <span className="text-primary-foreground text-xs">✓</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setShareDialogOpen(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleSendSharedPost}
                  disabled={selectedUsers.size === 0 || loading}
                  className="flex-1"
                >
                  {loading ? 'Sharing...' : `Share with ${selectedUsers.size}`}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Right Sidebar */}
        <aside className="hidden xl:block w-80 border-l min-h-screen sticky top-[73px] h-[calc(100vh-73px)] overflow-y-auto">
          <div className="p-6">
            <Card className="p-4">
              <h3 className="font-semibold mb-4">Suggested to Follow</h3>
              {suggestedUsers.length === 0 ? (
                <p className="text-sm text-muted-foreground">No suggestions at the moment</p>
              ) : (
                <div className="space-y-4">
                  {suggestedUsers.map((profile) => (
                    <div key={profile.id} className="flex items-start gap-3">
                      <Avatar 
                        className="h-10 w-10 cursor-pointer"
                        onClick={() => navigate(`/profile/${profile.id}`)}
                      >
                        <AvatarImage src={profile.avatar_url || undefined} />
                        <AvatarFallback>
                          {profile.first_name[0]}{profile.last_name[0]}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p 
                          className="font-semibold text-sm cursor-pointer hover:underline truncate"
                          onClick={() => navigate(`/profile/${profile.id}`)}
                        >
                          {profile.display_name}
                        </p>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {profile.sharedInterests.map((interest) => (
                            <span 
                              key={interest}
                              className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded-full"
                            >
                              {interest}
                            </span>
                          ))}
                        </div>
                        <Button 
                          size="sm" 
                          variant="outline"
                          className="mt-2 w-full"
                          onClick={() => handleFollowSuggested(profile.id)}
                        >
                          Follow
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </aside>
      </div>
    </div>
  );
};

export default Feed;
