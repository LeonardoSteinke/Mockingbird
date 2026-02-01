import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertEndpointSchema, InsertEndpoint, Endpoint, Project } from "@shared/schema";
import { useUpdateEndpoint, useDeleteEndpoint } from "@/hooks/use-endpoints";
import { useLanguage, t, translations } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Save, Trash2, Copy, Play, Plus, X, Circle } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";

interface EndpointEditorProps {
  endpoint: Endpoint;
  projectId: number;
  project?: Project;
  onUnsavedChanges?: (hasChanges: boolean) => void;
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
  const [showTestResponse, setShowTestResponse] = useState(false);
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

  const form = useForm<InsertEndpoint>({
    resolver: zodResolver(insertEndpointSchema),
    defaultValues: {
      name: endpoint.name || "",
      method: endpoint.method,
      path: endpoint.path,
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
      path: endpoint.path,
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
      
      const baseUrl = window.location.origin.replace(':5174', ':3000').replace(':5173', ':3000');
      const mockUrl = `${baseUrl}/mock/${token}${path}`;
      
      // Add delay before sending request
      if (delay && delay > 0) {
        await new Promise(resolve => setTimeout(resolve, delay));
      }
      
      const res = await fetch(mockUrl, {
        method: method || "GET",
        headers,
      });
      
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
      });
      setShowTestResponse(true);
    } catch (error) {
      console.error('Test endpoint error:', error);
      setTestResponse({
        error: error instanceof Error ? error.message : t('test_failed', language),
      });
      setShowTestResponse(true);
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
    
    const baseUrl = window.location.origin.replace(':5174', ':3000');
    const url = `${baseUrl}/mock/${token}${path}`;
    navigator.clipboard.writeText(url);
    toast({
      title: t('url_copied', language),
      description: url,
      duration: 3000,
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
            <Play className="h-4 w-4" />
            {testLoading ? t('testing', language) : t('test', language)}
          </Button>
          <AlertDialog>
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
                >
                  {t('delete', language)}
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
            {updateEndpoint.isPending ? t('saving', language) : t('save_changes', language)}
          </Button>
        </div>
      </div>

      <Tabs defaultValue="config" className="w-full flex-1 flex flex-col">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="config">{t('configuration', language)}</TabsTrigger>
          <TabsTrigger value="auth">{t('authentication', language)}</TabsTrigger>
          <TabsTrigger value="response">{t('responses', language)}</TabsTrigger>
        </TabsList>

        {/* Configuration Tab */}
        <TabsContent value="config" className="flex-1 overflow-y-auto pb-12" asChild>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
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
                    <Label>{t('endpoint_path', language)}</Label>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-muted-foreground font-mono text-sm">/api</span>
                      <Input 
                        {...form.register("path", {
                          onChange: (e) => {
                            let value = e.target.value;
                            // Ensure /api prefix is included in the actual path value
                            if (!value.startsWith('/api/')) {
                              value = '/api' + (value.startsWith('/') ? value : '/' + value);
                            }
                            form.setValue("path", value);
                          }
                        })}
                        className="pl-12 font-mono text-sm" 
                        placeholder="/users" 
                      />
                    </div>
                  </div>
                </div>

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
                        <SelectItem value="DELETE">{t('delete', language)}</SelectItem>
                        <SelectItem value="PATCH">PATCH</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2 col-span-2">
                    <Label>{t('response_delay', language)}</Label>
                    <Input 
                      type="number" 
                      min="0"
                      {...form.register("delay", { valueAsNumber: true })} 
                      className="font-mono"
                      placeholder="0"
                    />
                    <p className="text-xs text-muted-foreground">
                      {t('response_delay_desc', language)}
                    </p>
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
        </TabsContent>

        {/* Authentication Tab */}
        <TabsContent value="auth" className="flex-1 overflow-y-auto pb-12" asChild>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <Card className="border-border/60 shadow-sm">
            <CardHeader className="pb-4">
              <CardTitle className="text-base font-medium">{t('authentication', language)}</CardTitle>
              <CardDescription>{t('update_project', language)}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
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
        </TabsContent>

        {/* Responses Tab */}
        <TabsContent value="response" className="flex-1 flex flex-col pb-12 gap-4" asChild>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="flex-1 flex flex-col gap-4"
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
                        className={`w-full p-2 rounded-lg border transition-colors text-sm font-mono flex flex-col items-center gap-1 relative ${
                          isActive
                            ? "border-emerald-500 bg-emerald-500/10 text-emerald-700"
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
            <CardContent className="space-y-6 flex-1 flex flex-col">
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
                      } catch {}
                    }}
                  >
                    {t('format_json', language)}
                  </Button>
                </div>
                <Textarea 
                  value={currentResponse?.responseBody || "{}"}
                  onChange={(e) => updateResponseBody(selectedResponseStatusCode, e.target.value)}
                  className="font-mono text-xs min-h-[250px] leading-relaxed flex-1" 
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
                          <span className={testResponse.status >= 400 ? "text-destructive" : "text-emerald-500"}>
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
        </TabsContent>
      </Tabs>

      {/* Test Response Dialog */}
      <Dialog open={showTestResponse} onOpenChange={setShowTestResponse}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t('test_response', language)}</DialogTitle>
            <DialogDescription>
              {testResponse?.error ? (
                <span className="text-destructive">{testResponse.error}</span>
              ) : (
                <span className="flex items-center gap-2">
                  <Circle className={cn(
                    "h-2 w-2 rounded-full",
                    (testResponse?.status || 200) >= 400 ? "bg-destructive" : "bg-green-500"
                  )} />
                  {testResponse?.status} {testResponse?.statusText}
                </span>
              )}
            </DialogDescription>
          </DialogHeader>

          {!testResponse?.error && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs font-semibold text-muted-foreground mb-2 block">
                    {t('status_code', language)}
                  </Label>
                  <div className={cn(
                    "p-3 rounded-lg font-mono font-bold text-lg",
                    (testResponse?.status || 200) >= 400 
                      ? "bg-destructive/10 text-destructive" 
                      : "bg-green-500/10 text-green-600"
                  )}>
                    {testResponse?.status}
                  </div>
                </div>
                <div>
                  <Label className="text-xs font-semibold text-muted-foreground mb-2 block">
                    {t('response_time', language)}
                  </Label>
                  <div className="p-3 rounded-lg bg-muted text-sm font-mono">
                    {testResponse?.headers?.['content-length'] ? `${testResponse.headers['content-length']} bytes` : 'N/A'}
                  </div>
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold text-muted-foreground mb-2 block">
                  {t('payload', language)}
                </Label>
                <pre className="p-3 rounded-lg bg-muted overflow-x-auto max-h-[400px] overflow-y-auto text-xs leading-relaxed whitespace-pre-wrap break-words">
                  {typeof testResponse?.data === 'string'
                    ? testResponse.data
                    : JSON.stringify(testResponse?.data, null, 2)
                  }
                </pre>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const payload = typeof testResponse?.data === 'string'
                      ? testResponse.data
                      : JSON.stringify(testResponse?.data, null, 2);
                    navigator.clipboard.writeText(payload);
                    toast({
                      title: t('copied', language),
                      description: t('payload_copied', language),
                    });
                  }}
                >
                  <Copy className="h-4 w-4 mr-2" />
                  {t('copy_payload', language)}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setShowTestResponse(false)}
                  className="ml-auto"
                >
                  {t('close', language)}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
