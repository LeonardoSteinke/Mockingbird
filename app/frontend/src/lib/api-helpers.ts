import { useAuth } from "@/hooks/use-auth";

export function useApiHeaders() {
  const { token } = useAuth();
  
  return {
    "Content-Type": "application/json",
    ...(token && { Authorization: `Bearer ${token}` }),
  };
}

export async function apiFetch(
  url: string,
  options?: RequestInit & { token?: string }
) {
  const { token, ...fetchOptions } = options || {};
  
  const headers = new Headers(fetchOptions?.headers || {});
  
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  
  const response = await fetch(url, {
    ...fetchOptions,
    headers,
  });
  
  return response;
}
