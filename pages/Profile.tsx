import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Heart, MessageCircle, LogOut, ArrowLeft, Camera, Trash2, X, Lock, Unlock, Bell, Crown } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useToast } from '@/hooks/use-toast';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { INTERESTS } from '@/lib/constants';

interface Profile {
  id: string;
  display_name: string;
  first_name: string;
  last_name: string;
  bio: string | null;
  avatar_url: string | null;
  school: string;
  grade: string;
  interests: string[];
  email: string;
  relationship_status: string | null;
  gender: string | null;
  work: string | null;
  age: number | null;
  hobbies: string | null;
  favorite_subject: string | null;
  languages: string | null;
  instagram: string | null;
  clubs_activities: string | null;
  music_taste: string | null;
  looking_for: string | null;
  followers_count: number;
  following_count: number;
  is_private: boolean;
  highlights: Array<{type: 'text' | 'image', content: string, name?: string}>;
}

interface Post {
  id: string;
  content: string;
  image_url: string | null;
  likes_count: number;
  comments_count: number;
  created_at: string;
  user_id: string;
}

const Profile = () => {
  const { userId } = useParams<{ userId: string }>();
  const { user, loading: authLoading, signOut } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [likedPosts, setLikedPosts] = useState<Set<string>>(new Set());
  const [isEditing, setIsEditing] = useState(false);
  const [editedBio, setEditedBio] = useState('');
  const [editedDisplayName, setEditedDisplayName] = useState('');
  const [editedAge, setEditedAge] = useState<number | null>(null);
  const [editedGender, setEditedGender] = useState('');
  const [editedRelationship, setEditedRelationship] = useState('');
  const [editedWork, setEditedWork] = useState('');
  const [editedInterests, setEditedInterests] = useState<string[]>([]);
  const [editedHobbies, setEditedHobbies] = useState('');
  const [editedFavoriteSubject, setEditedFavoriteSubject] = useState('');
  const [editedLanguages, setEditedLanguages] = useState('');
  const [editedInstagram, setEditedInstagram] = useState('');
  const [editedClubs, setEditedClubs] = useState('');
  const [editedMusicTaste, setEditedMusicTaste] = useState('');
  const [editedLookingFor, setEditedLookingFor] = useState('');
  const [editedIsPrivate, setEditedIsPrivate] = useState(false);
  const [editedHighlights, setEditedHighlights] = useState<Array<{type: 'text' | 'image', content: string, name?: string}>>([]);
  const [highlightDialogOpen, setHighlightDialogOpen] = useState(false);
  const [selectedHighlight, setSelectedHighlight] = useState<{type: 'text' | 'image', content: string, name?: string, index: number} | null>(null);
  const [viewHighlightOpen, setViewHighlightOpen] = useState(false);
  const [viewingHighlight, setViewingHighlight] = useState<{type: 'text' | 'image', content: string, name?: string} | null>(null);
  const [newHighlight, setNewHighlight] = useState('');
  const [highlightImage, setHighlightImage] = useState<File | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followStatus, setFollowStatus] = useState<'none' | 'pending' | 'accepted'>('none');
  const [followLoading, setFollowLoading] = useState(false);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);

  const isOwnProfile = user?.id === userId;

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      navigate('/auth');
      return;
    }
    if (userId) {
      fetchProfile();
      fetchUserPosts();
      fetchLikes();
      checkFollowStatus();
      if (isOwnProfile) {
        fetchPendingRequests();
      }
      setupRealtimeSubscription();
    }
  }, [userId, user, authLoading, navigate]);

  const setupRealtimeSubscription = () => {
    const channel = supabase
      .channel('profile-follows')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'follows',
        },
        () => {
          fetchProfile();
          checkFollowStatus();
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
        },
        (payload) => {
          if (payload.new && (payload.new as any).id === userId) {
            fetchProfile();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'posts',
        },
        (payload) => {
          if (payload.new && (payload.new as any).user_id === userId) {
            fetchUserPosts();
          } else if (payload.old && (payload.old as any).user_id === userId) {
            fetchUserPosts();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const fetchProfile = async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error) {
      toast({
        title: 'Error loading profile',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      const highlights = Array.isArray(data.highlights) ? data.highlights as Array<{type: 'text' | 'image', content: string, name?: string}> : [];
      setProfile({...data, highlights});
      setEditedBio(data.bio || '');
      setEditedDisplayName(data.display_name || '');
      setEditedAge(data.age || null);
      setEditedGender(data.gender || '');
      setEditedRelationship(data.relationship_status || '');
      setEditedWork(data.work || '');
      setEditedInterests(data.interests || []);
      setEditedHobbies(data.hobbies || '');
      setEditedFavoriteSubject(data.favorite_subject || '');
      setEditedLanguages(data.languages || '');
      setEditedInstagram(data.instagram || '');
      setEditedClubs(data.clubs_activities || '');
      setEditedMusicTaste(data.music_taste || '');
      setEditedLookingFor(data.looking_for || '');
      setEditedIsPrivate(data.is_private || false);
      setEditedHighlights(highlights);
    }
  };

  const fetchPendingRequests = async () => {
    if (!user) return;

    const { data } = await supabase
      .from('follows')
      .select('id', { count: 'exact' })
      .eq('following_id', user.id)
      .eq('status', 'pending');

    if (data) {
      setPendingRequestCount(data.length);
    }
  };

  const checkFollowStatus = async () => {
    if (!user || !userId || user.id === userId) return;
    
    const { data } = await supabase
      .from('follows')
      .select('id, status')
      .eq('follower_id', user.id)
      .eq('following_id', userId)
      .maybeSingle();
    
    if (data) {
      setFollowStatus(data.status as 'pending' | 'accepted');
      setIsFollowing(data.status === 'accepted');
    } else {
      setFollowStatus('none');
      setIsFollowing(false);
    }
  };

  const handleFollow = async () => {
    if (!user || !userId || !profile) return;
    setFollowLoading(true);

    if (followStatus === 'accepted') {
      // Unfollow
      await supabase
        .from('follows')
        .delete()
        .eq('follower_id', user.id)
        .eq('following_id', userId);
    } else if (followStatus === 'pending') {
      // Cancel pending request
      await supabase
        .from('follows')
        .delete()
        .eq('follower_id', user.id)
        .eq('following_id', userId);
    } else {
      // Follow or request to follow
      const status = profile.is_private ? 'pending' : 'accepted';
      await supabase
        .from('follows')
        .insert({
          follower_id: user.id,
          following_id: userId,
          status,
        });

      if (profile.is_private) {
        toast({
          title: 'Follow request sent',
          description: 'Waiting for approval',
        });
      }
    }

    await checkFollowStatus();
    await fetchProfile();
    setFollowLoading(false);
  };

  const fetchUserPosts = async () => {
    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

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

  const handleLike = async (postId: string) => {
    if (!user) return;

    const isLiked = likedPosts.has(postId);

    if (isLiked) {
      await supabase
        .from('likes')
        .delete()
        .eq('post_id', postId)
        .eq('user_id', user.id);
    } else {
      await supabase.from('likes').insert({
        post_id: postId,
        user_id: user.id,
      });
    }
    
    fetchLikes();
    fetchUserPosts();
  };

  const handleDeletePost = async (postId: string) => {
    const { error } = await supabase
      .from('posts')
      .delete()
      .eq('id', postId);

    if (error) {
      toast({
        title: 'Error deleting post',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      toast({
        title: 'Post deleted',
      });
      fetchUserPosts();
    }
  };

  const handleUpdateProfile = async () => {
    if (!user) return;
    setLoading(true);

    let avatarUrl = profile?.avatar_url;

    if (avatarFile) {
      const fileExt = avatarFile.name.split('.').pop();
      const fileName = `${user.id}/avatar.${fileExt}`;
      
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(fileName, avatarFile, { upsert: true });

      if (uploadError) {
        toast({
          title: 'Error uploading avatar',
          description: uploadError.message,
          variant: 'destructive',
        });
        setLoading(false);
        return;
      }

      // Add timestamp to force cache refresh
      const { data } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);
      
      avatarUrl = `${data.publicUrl}?t=${Date.now()}`;
    }

    const { error } = await supabase
      .from('profiles')
      .update({
        bio: editedBio,
        display_name: editedDisplayName,
        avatar_url: avatarUrl,
        age: editedAge,
        gender: editedGender,
        relationship_status: editedRelationship,
        work: editedWork,
        interests: editedInterests,
        hobbies: editedHobbies,
        favorite_subject: editedFavoriteSubject,
        languages: editedLanguages,
        instagram: editedInstagram,
        clubs_activities: editedClubs,
        music_taste: editedMusicTaste,
        looking_for: editedLookingFor,
        is_private: editedIsPrivate,
        highlights: editedHighlights,
      })
      .eq('id', user.id);

    if (error) {
      toast({
        title: 'Error updating profile',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      // Update local state immediately with new avatar
      if (avatarUrl && profile) {
        setProfile({
          ...profile,
          avatar_url: avatarUrl,
          bio: editedBio,
          display_name: editedDisplayName,
          age: editedAge,
          gender: editedGender,
          relationship_status: editedRelationship,
          work: editedWork,
          interests: editedInterests,
          hobbies: editedHobbies,
          favorite_subject: editedFavoriteSubject,
          languages: editedLanguages,
          instagram: editedInstagram,
          clubs_activities: editedClubs,
          music_taste: editedMusicTaste,
          looking_for: editedLookingFor,
          is_private: editedIsPrivate,
          highlights: editedHighlights,
        });
      }
      
      toast({
        title: 'Profile updated!',
      });
      setIsEditing(false);
      setAvatarFile(null);
    }

    setLoading(false);
  };

  const handleLogout = async () => {
    await signOut();
    navigate('/auth');
  };

  if (!profile) {
    return <div className="min-h-screen bg-secondary flex items-center justify-center">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-secondary">
      {/* Header */}
      <header className="bg-background border-b sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => navigate('/feed')}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <h1 
              className="text-2xl font-bold text-primary cursor-pointer hover:opacity-80 transition-opacity"
              onClick={() => navigate('/feed')}
            >
              Chesite
            </h1>
          </div>
          <div className="flex gap-2">
            {isOwnProfile && pendingRequestCount > 0 && (
              <Button variant="ghost" onClick={() => navigate('/requests')} className="relative">
                <Bell className="h-5 w-5" />
                <span className="absolute -top-1 -right-1 bg-primary text-primary-foreground text-xs rounded-full h-5 w-5 flex items-center justify-center">
                  {pendingRequestCount}
                </span>
              </Button>
            )}
            <Button variant="ghost" onClick={() => navigate('/chat')}>
              Chat
            </Button>
            <Button variant="ghost" onClick={() => navigate(`/profile/${user?.id}`)}>
              Profile
            </Button>
            <Button variant="ghost" onClick={handleLogout}>
              <LogOut className="h-5 w-5 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-4 py-8 max-w-2xl">
        {/* Profile Card */}
        <Card className="p-6 mb-6">
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-4">
              <Avatar className="h-32 w-32">
                <AvatarImage src={profile.avatar_url || undefined} />
                <AvatarFallback className="text-3xl">
                  {profile.first_name[0]}{profile.last_name[0]}
                </AvatarFallback>
              </Avatar>
              {isOwnProfile && isEditing && (
                <label className="absolute bottom-0 right-0 bg-primary text-primary-foreground rounded-full p-2 cursor-pointer hover:bg-primary/90">
                  <Camera className="h-4 w-4" />
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => setAvatarFile(e.target.files?.[0] || null)}
                  />
                </label>
              )}
            </div>

            {isEditing ? (
              <div className="w-full space-y-4">
                <div>
                  <Label htmlFor="displayName">Display Name</Label>
                  <Input
                    id="displayName"
                    value={editedDisplayName}
                    onChange={(e) => setEditedDisplayName(e.target.value)}
                  />
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="age">Age</Label>
                    <Input
                      id="age"
                      type="number"
                      value={editedAge || ''}
                      onChange={(e) => setEditedAge(e.target.value ? parseInt(e.target.value) : null)}
                      placeholder="Your age"
                    />
                  </div>

                  <div>
                    <Label htmlFor="gender">Gender</Label>
                    <Select value={editedGender} onValueChange={setEditedGender}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Man">Man</SelectItem>
                        <SelectItem value="Woman">Woman</SelectItem>
                        <SelectItem value="Non-binary">Non-binary</SelectItem>
                        <SelectItem value="Prefer not to say">Prefer not to say</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="relationship">Relationship</Label>
                    <Select value={editedRelationship} onValueChange={setEditedRelationship}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Single">Single</SelectItem>
                        <SelectItem value="In a relationship">In a relationship</SelectItem>
                        <SelectItem value="Prefer not to say">Prefer not to say</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="lookingFor">Looking For</Label>
                    <Select value={editedLookingFor} onValueChange={setEditedLookingFor}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Friends">Friends</SelectItem>
                        <SelectItem value="Study buddies">Study buddies</SelectItem>
                        <SelectItem value="Project partners">Project partners</SelectItem>
                        <SelectItem value="Just browsing">Just browsing</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="work">Work</Label>
                    <Input
                      id="work"
                      value={editedWork}
                      onChange={(e) => setEditedWork(e.target.value)}
                      placeholder="Part-time job"
                    />
                  </div>

                  <div>
                    <Label htmlFor="favoriteSubject">Favorite Subject</Label>
                    <Input
                      id="favoriteSubject"
                      value={editedFavoriteSubject}
                      onChange={(e) => setEditedFavoriteSubject(e.target.value)}
                      placeholder="e.g., Math, Art..."
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="languages">Languages</Label>
                    <Input
                      id="languages"
                      value={editedLanguages}
                      onChange={(e) => setEditedLanguages(e.target.value)}
                      placeholder="e.g., Swedish, English"
                    />
                  </div>

                  <div>
                    <Label htmlFor="instagram">Instagram</Label>
                    <Input
                      id="instagram"
                      value={editedInstagram}
                      onChange={(e) => setEditedInstagram(e.target.value)}
                      placeholder="@username"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="hobbies">Hobbies</Label>
                    <Input
                      id="hobbies"
                      value={editedHobbies}
                      onChange={(e) => setEditedHobbies(e.target.value)}
                      placeholder="e.g., Gaming, Reading"
                    />
                  </div>

                  <div>
                    <Label htmlFor="musicTaste">Music Taste</Label>
                    <Input
                      id="musicTaste"
                      value={editedMusicTaste}
                      onChange={(e) => setEditedMusicTaste(e.target.value)}
                      placeholder="Favorite genre/artist"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="clubs">Clubs & Activities</Label>
                  <Input
                    id="clubs"
                    value={editedClubs}
                    onChange={(e) => setEditedClubs(e.target.value)}
                    placeholder="e.g., Debate club, Football team"
                  />
                </div>

                <div>
                  <Label>Interests</Label>
                  <div className="border rounded-md p-3 space-y-2">
                    <div className="flex flex-wrap gap-2 mb-2">
                      {editedInterests.map((interest) => (
                        <span key={interest} className="bg-primary/10 text-primary px-2 py-1 rounded-full text-xs flex items-center gap-1">
                          {interest}
                          <button
                            onClick={() => setEditedInterests(editedInterests.filter(i => i !== interest))}
                            className="hover:text-destructive"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <Select
                      value=""
                      onValueChange={(value) => {
                        if (!editedInterests.includes(value)) {
                          setEditedInterests([...editedInterests, value]);
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Add an interest" />
                      </SelectTrigger>
                      <SelectContent>
                        {INTERESTS.filter(i => !editedInterests.includes(i)).map((interest) => (
                          <SelectItem key={interest} value={interest}>
                            {interest}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                
                   <div>
                   <Label>Highlights</Label>
                   <div className="border rounded-md p-3 space-y-2">
                     <div className="flex flex-wrap gap-3 mb-2">
                       {editedHighlights.map((highlight, index) => (
                         <div key={index} className="flex flex-col items-center">
                           {highlight.type === 'image' ? (
                             <div className="relative group">
                               <img 
                                 src={highlight.content} 
                                 alt={highlight.name || "Highlight"} 
                                 className="h-16 w-16 object-cover rounded-full border-2 border-accent cursor-pointer hover:opacity-80 transition-opacity"
                                 onClick={() => {
                                   setSelectedHighlight({...highlight, index});
                                   setHighlightDialogOpen(true);
                                 }}
                               />
                               <button
                                 onClick={() => setEditedHighlights(editedHighlights.filter((_, i) => i !== index))}
                                 className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                               >
                                 <X className="h-3 w-3" />
                               </button>
                               {highlight.name && (
                                 <span className="mt-1 text-xs text-muted-foreground text-center line-clamp-1 max-w-[64px]">
                                   {highlight.name}
                                 </span>
                               )}
                             </div>
                           ) : (
                             <span className="bg-accent/50 text-accent-foreground px-3 py-1 rounded-full text-xs border border-accent flex items-center gap-1">
                               {highlight.content}
                               <button
                                 onClick={() => setEditedHighlights(editedHighlights.filter((_, i) => i !== index))}
                                 className="hover:text-destructive"
                               >
                                 <X className="h-3 w-3" />
                               </button>
                             </span>
                           )}
                         </div>
                       ))}
                     </div>
                     <div className="space-y-2">
                       <div className="flex gap-2">
                         <Input
                           value={newHighlight}
                           onChange={(e) => setNewHighlight(e.target.value)}
                           placeholder="Add text highlight..."
                           onKeyPress={(e) => {
                             if (e.key === 'Enter' && newHighlight.trim()) {
                               e.preventDefault();
                               setEditedHighlights([...editedHighlights, {type: 'text', content: newHighlight.trim()}]);
                               setNewHighlight('');
                             }
                           }}
                         />
                         <Button
                           type="button"
                           size="sm"
                           onClick={() => {
                             if (newHighlight.trim()) {
                               setEditedHighlights([...editedHighlights, {type: 'text', content: newHighlight.trim()}]);
                               setNewHighlight('');
                             }
                           }}
                         >
                           Add Text
                         </Button>
                       </div>
                       <div className="flex gap-2">
                         <Input
                           type="file"
                           accept="image/*"
                           onChange={async (e) => {
                             const file = e.target.files?.[0];
                             if (!file || !user) return;
                             
                             const fileExt = file.name.split('.').pop();
                             const fileName = `${user.id}/highlights/${Date.now()}.${fileExt}`;
                             const { error: uploadError } = await supabase.storage
                               .from('avatars')
                               .upload(fileName, file);
                             
                             if (uploadError) {
                               toast({
                                 title: 'Error uploading image',
                                 description: uploadError.message,
                                 variant: 'destructive',
                               });
                               return;
                             }
                             
                              const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
                              setEditedHighlights([...editedHighlights, {type: 'image', content: data.publicUrl, name: ''}]);
                              e.target.value = '';
                           }}
                           className="hidden"
                           id="highlight-image-upload"
                         />
                         <label htmlFor="highlight-image-upload" className="flex-1">
                           <Button
                             type="button"
                             size="sm"
                             variant="outline"
                             className="w-full"
                             asChild
                           >
                             <span className="cursor-pointer">Add Image</span>
                           </Button>
                         </label>
                       </div>
                     </div>
                   </div>
                 </div>
                
                <div>
                  <Label htmlFor="bio">Bio</Label>
                  <Textarea
                    id="bio"
                    value={editedBio}
                    onChange={(e) => setEditedBio(e.target.value)}
                    rows={3}
                    placeholder="Tell us about yourself..."
                  />
                </div>
                
                <div className="flex items-center justify-between p-4 border rounded-md">
                  <div className="space-y-0.5">
                    <Label htmlFor="private-toggle" className="text-base">
                      Private Account
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      {editedIsPrivate ? (
                        <span className="flex items-center gap-1">
                          <Lock className="h-3 w-3" />
                          Only approved followers can see your posts
                        </span>
                      ) : (
                        <span className="flex items-center gap-1">
                          <Unlock className="h-3 w-3" />
                          Anyone can see your posts
                        </span>
                      )}
                    </p>
                  </div>
                  <Switch
                    id="private-toggle"
                    checked={editedIsPrivate}
                    onCheckedChange={setEditedIsPrivate}
                  />
                </div>
                
                <div className="flex gap-2">
                  <Button onClick={handleUpdateProfile} disabled={loading} className="flex-1">
                    {loading ? 'Saving...' : 'Save Changes'}
                  </Button>
                  <Button variant="outline" onClick={() => setIsEditing(false)} className="flex-1">
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-center gap-2 mb-2">
                  <h2 className="text-2xl font-bold">{profile.display_name}</h2>
                  {profile.email === 'animad080603@student.jenseneducation.se' && (
                    <Crown className="h-5 w-5 text-primary" />
                  )}
                </div>
                <p className="text-muted-foreground mb-2">
                  {profile.first_name} {profile.last_name}
                </p>
                
                {profile.bio && (
                  <p className="text-sm mb-4 italic">{profile.bio}</p>
                )}
                
                <div className="flex gap-6 justify-center mb-4">
                  <button 
                    onClick={() => navigate(`/followers/${profile.id}`)}
                    className="text-center hover:bg-muted/50 px-4 py-2 rounded-lg transition-colors"
                  >
                    <p className="font-bold text-lg">{profile.followers_count || 0}</p>
                    <p className="text-sm text-muted-foreground">Followers</p>
                  </button>
                  <button 
                    onClick={() => navigate(`/following/${profile.id}`)}
                    className="text-center hover:bg-muted/50 px-4 py-2 rounded-lg transition-colors"
                  >
                    <p className="font-bold text-lg">{profile.following_count || 0}</p>
                    <p className="text-sm text-muted-foreground">Following</p>
                  </button>
                </div>

                {!isOwnProfile && (
                  <div className="flex gap-2 w-full mb-4">
                    <Button 
                      onClick={handleFollow} 
                      disabled={followLoading}
                      variant={followStatus === 'accepted' ? "outline" : "default"}
                      className="flex-1"
                    >
                      {followLoading ? 'Loading...' : 
                       followStatus === 'pending' ? 'Requested' :
                       followStatus === 'accepted' ? 'Following' : 'Follow'}
                    </Button>
                    <Button 
                      onClick={() => navigate('/messages', { state: { selectedUserId: profile.id } })}
                      variant="outline"
                      className="flex-1"
                    >
                      Message
                    </Button>
                  </div>
                )}
                
                <div className="w-full text-left grid grid-cols-2 gap-x-4 gap-y-2 mb-4">
                  {profile.age && (
                    <div className="text-sm">
                      <span className="font-semibold">Age:</span>{' '}
                      <span className="text-muted-foreground">{profile.age}</span>
                    </div>
                  )}
                  {profile.gender && (
                    <div className="text-sm">
                      <span className="font-semibold">Gender:</span>{' '}
                      <span className="text-muted-foreground">{profile.gender}</span>
                    </div>
                  )}
                  {profile.relationship_status && (
                    <div className="text-sm">
                      <span className="font-semibold">Relationship:</span>{' '}
                      <span className="text-muted-foreground">{profile.relationship_status}</span>
                    </div>
                  )}
                  {profile.looking_for && (
                    <div className="text-sm">
                      <span className="font-semibold">Looking for:</span>{' '}
                      <span className="text-muted-foreground">{profile.looking_for}</span>
                    </div>
                  )}
                  {profile.work && (
                    <div className="text-sm">
                      <span className="font-semibold">Work:</span>{' '}
                      <span className="text-muted-foreground">{profile.work}</span>
                    </div>
                  )}
                  {profile.favorite_subject && (
                    <div className="text-sm">
                      <span className="font-semibold">Favorite Subject:</span>{' '}
                      <span className="text-muted-foreground">{profile.favorite_subject}</span>
                    </div>
                  )}
                  <div className="text-sm">
                    <span className="font-semibold">School:</span>{' '}
                    <span className="text-muted-foreground">{profile.school}</span>
                  </div>
                  <div className="text-sm">
                    <span className="font-semibold">Grade:</span>{' '}
                    <span className="text-muted-foreground">{profile.grade}</span>
                  </div>
                  {profile.languages && (
                    <div className="text-sm">
                      <span className="font-semibold">Languages:</span>{' '}
                      <span className="text-muted-foreground">{profile.languages}</span>
                    </div>
                  )}
                  {profile.hobbies && (
                    <div className="text-sm">
                      <span className="font-semibold">Hobbies:</span>{' '}
                      <span className="text-muted-foreground">{profile.hobbies}</span>
                    </div>
                  )}
                  {profile.music_taste && (
                    <div className="text-sm">
                      <span className="font-semibold">Music:</span>{' '}
                      <span className="text-muted-foreground">{profile.music_taste}</span>
                    </div>
                  )}
                  {profile.clubs_activities && (
                    <div className="text-sm col-span-2">
                      <span className="font-semibold">Clubs & Activities:</span>{' '}
                      <span className="text-muted-foreground">{profile.clubs_activities}</span>
                    </div>
                  )}
                  {profile.instagram && (
                    <div className="text-sm col-span-2">
                      <span className="font-semibold">Instagram:</span>{' '}
                      <a 
                        href={`https://instagram.com/${profile.instagram.replace('@', '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        {profile.instagram}
                      </a>
                    </div>
                  )}
                  {profile.interests && profile.interests.length > 0 && (
                    <div className="text-sm col-span-2">
                      <span className="font-semibold">Interests:</span>
                      <div className="flex flex-wrap gap-2 mt-1">
                        {profile.interests.map((interest) => (
                          <span key={interest} className="bg-primary/10 text-primary px-2 py-1 rounded-full text-xs">
                            {interest}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {profile.highlights && profile.highlights.length > 0 && (
                    <div className="text-sm col-span-2">
                      <span className="font-semibold">Highlights:</span>
                      <div className="flex flex-wrap gap-3 mt-2">
                        {profile.highlights.map((highlight, index) => (
                          <div key={index} className="flex flex-col items-center">
                            {highlight.type === 'image' ? (
                              <div>
                                <img 
                                  src={highlight.content} 
                                  alt={highlight.name || "Highlight"} 
                                  className="h-16 w-16 object-cover rounded-full border-2 border-accent cursor-pointer hover:opacity-80 transition-opacity"
                                  onClick={() => {
                                    setViewingHighlight(highlight);
                                    setViewHighlightOpen(true);
                                  }}
                                />
                                {highlight.name && (
                                  <span className="mt-1 text-xs text-muted-foreground text-center line-clamp-1 max-w-[64px]">
                                    {highlight.name}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="bg-accent/50 text-accent-foreground px-3 py-1 rounded-full text-xs border border-accent">
                                {highlight.content}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                
                {isOwnProfile && (
                  <Button onClick={() => setIsEditing(true)} variant="outline">
                    Edit Profile
                  </Button>
                )}
              </>
            )}
          </div>
        </Card>

        {/* Posts */}
        <div className="space-y-6">
          <h3 className="text-xl font-semibold">Posts ({posts.length})</h3>
          {posts.length === 0 ? (
            <Card className="p-8 text-center text-muted-foreground">
              No posts yet
            </Card>
          ) : (
            posts.map((post) => (
              <Card key={post.id} className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-start gap-3">
                    <Avatar>
                      <AvatarImage src={profile.avatar_url || undefined} />
                      <AvatarFallback>
                        {profile.first_name[0]}{profile.last_name[0]}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="font-semibold">{profile.display_name}</p>
                      <p className="text-sm text-muted-foreground">
                        {new Date(post.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  {isOwnProfile && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeletePost(post.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  )}
                </div>

                <p className="mb-4">{post.content}</p>

                {post.image_url && (
                  <img
                    src={post.image_url}
                    alt="Post"
                    className="w-full rounded-lg mb-4 max-h-96 object-cover"
                  />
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

                  <div className="flex items-center gap-2 text-muted-foreground">
                    <MessageCircle className="h-5 w-5" />
                    <span>{post.comments_count}</span>
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>

      {/* Instagram-style Highlight Modal for Editing */}
      {selectedHighlight && (
        <Dialog open={highlightDialogOpen} onOpenChange={setHighlightDialogOpen}>
          <DialogContent className="max-w-md sm:max-w-lg bg-card/95 backdrop-blur border border-border rounded-2xl p-0 overflow-hidden">
            <DialogHeader className="p-4 pb-2">
              <DialogTitle className="text-sm">{selectedHighlight.name || 'Highlight'}</DialogTitle>
            </DialogHeader>
            <div className="p-4 pt-2">
              <img 
                src={selectedHighlight.content} 
                alt={selectedHighlight.name || "Highlight"} 
                className="w-full h-auto rounded-xl" 
              />
              {isOwnProfile && isEditing && (
                <div className="mt-3">
                  <Input
                    value={selectedHighlight.name || ''}
                    onChange={(e) => {
                      const newName = e.target.value;
                      const updatedHighlights = [...editedHighlights];
                      updatedHighlights[selectedHighlight.index] = {
                        ...updatedHighlights[selectedHighlight.index],
                        name: newName
                      };
                      setEditedHighlights(updatedHighlights);
                      setSelectedHighlight({...selectedHighlight, name: newName});
                    }}
                    placeholder="Name this highlight"
                  />
                </div>
              )}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Instagram-style Highlight Modal for Viewing */}
      {viewingHighlight && (
        <Dialog open={viewHighlightOpen} onOpenChange={setViewHighlightOpen}>
          <DialogContent className="max-w-md sm:max-w-lg bg-card/95 backdrop-blur border border-border rounded-2xl p-0 overflow-hidden">
            <DialogHeader className="p-4 pb-2">
              <DialogTitle className="text-sm">{viewingHighlight.name || 'Highlight'}</DialogTitle>
            </DialogHeader>
            <div className="p-4 pt-2">
              <img 
                src={viewingHighlight.content} 
                alt={viewingHighlight.name || "Highlight"} 
                className="w-full h-auto rounded-xl" 
              />
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};

export default Profile;
