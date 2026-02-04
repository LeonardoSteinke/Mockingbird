import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, buildUrl } from "@shared/routes";
import { InsertEndpoint } from "@shared/schema";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, t } from "@/hooks/use-language";

export function useEndpoints(projectId: number) {
  const { token } = useAuth();

  return useQuery({
    queryKey: [api.endpoints.list.path, projectId],
    queryFn: async () => {
      const url = buildUrl(api.endpoints.list.path, { projectId });
      const res = await fetch(url, {
        headers: {
          "Authorization": `Bearer ${token}`,
        },
      });
      if (!res.ok) throw new Error("Failed to fetch endpoints");
      return api.endpoints.list.responses[200].parse(await res.json());
    },
    enabled: !!projectId && !!token,
  });
}

export function useCreateEndpoint() {
  const { token } = useAuth();
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ projectId, skipDuplicateCheck, ...data }: InsertEndpoint & { projectId: number; skipDuplicateCheck?: boolean }) => {
      const url = buildUrl(api.endpoints.create.path, { projectId });
      // Clean up empty headers
      const cleanedData = {
        ...data,
        headers: data.headers || {},
      };
      
      const bodyData = {
        ...cleanedData,
        ...(skipDuplicateCheck && { skipDuplicateCheck: true }),
      };
      
      const res = await fetch(url, {
        method: api.endpoints.create.method,
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify(bodyData),
      });
      
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errorMessage = errorData.error || "Failed to create endpoint";
        throw new Error(errorMessage);
      }
      return api.endpoints.create.responses[201].parse(await res.json());
    },
    onSuccess: (_, variables) => {
      const listPath = api.endpoints.list.path; // Base path for invalidation
      queryClient.invalidateQueries({ 
        queryKey: [listPath, variables.projectId] 
      });
      toast({
        title: t('endpoint_created', language),
        description: "New API endpoint is ready to mock.",
      });
    },
  });
}

export function useUpdateEndpoint() {
  const { token } = useAuth();
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, projectId, ...updates }: { id: number; projectId: number } & Partial<InsertEndpoint>) => {
      const url = buildUrl(api.endpoints.update.path, { id, projectId });
      const res = await fetch(url, {
        method: api.endpoints.update.method,
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify(updates),
      });
      
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errorMessage = errorData.error || "Failed to update endpoint";
        throw new Error(errorMessage);
      }
      return { ...api.endpoints.update.responses[200].parse(await res.json()), projectId };
    },
    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({ 
        queryKey: [api.endpoints.list.path, variables.projectId] 
      });
      toast({
        title: t('saved', language),
        description: t('endpoint_configuration_updated', language),
        variant: "success",
      });
    },
    onError: (error: any) => {
      const errorMessage = error?.message || "Failed to update endpoint";
      if (errorMessage.includes('409') || errorMessage.includes('already exists')) {
        toast({
          title: t('error', language),
          description: t('endpoint_already_exists', language),
          variant: "destructive",
        });
      } else {
        toast({
          title: t('error', language),
          description: errorMessage,
          variant: "destructive",
        });
      }
    },
  });
}

export function useDeleteEndpoint() {
  const { token } = useAuth();
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, projectId }: { id: number; projectId: number }) => {
      const url = buildUrl(api.endpoints.delete.path, { id, projectId });
      const res = await fetch(url, {
        method: api.endpoints.delete.method,
        headers: {
          "Authorization": `Bearer ${token}`,
        },
      });
      if (!res.ok) throw new Error("Failed to delete endpoint");
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ 
        queryKey: [api.endpoints.list.path, variables.projectId] 
      });
      toast({
        title: t('endpoint_deleted_success', language),
        description: t('endpoint_removed_successfully', language),
        variant: "success",
      });
    },
  });
}

export function useDuplicateEndpoint() {
  const { token } = useAuth();
  const { language } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({ id, projectId }: { id: number; projectId: number }) => {
      const url = `${buildUrl(api.endpoints.list.path, { projectId })}/${id}/duplicate`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
      });
      if (!res.ok) throw new Error("Failed to duplicate endpoint");
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ 
        queryKey: [api.endpoints.list.path, variables.projectId] 
      });
      toast({
        title: t('endpoint_duplicated', language),
        description: t('endpoint_copy_created', language),
        variant: "success",
      });
    },
  });
}

export function useReorderEndpoints() {
  const { token } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ projectId, endpointIds }: { projectId: number; endpointIds: number[] }) => {
      const url = `${buildUrl(api.endpoints.list.path, { projectId })}/reorder`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`,
        },
        body: JSON.stringify({ endpointIds }),
      });
      if (!res.ok) throw new Error("Failed to reorder endpoints");
      return res.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ 
        queryKey: [api.endpoints.list.path, variables.projectId] 
      });
    },
  });
}
