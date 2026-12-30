import { useState, useMemo, useEffect } from "react";
import { Redirect, useRoute, useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, t } from "@/hooks/use-language";
import { useToast } from "@/hooks/use-toast";
import { useProjects } from "@/hooks/use-projects";
import { useEndpoints, useCreateEndpoint, useReorderEndpoints, useDeleteEndpoint } from "@/hooks/use-endpoints";
import { cn } from "@/lib/utils";
import { getMockUrl } from "@/lib/api";
import { EndpointEditor } from "@/components/EndpointEditor";
import { EndpointListItem } from "@/components/EndpointListItem";
import { CreateEndpointDialog } from "@/components/CreateEndpointDialog";
import { ProfileDialog } from "@/components/ProfileDialog";
import { ProjectDialog } from "@/components/ProjectDialog";
import { LanguageSelector } from "@/components/LanguageSelector";
import { ApiConsole } from "@/components/ApiConsole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { motion } from "framer-motion";
import { 
  ArrowLeft, 
  Search, 
  Plus, 
  Layers, 
  Zap,
  Terminal,
  Copy
} from "lucide-react";
import type { InsertEndpoint } from "@shared/schema";

type HttpMethod = InsertEndpoint["method"];

export default function EmulatorPage() {
  const [, params] = useRoute("/project/:id");
  const projectId = parseInt((params as any)?.id || "0");
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const { language } = useLanguage();
  const { toast } = useToast();
  
  const { data: allProjects, isLoading: isProjectsLoading } = useProjects();
  const { data: endpoints, isLoading: isEndpointsLoading } = useEndpoints(projectId);
  const createEndpoint = useCreateEndpoint();
  const deleteEndpoint = useDeleteEndpoint();
  const reorderEndpoints = useReorderEndpoints();

  // Get current project from the list
  const project = allProjects?.find(p => p.id === projectId);

  const [search, setSearch] = useState("");
  const [selectedEndpointId, setSelectedEndpointId] = useState<number | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingEndpointId, setPendingEndpointId] = useState<number | null>(null);
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [draggedEndpointId, setDraggedEndpointId] = useState<number | null>(null);
  const [dragOverEndpointId, setDragOverEndpointId] = useState<number | null>(null);
  const [localEndpoints, setLocalEndpoints] = useState(endpoints);
  const [showConsole, setShowConsole] = useState(false);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [createDialogError, setCreateDialogError] = useState<string | undefined>();
  const [showDuplicateDialog, setShowDuplicateDialog] = useState(false);
  const [duplicateDialogError, setDuplicateDialogError] = useState<string | undefined>();
  const [duplicateSourceEndpoint, setDuplicateSourceEndpoint] = useState<any | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [deleteCountdown, setDeleteCountdown] = useState(5);
  const [endpointToDelete, setEndpointToDelete] = useState<any | null>(null);
  const mockBaseUrl = project?.token ? getMockUrl(project.token, '', true) : '';

  const copyMockUrl = async () => {
    try {
      await navigator.clipboard.writeText(mockBaseUrl);
      toast({ title: t('copied', language), description: mockBaseUrl });
    } catch {
      toast({ title: t('error', language), description: mockBaseUrl, variant: 'destructive' });
    }
  };

  // Filter endpoints
  const filteredEndpoints = useMemo(() => {
    if (!localEndpoints) return [];
    if (!search) return localEndpoints;
    const lowerSearch = search.toLowerCase();
    return localEndpoints.filter(ep => 
      ep.name?.toLowerCase().includes(lowerSearch) || 
      ep.path.toLowerCase().includes(lowerSearch) ||
      ep.method.toLowerCase().includes(lowerSearch)
    );
  }, [localEndpoints, search]);

  const selectedEndpoint = localEndpoints?.find(e => e.id === selectedEndpointId);
  // Handle creating new endpoint
  const handleCreateEndpoint = () => {
    setCreateDialogError(undefined);
    setShowCreateDialog(true);
  };

  const handleCreateEndpointFromDialog = (data: {
    name: string;
    method: HttpMethod;
    path: string;
  }) => {
    setCreateDialogError(undefined);
    createEndpoint.mutate({
      ...data,
      projectId,
      statusCode: 200,
      delay: 0,
      headers: { "Content-Type": "application/json" },
      responseBody: JSON.stringify({ message: "Hello World" }, null, 2),
    }, {
      onSuccess: (newEndpoint) => {
        setSelectedEndpointId(newEndpoint.id);
        setShowCreateDialog(false);
        setCreateDialogError(undefined);
      },
      onError: (error: any) => {
        const errorMessage = error?.message || t('failed_to_create_endpoint', language);
        // Try to extract more details from API response
        if (errorMessage.includes('409') || errorMessage.includes('already exists')) {
          setCreateDialogError(t('endpoint_already_exists', language));
        } else {
          setCreateDialogError(errorMessage);
        }
      }
    });
  };

  // Handle switching endpoints with unsaved changes check
  const handleSelectEndpoint = (endpointId: number) => {
    if (hasUnsavedChanges) {
      setPendingEndpointId(endpointId);
      setShowUnsavedDialog(true);
    } else {
      setSelectedEndpointId(endpointId);
    }
  };

  const handleDiscardChanges = () => {
    if (pendingEndpointId) {
      setSelectedEndpointId(pendingEndpointId);
    }
    setShowUnsavedDialog(false);
    setHasUnsavedChanges(false);
    setPendingEndpointId(null);
  };

  // Sync endpoints with localEndpoints
  useEffect(() => {
    if (endpoints) {
      setLocalEndpoints(endpoints);
    }
  }, [endpoints]);

  useEffect(() => {
    if (!showDeleteDialog) return;
    setDeleteCountdown(5);
    const timer = setInterval(() => {
      setDeleteCountdown((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [showDeleteDialog]);

  // Handle drag and drop
  const handleDragStart = (e: React.DragEvent, endpointId: number) => {
    setDraggedEndpointId(endpointId);
    e.dataTransfer!.effectAllowed = "move";
    e.dataTransfer!.setData("endpointId", endpointId.toString());
  };

  const handleDragOver = (e: React.DragEvent, targetId: number) => {
    e.preventDefault();
    e.dataTransfer!.dropEffect = "move";
    setDragOverEndpointId(targetId);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    // Only clear if we're leaving the actual item, not just a child
    if ((e.target as HTMLElement).getAttribute('data-draggable') === 'true') {
      setDragOverEndpointId(null);
    }
  };

  const handleDrop = (e: React.DragEvent, targetEndpoint: any) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedEndpointId || !localEndpoints) return;

    if (draggedEndpointId === targetEndpoint.id) {
      setDraggedEndpointId(null);
      setDragOverEndpointId(null);
      return;
    }

    const draggedIndex = localEndpoints.findIndex((ep: any) => ep.id === draggedEndpointId);
    const targetIndex = localEndpoints.findIndex((ep: any) => ep.id === targetEndpoint.id);

    if (draggedIndex === -1 || targetIndex === -1) return;

    // Reorder locally
    const newEndpoints = [...localEndpoints];
    const [draggedItem] = newEndpoints.splice(draggedIndex, 1);
    newEndpoints.splice(targetIndex, 0, draggedItem);
    
    // Update order indices for all endpoints based on new position
    const updatedEndpoints = newEndpoints.map((ep, index) => ({
      ...ep,
      order: index,
    }));
    
    setLocalEndpoints(updatedEndpoints);

    // Save to backend - send endpoint IDs in new order
    const endpointIds = updatedEndpoints.map((ep: any) => ep.id);
    reorderEndpoints.mutate({ projectId, endpointIds });

    setDraggedEndpointId(null);
    setDragOverEndpointId(null);
  };

  const handleDuplicateEndpoint = (endpoint: any) => {
    // Open dialog with duplicated endpoint data instead of creating directly
    setDuplicateSourceEndpoint(endpoint);
    setDuplicateDialogError(undefined);
    setShowDuplicateDialog(true);
  };

  const handleCreateDuplicateEndpoint = (data: {
    name: string;
    method: HttpMethod;
    path: string;
  }) => {
    if (!duplicateSourceEndpoint) return;
    
    setDuplicateDialogError(undefined);
    
    createEndpoint.mutate({
      name: data.name,
      method: data.method,
      path: data.path,
      authType: duplicateSourceEndpoint.authType,
      authValue: duplicateSourceEndpoint.authValue,
      statusCode: duplicateSourceEndpoint.statusCode,
      delay: duplicateSourceEndpoint.delay,
      headers: duplicateSourceEndpoint.headers,
      responseBody: duplicateSourceEndpoint.responseBody,
      responses: duplicateSourceEndpoint.responses,
      activeResponseStatusCode: duplicateSourceEndpoint.activeResponseStatusCode,
      projectId,
    }, {
      onSuccess: (newEndpoint) => {
        setSelectedEndpointId(newEndpoint.id);
        setShowDuplicateDialog(false);
        setDuplicateDialogError(undefined);
        setDuplicateSourceEndpoint(null);
      },
      onError: (error: any) => {
        const errorMessage = error?.message || t('failed_to_duplicate_endpoint', language);
        if (errorMessage.includes('409') || errorMessage.includes('already exists')) {
          const errorText = t('endpoint_already_exists', language);
          setDuplicateDialogError(errorText);
          toast({
            title: t('error', language),
            description: errorText,
            variant: "destructive",
          });
        } else {
          setDuplicateDialogError(errorMessage);
          toast({
            title: t('error', language),
            description: errorMessage,
            variant: "destructive",
          });
        }
      }
    });
  };

  const handleDeleteEndpoint = (endpoint: any) => {
    setEndpointToDelete(endpoint);
    setShowDeleteDialog(true);
  };

  const handleConfirmDeleteEndpoint = () => {
    if (!endpointToDelete) return;
    deleteEndpoint.mutate(
      { id: endpointToDelete.id, projectId },
      {
        onSuccess: () => {
          if (selectedEndpointId === endpointToDelete.id) setSelectedEndpointId(null);
          setShowDeleteDialog(false);
          setEndpointToDelete(null);
        },
      }
    );
  };

  if (!user) {
    return <Redirect to="/" />;
  }

  if (isProjectsLoading || isEndpointsLoading) {
    return (
      <div className="h-screen flex flex-col bg-background">
        <div className="h-16 border-b flex items-center px-4 gap-4">
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-6 w-48" />
        </div>
        <div className="flex-1 flex">
          <div className="w-80 border-r p-4 space-y-4">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
          <div className="flex-1 p-8 space-y-8">
            <Skeleton className="h-12 w-1/3" />
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="h-screen flex flex-col bg-background items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">{t('project_not_found', language)}</h1>
          <Button onClick={() => setLocation("/projects")}>{t('back_to_projects', language)}</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="min-h-16 border-b flex items-center justify-between px-3 md:px-4 bg-muted/10 shrink-0 gap-2">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => setLocation("/projects")}>
            <ArrowLeft className="h-5 w-5 text-muted-foreground" />
          </Button>
          <div className="flex flex-col">
            <h1 className="font-bold tracking-tight">{project.name}</h1>
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              {t('live_emulator', language)}
            </span>
          </div>
        </div>
        
        <div className="flex items-center gap-1 md:gap-2">
          <Button variant="outline" size="sm" className="hidden lg:flex max-w-72 gap-2" onClick={copyMockUrl} title={mockBaseUrl}>
            <span className="truncate font-mono text-xs">{mockBaseUrl}</span>
            <Copy className="h-4 w-4 shrink-0" />
          </Button>
          <Button 
            variant={showConsole ? "default" : "outline"} 
            size="sm" 
            className="gap-2"
            onClick={() => setShowConsole(!showConsole)}
          >
            <Terminal className="h-4 w-4" />
            <span className="hidden sm:inline">{t('api_console', language)}</span>
          </Button>
          {project && <ProjectDialog project={project} />}
          <LanguageSelector />
          <ProfileDialog />
        </div>
      </header>

      {/* Main Content */}
      <motion.div className="flex-1 flex flex-col overflow-hidden">
        <motion.div layout layoutDependency={showConsole} className="flex flex-col md:flex-row flex-1 overflow-hidden">
          {/* Sidebar List */}
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25 }}
            className="w-full h-52 md:h-auto md:w-80 border-b md:border-b-0 md:border-r bg-muted/5 flex flex-col shrink-0"
          >
          <div className="p-4 space-y-4 border-b">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder={t('search_endpoints', language)} 
                className="pl-9 bg-background"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Button 
              className="w-full justify-between group" 
              onClick={handleCreateEndpoint}
              disabled={createEndpoint.isPending}
            >
              <span className="flex items-center gap-2">
                <Plus className="h-4 w-4" />
                {t('create_endpoint', language)}
              </span>
              <span className="bg-primary-foreground/20 text-primary-foreground text-xs px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                ⌘N
              </span>
            </Button>
          </div>
          
          <ScrollArea className="flex-1">
            <div className="p-3 space-y-2">
              {filteredEndpoints?.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Layers className="h-8 w-8 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">{t('no_endpoints_found', language)}</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredEndpoints?.map((endpoint, index) => (
                    <motion.div
                      key={endpoint.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: index * 0.03 }}
                    >
                      <EndpointListItem
                        endpoint={endpoint}
                        isSelected={selectedEndpointId === endpoint.id}
                        onClick={() => handleSelectEndpoint(endpoint.id)}
                        onDragStart={(e) => handleDragStart(e, endpoint.id)}
                        onDragOver={(e) => handleDragOver(e, endpoint.id)}
                        onDragLeave={handleDragLeave}
                        onDrop={(e) => handleDrop(e, endpoint)}
                        isDragging={draggedEndpointId === endpoint.id}
                        isDragOver={dragOverEndpointId === endpoint.id}
                        onDuplicate={handleDuplicateEndpoint}
                        onDelete={handleDeleteEndpoint}
                      />
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </ScrollArea>
        </motion.div>

        {/* Editor Area */}
        <motion.div 
          className={cn(
            "flex-1 overflow-y-auto bg-background transition-all duration-500",
            showConsole && "lg:pr-[520px]"
          )}
        >
          {selectedEndpoint ? (
            <div className="max-w-4xl mx-auto p-4 md:p-8">
              <EndpointEditor 
                endpoint={selectedEndpoint} 
                projectId={projectId}
                project={project}
                onUnsavedChanges={setHasUnsavedChanges}
                testResult={null}
              />
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-muted-foreground p-8 text-center">
              <div className="w-16 h-16 bg-muted/50 rounded-full flex items-center justify-center mb-6">
                <Zap className="h-8 w-8 text-primary/40" />
              </div>
              <h2 className="text-xl font-semibold text-foreground">{t('select_endpoint', language)}</h2>
              <p className="max-w-md mt-2">
                {t('select_from_sidebar', language)}
              </p>
              <Button variant="outline" className="mt-8" onClick={handleCreateEndpoint}>
                {t('create_first_endpoint', language)}
              </Button>
            </div>
          )}
        </motion.div>

        {/* API Console - Right Sidebar */}
        {project && (
          <motion.div
            className={cn(
              "border-l overflow-hidden bg-muted/20 flex flex-col w-full sm:w-[520px] h-[calc(100%-4rem)] fixed right-0 top-16 z-30 shadow-xl",
              !showConsole && "pointer-events-none"
            )}
            initial={false}
            animate={{ 
              opacity: showConsole ? 1 : 0,
              x: showConsole ? 0 : 520
            }}
            transition={{ duration: 0.5, ease: "easeInOut" }}
          >
            <ApiConsole 
              projectToken={project.token} 
              isOpen={showConsole} 
              onClose={() => setShowConsole(false)} 
            />
          </motion.div>
        )}
        </motion.div>

        {/* Unsaved Changes Dialog */}
        <AlertDialog open={showUnsavedDialog} onOpenChange={setShowUnsavedDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('unsaved_changes', language)}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('sure_discard_changes', language)}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => {
                setShowUnsavedDialog(false);
                setPendingEndpointId(null);
              }}>
                {t('keep_editing', language)}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleDiscardChanges}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {t('discard_changes', language)}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Delete Endpoint Dialog */}
        <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('delete_endpoint_confirm', language)}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('delete_endpoint_warning', language)}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => {
                setShowDeleteDialog(false);
                setEndpointToDelete(null);
              }}>
                {t('cancel', language)}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleConfirmDeleteEndpoint}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                disabled={deleteCountdown > 0}
              >
                {deleteCountdown > 0 ? `${t('delete', language)} (${deleteCountdown})` : t('delete', language)}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <CreateEndpointDialog
          open={showCreateDialog}
          onOpenChange={setShowCreateDialog}
          onCreate={handleCreateEndpointFromDialog}
          isLoading={createEndpoint.isPending}
          error={createDialogError}
        />

        <CreateEndpointDialog
          open={showDuplicateDialog}
          onOpenChange={setShowDuplicateDialog}
          onCreate={handleCreateDuplicateEndpoint}
          isLoading={createEndpoint.isPending}
          error={duplicateDialogError}
          initialData={duplicateSourceEndpoint ? {
            name: `${duplicateSourceEndpoint.name} (copy)`,
            method: duplicateSourceEndpoint.method,
            path: `${duplicateSourceEndpoint.path.replace(/\/$/, "")}-copy`,
          } : undefined}
        />
      </motion.div>
    </div>
  );
}
