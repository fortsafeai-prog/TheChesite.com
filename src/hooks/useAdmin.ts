import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from './useAuth';

export const useAdmin = () => {
  const { user } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAdminStatus = async () => {
      if (!user) {
        setIsAdmin(false);
        setLoading(false);
        return;
      }

      // Prefer backend function to avoid RLS recursion and ensure accuracy
      const { data: hasRole, error } = await supabase.rpc('has_role', { _user_id: user.id, _role: 'admin' });

      if (error) {
        // Fallback to direct table check
        const { data } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id)
          .eq('role', 'admin')
          .maybeSingle();
        setIsAdmin(!!data);
      } else {
        setIsAdmin(!!hasRole);
      }
      setLoading(false);
    };

    checkAdminStatus();

    // Realtime: update when roles change
    const channel = supabase
      .channel('user-roles-admin')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_roles', filter: user ? `user_id=eq.${user.id}` : undefined },
        () => checkAdminStatus()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const grantAdminRole = async (email: string) => {
    // Get user by email
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email)
      .single();

    if (!profiles) {
      throw new Error('User not found');
    }

    // Grant admin role
    const { error } = await supabase
      .from('user_roles')
      .insert({ user_id: profiles.id, role: 'admin' });

    if (error) throw error;
  };

  return { isAdmin, loading, grantAdminRole };
};
