import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertEndpointSchema, InsertEndpoint, Endpoint, Project } from "@shared/schema";
import { useUpdateEndpoint, useDeleteEndpoint } from "@/hooks/use-endpoints";
import { useLanguage, t, translations } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { getApiUrl } from "@/lib/api";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Save, Trash2, Copy, Play, Plus, X, Circle, Loader2 } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";

interface EndpointEditorProps {
  endpoint: Endpoint;
  projectId: number;
  project?: Project;
  onUnsavedChanges?: (hasChanges: boolean) => void;
  testResult?: any;
}

const STATUS_CODES = [
  { code: 200, description: "OK" },
  { code: 201, description: "Created" },
  { code: 204, description: "No Content" },
  { code: 400, description: "Bad Request" },
  { code: 401, description: "Unauthorized" },
  { code: 403, description: "Forbidden" },
  { code: 404, description: "Not Found" },
  { code: 409, description: "Conflict" },
  { code: 500, description: "Internal Server Error" },
  { code: 502, description: "Bad Gateway" },
  { code: 503, description: "Service Unavailable" },
];

interface ResponseTemplate {
  statusCode: number;
  responseBody: string;
}

export function EndpointEditor({ endpoint, projectId, project, onUnsavedChanges }: EndpointEditorProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const { language } = useLanguage();
  const updateEndpoint = useUpdateEndpoint();
  const deleteEndpoint = useDeleteEndpoint();
  const [testLoading, setTestLoading] = useState(false);
  const [testResponse, setTestResponse] = useState<any>(null);
  const [selectedResponseStatusCode, setSelectedResponseStatusCode] = useState<number>(endpoint.statusCode || 200);
  const [responses, setResponses] = useState<ResponseTemplate[]>(() => {
    if (endpoint.responses && endpoint.responses.length > 0) {
      return endpoint.responses.map(r => ({
        statusCode: r.statusCode,
        responseBody: r.responseBody || "{}",
      }));
    }
    return [{ statusCode: endpoint.statusCode || 200, responseBody: endpoint.responseBody || "{}" }];
  });
  const [isDirty, setIsDirty] = useState(false);
  const [activeTab, setActiveTab] = useState<'config' | 'auth' | 'response'>('config');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteCountdown, setDeleteCountdown] = useState(5);
  const tabIndex = activeTab === 'config' ? 0 : activeTab === 'auth' ? 1 : 2;

  // Ensure path always starts with /api
  const ensureApiPrefix = (path: string) => {
    if (!path.startsWith('/api')) {
      return '/api' + (path.startsWith('/') ? path : '/' + path);
    }
    return path;
  };

  useEffect(() => {
    if (!deleteDialogOpen) return;
    setDeleteCountdown(5);
    const timer = setInterval(() => {
      setDeleteCountdown((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [deleteDialogOpen]);

  const form = useForm<InsertEndpoint>({
    defaultValues: {
      name: endpoint.name || "",
      method: endpoint.method,
      path: ensureApiPrefix(endpoint.path),
      statusCode: endpoint.statusCode || 200,
      delay: endpoint.delay || 0,
      authType: endpoint.authType || "none",
      authValue: endpoint.authValue || "",
      headers: endpoint.headers || {},
      responseBody: endpoint.responseBody || "{}",
      activeResponseStatusCode: endpoint.activeResponseStatusCode || (endpoint.statusCode || 200),
      projectId,
    },
  });

  // Reset form when endpoint selection changes
  useEffect(() => {
    const responseList = endpoint.responses && endpoint.responses.length > 0
      ? endpoint.responses.map(r => ({
        statusCode: r.statusCode,
        responseBody: r.responseBody || "{}",
      }))
      : [{ statusCode: endpoint.statusCode || 200, responseBody: endpoint.responseBody || "{}" }];

    setResponses(responseList);
    setSelectedResponseStatusCode(endpoint.activeResponseStatusCode || endpoint.statusCode || 200);

    form.reset({
      name: endpoint.name || "",
      method: endpoint.method,
      path: ensureApiPrefix(endpoint.path),
      statusCode: endpoint.statusCode || 200,
      delay: endpoint.delay || 0,
      authType: endpoint.authType || "none",
      authValue: endpoint.authValue || "",
      headers: endpoint.headers || {},
      responseBody: endpoint.responseBody || "{}",
      activeResponseStatusCode: endpoint.activeResponseStatusCode || (endpoint.statusCode || 200),
      projectId,
    });
    setTestResponse(null);
  }, [endpoint.id, projectId]);

  // Update form response body when selected response changes
  const currentResponse = responses.find(r => r.statusCode === selectedResponseStatusCode);
  useEffect(() => {
    if (currentResponse) {
      form.setValue("responseBody", currentResponse.responseBody);
    }
  }, [selectedResponseStatusCode, currentResponse]);

  // Track unsaved changes - compare with original values
  useEffect(() => {
    const subscription = form.watch((data) => {
      // Compare current form values with initial endpoint data
      const hasChanges =
        data.name !== endpoint.name ||
        data.method !== endpoint.method ||
        data.path !== endpoint.path ||
        data.statusCode !== endpoint.statusCode ||
        data.delay !== endpoint.delay ||
        data.authType !== endpoint.authType ||
        data.authValue !== endpoint.authValue ||
        JSON.stringify(data.headers) !== JSON.stringify(endpoint.headers || {}) ||
        data.responseBody !== endpoint.responseBody ||
        JSON.stringify(responses) !== JSON.stringify(
          endpoint.responses?.map(r => ({ statusCode: r.statusCode, responseBody: r.responseBody })) ||
          [{ statusCode: endpoint.statusCode || 200, responseBody: endpoint.responseBody || "{}" }]
        );

      setIsDirty(hasChanges);
      onUnsavedChanges?.(hasChanges);
    });
    return () => subscription.unsubscribe();
  }, [form, endpoint, responses, onUnsavedChanges]);

  // Reset dirty state on successful save
  useEffect(() => {
    if (updateEndpoint.isSuccess) {
      setIsDirty(false);
      onUnsavedChanges?.(false);
    }
  }, [updateEndpoint.isSuccess, onUnsavedChanges]);

  const onSubmit = (data: InsertEndpoint) => {
    updateEndpoint.mutate({
      id: endpoint.id,
      projectId,
      ...data,
      activeResponseStatusCode: selectedResponseStatusCode,
      responses: responses.map(r => ({
        statusCode: r.statusCode,
        responseBody: r.responseBody,
      })),
    });
  };

  const handleDelete = () => {
    deleteEndpoint.mutate({ id: endpoint.id, projectId });
  };

  const handleTest = async () => {
    setTestLoading(true);
    try {
      const method = form.getValues("method");
      const path = form.getValues("path");
      const authType = form.getValues("authType");
      const authValue = form.getValues("authValue");
      const delay = form.getValues("delay");

      // Build auth header
      const headers: any = {
        "Content-Type": "application/json",
      };

      if (authType === "bearer" && authValue) {
        headers["Authorization"] = `Bearer ${authValue}`;
      } else if (authType === "basic" && authValue) {
        const base64 = btoa(authValue);
        headers["Authorization"] = `Basic ${base64}`;
      }

      const token = project?.token;
      if (!token) {
        setTestResponse({
          error: t('error_token_not_found', language),
        });
        setTestLoading(false);
        return;
      }

      const baseUrl = getApiUrl();
      const mockUrl = `${baseUrl}/mock/${token}${path}`;

      // Add delay before sending request
      if (delay && delay > 0) {
        await new Promise(resolve => setTimeout(resolve, delay));
      }

      // Start timing after delay (measure only actual request time)
      const requestStartTime = Date.now();

      const res = await fetch(mockUrl, {
        method: method || "GET",
        headers,
      });

      const responseTime = Date.now() - requestStartTime;

      let data: any = null;
      const contentType = res.headers.get('content-type');

      try {
        if (contentType?.includes('application/json')) {
          data = await res.json();
        } else {
          data = await res.text();
        }
      } catch (parseError) {
        data = null;
      }

      setTestResponse({
        status: res.status,
        statusText: res.statusText,
        data,
        headers: Object.fromEntries(res.headers.entries()),
        responseTime,
      });
    } catch (error) {
      console.error('Test endpoint error:', error);
      setTestResponse({
        error: error instanceof Error ? error.message : t('test_failed', language),
      });
    } finally {
      setTestLoading(false);
    }
  };

  const handleCopyUrl = () => {
    const path = form.getValues("path");
    const token = project?.token;

    if (!token) {
      toast({
        title: t('error', language),
        description: t('error_token_not_found', language),
        variant: "destructive",
      });
      return;
    }

    const baseUrl = getApiUrl();
    const url = `${baseUrl}/mock/${token}${path}`;
    navigator.clipboard.writeText(url);
    toast({
      title: t('url_copied', language),
      description: url,
      duration: 3000,
      variant: "success",
    });
  };

  const addResponse = (statusCode: number) => {
    // Check if response already exists
    if (responses.some(r => r.statusCode === statusCode)) {
      toast({
        title: t('error', language),
        description: t('response_already_exists', language),
        variant: "destructive",
      });
      return;
    }

    const status = STATUS_CODES.find(sc => sc.code === statusCode);
    const newResponse: ResponseTemplate = {
      statusCode: statusCode,
      responseBody: JSON.stringify({ message: status?.description || "Response" }, null, 2),
    };

    setResponses([...responses, newResponse]);
    setSelectedResponseStatusCode(statusCode);
  };

  const removeResponse = (statusCode: number) => {
    if (responses.length === 1) {
      toast({
        title: t('error', language),
        description: t('must_have_one_response', language),
        variant: "destructive",
      });
      return;
    }

    const filtered = responses.filter(r => r.statusCode !== statusCode);
    setResponses(filtered);

    if (selectedResponseStatusCode === statusCode) {
      setSelectedResponseStatusCode(filtered[0].statusCode);
    }
  };

  const updateResponseBody = (statusCode: number, body: string) => {
    setResponses(responses.map(r =>
      r.statusCode === statusCode ? { ...r, responseBody: body } : r
    ));
  };

  const setActiveResponse = (statusCode: number) => {
    setSelectedResponseStatusCode(statusCode);
    form.setValue("activeResponseStatusCode", statusCode);
  };

  return (
    <div className="h-full flex flex-col space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{endpoint.name || endpoint.path}</h2>
          <p className="text-muted-foreground font-mono text-sm mt-1">{endpoint.method} {endpoint.path}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCopyUrl}
            className="gap-2"
          >
            <Copy className="h-4 w-4" />
            {t('copy_url', language)}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleTest}
            disabled={testLoading}
            className="gap-2"
          >
            <>
              {testLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {t('test', language)}
            </>
          </Button>
          <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive">
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{t('delete_endpoint_confirm', language)}</AlertDialogTitle>
                <AlertDialogDescription>
                  {t('delete_endpoint_warning', language)}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{t('cancel', language)}</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDelete}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  disabled={deleteCountdown > 0}
                >
                  {deleteCountdown > 0 ? `${t('delete', language)} (${deleteCountdown})` : t('delete', language)}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <Button
            onClick={form.handleSubmit(onSubmit)}
            disabled={updateEndpoint.isPending}
            className="gap-2 shadow-sm"
          >
            <Save className="h-4 w-4" />
            {t('save_changes', language)}
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as typeof activeTab)} className="w-full flex-1 flex flex-col">
        <TabsList className="relative grid w-full grid-cols-3">
          <motion.div
            className="absolute inset-y-1 left-1 rounded-md bg-primary/20 border border-primary/30"
            style={{ width: 'calc((100% - 0.5rem) / 3)' }}
            animate={{ x: `calc(100% * ${tabIndex})` }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          />
          <TabsTrigger value="config" className="relative z-10 data-[state=active]:text-primary data-[state=active]:font-semibold">{t('configuration', language)}</TabsTrigger>
          <TabsTrigger value="auth" className="relative z-10 data-[state=active]:text-primary data-[state=active]:font-semibold">{t('authentication', language)}</TabsTrigger>
          <TabsTrigger value="response" className="relative z-10 data-[state=active]:text-primary data-[state=active]:font-semibold">{t('responses', language)}</TabsTrigger>
        </TabsList>

        {activeTab === 'config' && (
          <TabsContent value="config" className="flex-1 overflow-y-auto pb-12">
            <AnimatePresence mode="wait">
              <motion.div
                key="config"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <form className="space-y-6">
                  <Card className="border-border/60 shadow-sm">
                    <CardHeader className="pb-4">
                      <CardTitle className="text-base font-medium">{t('request_configuration', language)}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-6">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>{t('endpoint_name', language)}</Label>
                          <Input
                            {...form.register("name")}
                            placeholder={t('get_users_list', language)}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>{t('response_delay', language)}</Label>
                          <Input
                            type="number"
                            min="0"
                            {...form.register("delay", { valueAsNumber: true })}
                            className="font-mono"
                            placeholder="0"
                          />
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground -mt-2">
                        {t('response_delay_desc', language)}
                      </p>

                      <div className="grid grid-cols-4 gap-4">
                        <div className="space-y-2 col-span-1">
                          <Label>{t('method', language)}</Label>
                          <Select
                            onValueChange={(val: any) => form.setValue("method", val as any)}
                            defaultValue={endpoint.method}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder={t('method', language)} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="GET">GET</SelectItem>
                              <SelectItem value="POST">POST</SelectItem>
                              <SelectItem value="PUT">PUT</SelectItem>
                              <SelectItem value="DELETE">DELETE</SelectItem>
                              <SelectItem value="PATCH">PATCH</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2 col-span-3">
                          <Label>{t('endpoint_path', language)}</Label>
                          <div className="relative">
                            <span className="absolute left-3 top-2.5 text-muted-foreground font-mono text-sm">/api</span>
                            <Input
                              value={form.watch("path")?.replace(/^\/api/, '') || ''}
                              onChange={(e) => {
                                let value = e.target.value;
                                // Remove /api if user typed it
                                if (value.startsWith('/api')) {
                                  value = value.substring(4);
                                }
                                // Ensure leading slash
                                if (!value.startsWith('/')) {
                                  value = '/' + value;
                                }
                                // Set the full path with /api prefix
                                form.setValue("path", '/api' + value);
                              }}
                              className="pl-12 font-mono text-sm"
                              placeholder="/users"
                            />
                          </div>
                        </div>
                      </div>

                      <Separator />

                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <Label>{t('custom_headers', language)}</Label>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              const current = form.getValues("headers") || {};
                              form.setValue("headers", {
                                ...current,
                                ["X-Custom-Header"]: "value",
                              });
                            }}
                          >
                            {t('add_header', language)}
                          </Button>
                        </div>

                        <div className="space-y-2">
                          {Object.entries(form.watch("headers") || {}).map(([key], idx) => (
                            <div key={idx} className="flex gap-2">
                              <Input
                                placeholder={t('header_name', language)}
                                defaultValue={key}
                                onChange={(e) => {
                                  const headers = form.getValues("headers") || {};
                                  const value = headers[key];
                                  delete headers[key];
                                  headers[e.target.value] = value;
                                  form.setValue("headers", { ...headers });
                                }}
                                className="font-mono text-sm"
                              />
                              <Input
                                placeholder={t('header_value', language)}
                                defaultValue={String(form.getValues("headers")?.[key] || "")}
                                onChange={(e) => {
                                  const headers = form.getValues("headers") || {};
                                  headers[key] = e.target.value;
                                  form.setValue("headers", { ...headers });
                                }}
                                className="font-mono text-sm"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  const headers = form.getValues("headers") || {};
                                  delete headers[key];
                                  form.setValue("headers", { ...headers });
                                }}
                              >
                                {t('remove', language)}
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </form>
              </motion.div>
            </AnimatePresence>
          </TabsContent>
        )}

        {activeTab === 'auth' && (
          <TabsContent value="auth" className="flex-1 overflow-y-auto pb-12">
            <AnimatePresence mode="wait">
              <motion.div
                key="auth"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
              >
                <Card className="border-border/60 shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-base font-medium">{t('authentication', language)}</CardTitle>
                    <CardDescription>{t('update_project', language)}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>{t('auth_type', language)}</Label>
                      <Select
                        onValueChange={(val) => form.setValue("authType", val)}
                        defaultValue={endpoint.authType || "none"}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder={t('select_auth_type', language)} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{t('none', language)}</SelectItem>
                          <SelectItem value="bearer">{t('bearer_token', language)}</SelectItem>
                          <SelectItem value="basic">{t('basic_auth', language)}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {form.watch("authType") === "bearer" && (
                      <div className="space-y-2 p-4 bg-muted/50 rounded-lg border border-border/50">
                        <Label>{t('bearer_token', language)}</Label>
                        <Input
                          type="password"
                          placeholder={t('enter_token', language)}
                          {...form.register("authValue")}
                        />
                        <p className="text-xs text-muted-foreground">
                          {t('bearer_token_desc', language)}
                        </p>
                      </div>
                    )}

                    {form.watch("authType") === "basic" && (
                      <div className="space-y-2 p-4 bg-muted/50 rounded-lg border border-border/50">
                        <Label>{t('basic_auth_credentials', language)}</Label>
                        <Input
                          type="password"
                          placeholder={t('username_password_format', language)}
                          {...form.register("authValue")}
                        />
                        <p className="text-xs text-muted-foreground">
                          {t('basic_auth_desc', language)}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            </AnimatePresence>
          </TabsContent>
        )}

        {activeTab === 'response' && (
          <TabsContent value="response" className="flex-1 flex flex-col pb-12 gap-6">
            <AnimatePresence mode="wait">
              <motion.div
                key="response"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="space-y-4"
              >
                {/* Add Response Selector */}
                <Card className="border-border/60 shadow-sm">
                  <CardHeader className="pb-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <CardTitle className="text-base font-medium">{t('create_new_response', language)}</CardTitle>
                        <CardDescription>{t('select_status_code', language)}</CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <Select
                      onValueChange={(val) => addResponse(parseInt(val))}
                      defaultValue=""
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={t('select_status_code', language)} />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_CODES.filter(sc => !responses.some(r => r.statusCode === sc.code)).map((sc) => (
                          <SelectItem key={sc.code} value={String(sc.code)}>
                            {sc.code} - {sc.description}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </CardContent>
                </Card>

                {/* Response Selector & Management */}
                <Card className="border-border/60 shadow-sm">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-base font-medium">{t('response_templates', language)}</CardTitle>
                    <CardDescription>{t('select_which_response', language)}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                      {responses.map((resp) => {
                        const status = STATUS_CODES.find(sc => sc.code === resp.statusCode);
                        const isSelected = selectedResponseStatusCode === resp.statusCode;
                        const isActive = form.getValues("activeResponseStatusCode") === resp.statusCode;

                        return (
                          <div key={resp.statusCode} className="relative">
                            <button
                              onClick={() => setActiveResponse(resp.statusCode)}
                              className={`w-full p-2 rounded-lg border transition-colors text-sm font-mono flex flex-col items-center gap-1 relative ${isActive
                                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                                  : isSelected
                                    ? "border-primary bg-primary/10 text-primary"
                                    : "border-border hover:border-primary/50"
                                }`}
                            >
                              {isActive && (
                                <Circle className="h-3 w-3 absolute top-1 right-1 fill-emerald-500 text-emerald-500" />
                              )}
                              <span className="font-bold">{resp.statusCode}</span>
                              <span className="text-xs opacity-70 line-clamp-1">
                                {status?.description || "Unknown"}
                              </span>
                            </button>
                            {responses.length > 1 && (
                              <button
                                onClick={() => removeResponse(resp.statusCode)}
                                className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-1 hover:bg-destructive/90"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {t('response_will_be_returned', language)}
                    </p>
                  </CardContent>
                </Card>

                {/* Response Body Editor */}
                <Card className="border-border/60 shadow-sm flex-1 flex flex-col">
                  <CardHeader className="pb-4">
                    <CardTitle className="text-base font-medium">
                      {t('response_body', language)} ({t('status', language)} {selectedResponseStatusCode})
                    </CardTitle>
                    <CardDescription>
                      {form.getValues("activeResponseStatusCode") === selectedResponseStatusCode
                        ? "✨ " + t('response_will_be_returned', language)
                        : ""}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4 flex-1 flex flex-col">
                    <div className="space-y-2 flex-1 flex flex-col">
                      <div className="flex items-center justify-between">
                        <Label>{t('json_data', language)}</Label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 text-xs"
                          onClick={() => {
                            try {
                              const body = currentResponse?.responseBody || "{}";
                              const formatted = JSON.stringify(JSON.parse(body), null, 2);
                              updateResponseBody(selectedResponseStatusCode, formatted);
                            } catch { }
                          }}
                        >
                          {t('format_json', language)}
                        </Button>
                      </div>
                      <Textarea
                        value={currentResponse?.responseBody || "{}"}
                        onChange={(e) => updateResponseBody(selectedResponseStatusCode, e.target.value)}
                        className="font-mono text-xs min-h-[250px] leading-relaxed flex-1"
                        placeholder='{"key": "value"}'
                        spellCheck={false}
                      />
                    </div>

                    {testResponse && (
                      <div className="space-y-2 border-t pt-4">
                        <Label className="text-sm font-semibold">{t('test_response', language)}</Label>
                        <div className="bg-muted/50 rounded-lg p-4 space-y-2 max-h-48 overflow-y-auto font-mono text-xs">
                          {testResponse.error ? (
                            <div className="text-destructive">{testResponse.error}</div>
                          ) : (
                            <>
                              <div className="flex items-center gap-2">
                                <span className="text-muted-foreground">{t('status', language)}:</span>
                                <span className={testResponse.status >= 400 ? "text-destructive" : "text-emerald-500 dark:text-emerald-400"}>
                                  {testResponse.status} {testResponse.statusText}
                                </span>
                              </div>
                              <div className="whitespace-pre-wrap break-words">
                                {JSON.stringify(testResponse.data, null, 2)}
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </motion.div>
            </AnimatePresence>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
