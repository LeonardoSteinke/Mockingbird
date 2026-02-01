import { useMutation } from '@tanstack/react-query';
import { useAuth } from './use-auth';
import { getApiUrl } from '@/lib/api';

interface UpdateProfileInput {
  name?: string;
  currentPassword?: string;
  newPassword?: string;
}

export function useUpdateProfile() {
  const { token, setAuth } = useAuth();

  return useMutation({
    mutationFn: async (data: UpdateProfileInput) => {
      const res = await fetch(`${getApiUrl()}/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const error = await res.json();
        throw new Error(error.error || 'Failed to update profile');
      }
      return res.json();
    },
    onSuccess: (data) => {
      setAuth(data.token, data.user);
    },
  });
}
