import { create } from 'zustand';
import { User } from '@shared/schema';
import { getApiUrl } from '@/lib/api';

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (login: string, password: string) => Promise<void>;
  register: (login: string, name: string, password: string) => Promise<void>;
  logout: () => void;
  setUser: (user: User | null) => void;
  setAuth: (token: string, user: User) => void;
}

export const useAuth = create<AuthState>((set) => {
  // Load token and user from localStorage on init
  const savedToken = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  const savedUser = typeof window !== 'undefined' ? localStorage.getItem('user') : null;

  return {
    user: savedUser ? JSON.parse(savedUser) : null,
    token: savedToken,
    isLoading: false,
    
    login: async (login: string, password: string) => {
      set({ isLoading: true });
      try {
        const response = await fetch(`${getApiUrl()}/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login, password }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Login failed');
        }

        const data = await response.json();
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));

        set({
          user: data.user,
          token: data.token,
          isLoading: false,
        });
      } catch (error) {
        set({ isLoading: false });
        throw error;
      }
    },

    register: async (login: string, name: string, password: string) => {
      set({ isLoading: true });
      try {
        const response = await fetch(`${getApiUrl()}/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ login, name, password }),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Registration failed');
        }

        // After registration, login
        await (useAuth.getState()).login(login, password);
      } catch (error) {
        set({ isLoading: false });
        throw error;
      }
    },

    logout: () => {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      set({ user: null, token: null });
    },

    setUser: (user) => {
      if (user) {
        localStorage.setItem('user', JSON.stringify(user));
      } else {
        localStorage.removeItem('user');
      }
      set({ user });
    },

    setAuth: (token, user) => {
      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(user));
      set({ token, user });
    },
  };
});
