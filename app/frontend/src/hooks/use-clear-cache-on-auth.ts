import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/hooks/use-auth';

export function useClearCacheOnAuthChange() {
  const queryClient = useQueryClient();
  const { user, token } = useAuth();

  useEffect(() => {
    if (!user || !token) {
      // When logging out, clear all query caches
      queryClient.clear();
    }
  }, [user, token, queryClient]);
}
