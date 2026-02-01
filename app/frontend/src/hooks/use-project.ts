import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from './use-auth';
import { getApiUrl } from '@/lib/api';

interface UpdateProjectInput {
  name?: string;
  description?: string;
}

export function useUpdateProject() {
  const { token } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ projectId, data }: { projectId: number; data: UpdateProjectInput }) => {
      const res = await fetch(`${getApiUrl()}/projects/${projectId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || 'Failed to update project');
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
    },
  });
}
