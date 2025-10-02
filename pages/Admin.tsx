import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useAdmin } from '@/hooks/useAdmin';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Shield, Trash2, Check, ArrowLeft, Ban, UserX } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

interface Report {
  id: string;
  reporter_id: string;
  reported_type: 'post' | 'comment';
  reported_id: string;
  reason: string;
  status: string;
  created_at: string;
  post?: any;
  comment?: any;
}

interface UserBan {
  id: string;
  user_id: string;
  reason: string;
  banned_until: string | null;
  is_active: boolean;
  created_at: string;
  profiles?: any;
}

const Admin = () => {
  const { user, loading: authLoading } = useAuth();
  const { isAdmin, loading: adminLoading } = useAdmin();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [reports, setReports] = useState<Report[]>([]);
  const [myReports, setMyReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [bans, setBans] = useState<UserBan[]>([]);
  const [banUserId, setBanUserId] = useState('');
  const [banReason, setBanReason] = useState('');
  const [banDuration, setBanDuration] = useState('permanent');
  const [customDays, setCustomDays] = useState('7');

  useEffect(() => {
    if (authLoading || adminLoading) return;
    
    if (!user) {
      navigate('/auth');
      return;
    }

    // Only check admin status after loading is complete
    if (!adminLoading && isAdmin === false) {
      toast({
        title: 'Access Denied',
        description: 'You do not have admin privileges',
        variant: 'destructive',
      });
      navigate('/feed');
      return;
    }

    // Only fetch data if user is confirmed admin
    if (isAdmin === true) {
      fetchReports();
      fetchMyReports();
      fetchBans();
    }
  }, [user, isAdmin, authLoading, adminLoading]);

  const fetchReports = async () => {
    setLoading(true);
    const { data: reportsData } = await supabase
      .from('reports')
      .select('*')
      .order('created_at', { ascending: false });

    if (reportsData) {
      // Fetch associated posts and comments
      const enrichedReports = await Promise.all(
        reportsData.map(async (report) => {
          if (report.reported_type === 'post') {
            const { data: post } = await supabase
              .from('posts')
              .select(`*, profiles(*)`)
              .eq('id', report.reported_id)
              .single();
            return { ...report, reported_type: 'post' as const, post };
          } else {
            const { data: comment } = await supabase
              .from('comments')
              .select(`*, profiles(*)`)
              .eq('id', report.reported_id)
              .single();
            return { ...report, reported_type: 'comment' as const, comment };
          }
        })
      );
      setReports(enrichedReports);
    }
    setLoading(false);
  };

  const fetchMyReports = async () => {
    if (!user) return;
    
    const { data: myReportsData } = await supabase
      .from('reports')
      .select('*')
      .eq('reporter_id', user.id)
      .order('created_at', { ascending: false });

    if (myReportsData) {
      const enrichedReports = await Promise.all(
        myReportsData.map(async (report) => {
          if (report.reported_type === 'post') {
            const { data: post } = await supabase
              .from('posts')
              .select(`*, profiles(*)`)
              .eq('id', report.reported_id)
              .single();
            return { ...report, reported_type: 'post' as const, post };
          } else {
            const { data: comment } = await supabase
              .from('comments')
              .select(`*, profiles(*)`)
              .eq('id', report.reported_id)
              .single();
            return { ...report, reported_type: 'comment' as const, comment };
          }
        })
      );
      setMyReports(enrichedReports);
    }
  };

  const handleDeleteContent = async (reportId: string, type: 'post' | 'comment', contentId: string) => {
    const table = type === 'post' ? 'posts' : 'comments';
    const { error } = await supabase
      .from(table)
      .delete()
      .eq('id', contentId);

    if (error) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      // Mark report as resolved
      await supabase
        .from('reports')
        .update({ 
          status: 'resolved', 
          reviewed_by: user?.id,
          reviewed_at: new Date().toISOString()
        })
        .eq('id', reportId);

      toast({
        title: 'Content deleted',
        description: `${type} has been removed`,
      });
      fetchReports();
    }
  };

  const handleMarkReviewed = async (reportId: string) => {
    const { error } = await supabase
      .from('reports')
      .update({ 
        status: 'reviewed',
        reviewed_by: user?.id,
        reviewed_at: new Date().toISOString()
      })
      .eq('id', reportId);

    if (error) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      toast({
        title: 'Report reviewed',
      });
      fetchReports();
    }
  };

  const fetchBans = async () => {
    const { data } = await supabase
      .from('user_bans')
      .select(`
        *,
        profiles:user_id (id, display_name, email)
      `)
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (data) {
      setBans(data);
    }
  };

  const handleBanUser = async () => {
    if (!banUserId.trim() || !banReason.trim()) {
      toast({
        title: 'Error',
        description: 'Please fill in all fields',
        variant: 'destructive',
      });
      return;
    }

    // Get user by email
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', banUserId)
      .single();

    if (!profiles) {
      toast({
        title: 'Error',
        description: 'User not found',
        variant: 'destructive',
      });
      return;
    }

    let bannedUntil = null;
    if (banDuration !== 'permanent') {
      const days = parseInt(banDuration === 'custom' ? customDays : banDuration);
      bannedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    }

    const { error } = await supabase
      .from('user_bans')
      .insert({
        user_id: profiles.id,
        banned_by: user!.id,
        reason: banReason,
        banned_until: bannedUntil,
        is_active: true,
      });

    if (error) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      toast({
        title: 'User banned',
        description: 'The user has been banned successfully',
      });
      setBanUserId('');
      setBanReason('');
      setBanDuration('permanent');
      fetchBans();
    }
  };

  const handleUnbanUser = async (banId: string) => {
    const { error } = await supabase
      .from('user_bans')
      .update({ is_active: false })
      .eq('id', banId);

    if (error) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      toast({
        title: 'User unbanned',
        description: 'The user can now access the platform',
      });
      fetchBans();
    }
  };

  if (authLoading || adminLoading || loading) {
    return <div className="min-h-screen bg-background flex items-center justify-center">Loading...</div>;
  }

  const pendingReports = reports.filter(r => r.status === 'pending');
  const reviewedReports = reports.filter(r => r.status === 'reviewed');
  const resolvedReports = reports.filter(r => r.status === 'resolved');

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-background border-b sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate('/feed')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <Shield className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>
        </div>
      </header>

      <div className="container mx-auto p-6 max-w-4xl">
        <Tabs defaultValue="pending" className="w-full">
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="pending">
              Pending ({pendingReports.length})
            </TabsTrigger>
            <TabsTrigger value="reviewed">
              Reviewed ({reviewedReports.length})
            </TabsTrigger>
            <TabsTrigger value="resolved">
              Resolved ({resolvedReports.length})
            </TabsTrigger>
            <TabsTrigger value="myreports">
              My Reports ({myReports.length})
            </TabsTrigger>
            <TabsTrigger value="bans">
              Bans ({bans.length})
            </TabsTrigger>
          </TabsList>

          {['pending', 'reviewed', 'resolved'].map(status => (
            <TabsContent key={status} value={status} className="mt-4">
              {reports.filter(r => r.status === status).length === 0 ? (
                <Card className="p-6">
                  <p className="text-center text-muted-foreground">No {status} reports</p>
                </Card>
              ) : (
                <div className="space-y-4">
                  {reports.filter(r => r.status === status).map((report) => (
                    <Card key={report.id} className="p-6">
                      <div className="flex items-start justify-between mb-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <Badge>{report.reported_type}</Badge>
                            <Badge variant="outline">{report.status}</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            Reported: {new Date(report.created_at).toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="mb-4">
                        <p className="font-semibold text-sm text-muted-foreground mb-1">Reason:</p>
                        <p className="text-sm bg-muted/50 p-3 rounded">{report.reason}</p>
                      </div>

                      {report.post && (
                        <div className="border border-border rounded-lg p-4 mb-4 bg-card">
                          <div className="flex items-start gap-3 mb-3">
                            <Avatar className="h-8 w-8">
                              <AvatarImage src={report.post.profiles?.avatar_url} />
                              <AvatarFallback>
                                {report.post.profiles?.display_name?.charAt(0) || 'U'}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1">
                              <p className="font-semibold text-sm">
                                {report.post.profiles?.display_name || 'Unknown User'}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {new Date(report.post.created_at).toLocaleString()}
                              </p>
                            </div>
                          </div>
                          <p className="text-sm mb-2 whitespace-pre-wrap">{report.post.content}</p>
                          {report.post.image_url && (
                            <img 
                              src={report.post.image_url} 
                              alt="Post content" 
                              className="rounded max-h-64 w-auto cursor-pointer hover:opacity-90 transition-opacity"
                              onClick={() => window.open(report.post.image_url, '_blank')}
                            />
                          )}
                          <div className="flex gap-4 mt-3 text-xs text-muted-foreground">
                            <span>{report.post.likes_count || 0} likes</span>
                            <span>{report.post.comments_count || 0} comments</span>
                          </div>
                        </div>
                      )}

                      {report.comment && (
                        <div className="border border-border rounded-lg p-4 mb-4 bg-card">
                          <div className="flex items-start gap-3 mb-2">
                            <Avatar className="h-8 w-8">
                              <AvatarImage src={report.comment.profiles?.avatar_url} />
                              <AvatarFallback>
                                {report.comment.profiles?.display_name?.charAt(0) || 'U'}
                              </AvatarFallback>
                            </Avatar>
                            <div className="flex-1">
                              <p className="font-semibold text-sm">
                                {report.comment.profiles?.display_name || 'Unknown User'}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {new Date(report.comment.created_at).toLocaleString()}
                              </p>
                            </div>
                          </div>
                          <p className="text-sm whitespace-pre-wrap bg-muted/50 p-3 rounded">{report.comment.content}</p>
                        </div>
                      )}

                      <div className="flex gap-2 flex-wrap">
                        {report.status === 'pending' && (
                          <>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => handleDeleteContent(
                                report.id,
                                report.reported_type,
                                report.reported_id
                              )}
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete Content
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleMarkReviewed(report.id)}
                            >
                              <Check className="h-4 w-4 mr-2" />
                              Mark as Reviewed (No Action)
                            </Button>
                          </>
                        )}
                        {report.status !== 'pending' && (
                          <Badge variant="secondary" className="text-xs">
                            {report.status === 'reviewed' ? 'No action taken' : 'Content deleted'}
                          </Badge>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </TabsContent>
          ))}

          <TabsContent value="myreports" className="mt-4">
            {myReports.length === 0 ? (
              <Card className="p-6">
                <p className="text-center text-muted-foreground">You haven't made any reports</p>
              </Card>
            ) : (
              <div className="space-y-4">
                {myReports.map((report) => (
                  <Card key={report.id} className="p-6">
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <Badge>{report.reported_type}</Badge>
                          <Badge variant={
                            report.status === 'pending' ? 'default' : 
                            report.status === 'reviewed' ? 'secondary' : 'outline'
                          }>
                            {report.status}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">
                          Reported: {new Date(report.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    <div className="mb-4">
                      <p className="font-semibold text-sm text-muted-foreground mb-1">Reason:</p>
                      <p className="text-sm bg-muted/50 p-3 rounded">{report.reason}</p>
                    </div>

                    {report.post && (
                      <div className="border border-border rounded-lg p-4 mb-4 bg-card">
                        <div className="flex items-start gap-3 mb-3">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={report.post.profiles?.avatar_url} />
                            <AvatarFallback>
                              {report.post.profiles?.display_name?.charAt(0) || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1">
                            <p className="font-semibold text-sm">
                              {report.post.profiles?.display_name || 'Unknown User'}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {new Date(report.post.created_at).toLocaleString()}
                            </p>
                          </div>
                        </div>
                        <p className="text-sm mb-2 whitespace-pre-wrap">{report.post.content}</p>
                        {report.post.image_url && (
                          <img 
                            src={report.post.image_url} 
                            alt="Post content" 
                            className="rounded max-h-64 w-auto cursor-pointer hover:opacity-90 transition-opacity"
                            onClick={() => window.open(report.post.image_url, '_blank')}
                          />
                        )}
                      </div>
                    )}

                    {report.comment && (
                      <div className="border border-border rounded-lg p-4 mb-4 bg-card">
                        <div className="flex items-start gap-3 mb-2">
                          <Avatar className="h-8 w-8">
                            <AvatarImage src={report.comment.profiles?.avatar_url} />
                            <AvatarFallback>
                              {report.comment.profiles?.display_name?.charAt(0) || 'U'}
                            </AvatarFallback>
                          </Avatar>
                          <div className="flex-1">
                            <p className="font-semibold text-sm">
                              {report.comment.profiles?.display_name || 'Unknown User'}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {new Date(report.comment.created_at).toLocaleString()}
                            </p>
                          </div>
                        </div>
                        <p className="text-sm whitespace-pre-wrap bg-muted/50 p-3 rounded">{report.comment.content}</p>
                      </div>
                    )}

                    <Badge variant="secondary" className="text-xs">
                      {report.status === 'pending' && 'Awaiting review'}
                      {report.status === 'reviewed' && 'Reviewed - No action taken'}
                      {report.status === 'resolved' && 'Resolved - Content removed'}
                    </Badge>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="bans" className="mt-4">
            <Card className="p-6 mb-4">
              <h3 className="font-semibold mb-4">Ban User</h3>
              <div className="space-y-4">
                <div>
                  <Label>User Email</Label>
                  <Input
                    placeholder="user@example.com"
                    value={banUserId}
                    onChange={(e) => setBanUserId(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Reason</Label>
                  <Input
                    placeholder="Reason for ban"
                    value={banReason}
                    onChange={(e) => setBanReason(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Duration</Label>
                  <Select value={banDuration} onValueChange={setBanDuration}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 Day</SelectItem>
                      <SelectItem value="7">7 Days</SelectItem>
                      <SelectItem value="30">30 Days</SelectItem>
                      <SelectItem value="custom">Custom</SelectItem>
                      <SelectItem value="permanent">Permanent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {banDuration === 'custom' && (
                  <div>
                    <Label>Days</Label>
                    <Input
                      type="number"
                      value={customDays}
                      onChange={(e) => setCustomDays(e.target.value)}
                      min="1"
                    />
                  </div>
                )}
                <Button onClick={handleBanUser}>
                  <Ban className="h-4 w-4 mr-2" />
                  Ban User
                </Button>
              </div>
            </Card>

            <div className="space-y-4">
              {bans.length === 0 ? (
                <Card className="p-6">
                  <p className="text-center text-muted-foreground">No active bans</p>
                </Card>
              ) : (
                bans.map((ban) => (
                  <Card key={ban.id} className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <p className="font-semibold">
                          {ban.profiles?.display_name || ban.profiles?.email}
                        </p>
                        <p className="text-sm text-muted-foreground mt-1">
                          Reason: {ban.reason}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {ban.banned_until 
                            ? `Until: ${new Date(ban.banned_until).toLocaleDateString()}`
                            : 'Permanent ban'}
                        </p>
                        <p className="text-xs text-muted-foreground mt-2">
                          Banned on: {new Date(ban.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleUnbanUser(ban.id)}
                      >
                        <UserX className="h-4 w-4 mr-2" />
                        Unban
                      </Button>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default Admin;
