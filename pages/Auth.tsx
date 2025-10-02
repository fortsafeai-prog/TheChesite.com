import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { SCHOOLS, GRADES, INTERESTS } from '@/lib/constants';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';

const Auth = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [showVerification, setShowVerification] = useState(false);
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [school, setSchool] = useState('');
  const [grade, setGrade] = useState('');
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [bio, setBio] = useState('');
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && user) {
      navigate('/feed');
    }
  }, [user, authLoading, navigate]);

  const validateEmail = (email: string) => {
    return email.endsWith('@student.jenseneducation.se');
  };

  const generateVerificationCode = () => {
    return Math.floor(100000 + Math.random() * 900000).toString();
  };

  const handleInterestToggle = (interest: string) => {
    if (selectedInterests.includes(interest)) {
      setSelectedInterests(selectedInterests.filter(i => i !== interest));
    } else if (selectedInterests.length < 5) {
      setSelectedInterests([...selectedInterests, interest]);
    } else {
      toast({
        title: 'Maximum interests reached',
        description: 'You can only select up to 5 interests',
        variant: 'destructive',
      });
    }
  };

  const handleSendVerificationCode = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateEmail(email)) {
      toast({
        title: 'Invalid email',
        description: 'Only Jensen Education student emails (@student.jenseneducation.se) are allowed',
        variant: 'destructive',
      });
      return;
    }
    
    if (!firstName || !lastName || !displayName || !school || !grade) {
      toast({
        title: 'Missing information',
        description: 'Please fill in all required fields',
        variant: 'destructive',
      });
      return;
    }

    setLoading(true);

    try {
      // Generate verification code
      const code = generateVerificationCode();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

      // Store verification code in database
      const { error: dbError } = await supabase
        .from('verification_codes')
        .insert({
          email,
          code,
          expires_at: expiresAt.toISOString(),
          verified: false,
        });

      if (dbError) throw dbError;

      // Send verification email
      const { error: emailError } = await supabase.functions.invoke('send-verification-email', {
        body: { email, code },
      });

      if (emailError) {
        console.error('Email error:', emailError);
      }

      toast({
        title: 'Verification code sent!',
        description: 'Please check your email for the verification code',
      });

      setShowVerification(true);
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setLoading(true);
    try {
      const code = generateVerificationCode();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      const { error: dbError } = await supabase
        .from('verification_codes')
        .insert({
          email,
          code,
          expires_at: expiresAt.toISOString(),
          verified: false,
        });

      if (dbError) throw dbError;

      const { error: emailError } = await supabase.functions.invoke('send-verification-email', {
        body: { email, code },
      });

      if (emailError) {
        console.error('Email error:', emailError);
      }

      toast({
        title: 'Code resent!',
        description: 'A new verification code has been sent to your email',
      });
    } catch (error: any) {
      toast({
        title: 'Error',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndSignUp = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!verificationCode) {
      toast({
        title: 'Enter verification code',
        description: 'Please enter the 6-digit code sent to your email',
        variant: 'destructive',
      });
      return;
    }

    setLoading(true);

    try {
      // Verify the code via backend function (bypasses RLS safely)
      const { data: verifyData, error: verifyErr } = await supabase.functions.invoke('verify-code', {
        body: { email, code: verificationCode },
      });

      if (verifyErr || !verifyData?.ok) {
        toast({
          title: 'Invalid code',
          description: 'The verification code is incorrect or has expired',
          variant: 'destructive',
        });
        setLoading(false);
        return;
      }

      // Create account

      const { error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/feed`,
          data: {
            first_name: firstName,
            last_name: lastName,
            display_name: displayName,
            school,
            grade,
            interests: selectedInterests,
            bio,
          },
        },
      });

      if (signUpError) throw signUpError;

      // Update profile with interests and bio
      const { data: { user: newUser } } = await supabase.auth.getUser();
      if (newUser) {
        await supabase
          .from('profiles')
          .update({ interests: selectedInterests, bio })
          .eq('id', newUser.id);
      }

      toast({
        title: 'Welcome to Chesite!',
        description: 'Your account has been created successfully',
      });
      navigate('/feed');
    } catch (error: any) {
      toast({
        title: 'Sign up failed',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();


    setLoading(true);

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      toast({
        title: 'Login failed',
        description: error.message,
        variant: 'destructive',
      });
    } else {
      toast({
        title: 'Welcome back!',
      });
      navigate('/feed');
    }

    setLoading(false);
  };

  return (
    <div className="min-h-screen flex">
      {/* Left Red Panel */}
      <div className="hidden lg:block w-1/4 bg-primary"></div>

      {/* Center Form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-4xl font-bold text-primary mb-2">Chesite</h1>
            <p className="text-muted-foreground">Jensen Education Student Platform</p>
          </div>

          {isLogin ? (
            <form onSubmit={handleLogin} className="space-y-6">
              <h2 className="text-3xl font-bold text-center mb-6">Welcome Back</h2>

              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="your.name@student.jenseneducation.se"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="mt-1"
                />
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Logging in...' : 'Sign In'}
              </Button>

              <div className="text-center space-y-2">
                <p className="text-sm text-muted-foreground">
                  Don't have an account?
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => setIsLogin(false)}
                >
                  Create Account
                </Button>
              </div>
            </form>
          ) : showVerification ? (
            <form onSubmit={handleVerifyAndSignUp} className="space-y-6">
              <h2 className="text-2xl font-bold text-center">Verify Your Email</h2>
              
              <p className="text-center text-muted-foreground">
                We've sent a 6-digit code to<br />
                <strong>{email}</strong>
              </p>

              <div>
                <Label htmlFor="code">Verification Code</Label>
                <Input
                  id="code"
                  type="text"
                  maxLength={6}
                  placeholder="Enter 6-digit code"
                  value={verificationCode}
                  onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ''))}
                  required
                  className="mt-1 text-center text-2xl tracking-widest"
                />
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Verifying...' : 'Verify & Create Account'}
              </Button>

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={handleResendCode}
                  disabled={loading}
                >
                  Resend Code
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="flex-1"
                  onClick={() => {
                    setShowVerification(false);
                    setVerificationCode('');
                  }}
                >
                  Back
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSendVerificationCode} className="space-y-4">
              <h2 className="text-2xl font-bold text-center mb-4">Create Account</h2>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="firstName">First Name</Label>
                  <Input
                    id="firstName"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input
                    id="lastName"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="displayName">Display Name</Label>
                <Input
                  id="displayName"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>

              <div>
                <Label htmlFor="email">Jensen Education Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="your.name@student.jenseneducation.se"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Only @student.jenseneducation.se emails are allowed
                </p>
              </div>

              <div>
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={6}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="school">School</Label>
                  <Select value={school} onValueChange={setSchool} required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select School" />
                    </SelectTrigger>
                    <SelectContent>
                      {SCHOOLS.map((s) => (
                        <SelectItem key={s} value={s}>
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="grade">Grade</Label>
                  <Select value={grade} onValueChange={setGrade} required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select Grade" />
                    </SelectTrigger>
                    <SelectContent>
                      {GRADES.map((g) => (
                        <SelectItem key={g} value={g}>
                          {g}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label>Interests (Select up to 5)</Label>
                <div className="grid grid-cols-2 gap-2 mt-2 max-h-32 overflow-y-auto border rounded-md p-3">
                  {INTERESTS.map((interest) => (
                    <div key={interest} className="flex items-center space-x-2">
                      <Checkbox
                        id={interest}
                        checked={selectedInterests.includes(interest)}
                        onCheckedChange={() => handleInterestToggle(interest)}
                      />
                      <label
                        htmlFor={interest}
                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                      >
                        {interest}
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <Label htmlFor="bio">Bio (Optional)</Label>
                <Textarea
                  id="bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Tell us about yourself..."
                  rows={3}
                />
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? 'Sending code...' : 'Send Verification Code'}
              </Button>

              <p className="text-center text-sm text-muted-foreground">
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => setIsLogin(true)}
                  className="text-primary hover:underline"
                >
                  Login
                </button>
              </p>
            </form>
          )}
          
          <div className="text-center mt-8">
            <p className="text-xs text-muted-foreground">Founded by Anisa</p>
          </div>
        </div>
      </div>

      {/* Right Red Panel */}
      <div className="hidden lg:block w-1/4 bg-primary"></div>
    </div>
  );
};

export default Auth;