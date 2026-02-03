import { useState, useEffect, useRef } from "react";
import { useLanguage, t } from "@/hooks/use-language";
import { getApiUrl } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { Terminal, X, Trash2, Eye, Copy } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ApiCallLog {
  id: string;
  timestamp: Date;
  method: string;
  path: string;
  statusCode: number;
  responseTime: number;
  projectToken: string;
  requestBody?: any;
  responseBody?: any;
}

interface ApiConsoleProps {
  projectToken: string;
  isOpen: boolean;
  onClose: () => void;
}

export function ApiConsole({ projectToken, isOpen, onClose }: ApiConsoleProps) {
  const { language } = useLanguage();
  const { toast } = useToast();
  const [logs, setLogs] = useState<ApiCallLog[]>([]);
  const [selectedLog, setSelectedLog] = useState<ApiCallLog | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !projectToken) {
      // Close existing connection if console is closed
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      return;
    }

    // Connect to SSE endpoint
    const baseUrl = getApiUrl();
    const url = `${baseUrl}/api/logs/${projectToken}`;
    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        console.log('SSE message received:', data);
        
        // Skip initial connection message
        if (data.type === 'connected') {
          return;
        }
        
        const newLog: ApiCallLog = {
          id: data.id,
          timestamp: new Date(data.timestamp),
          method: data.method,
          path: data.path,
          statusCode: data.statusCode,
          responseTime: data.responseTime,
          projectToken: data.projectToken,
          requestBody: data.requestBody,
          responseBody: data.responseBody,
        };
        
        console.log('New log added:', newLog);
        
        setLogs((prev) => [newLog, ...prev].slice(0, 100)); // Keep only last 100 logs
        
        // Auto-scroll to top for new logs
        setTimeout(() => {
          if (scrollRef.current) {
            scrollRef.current.scrollTop = 0;
          }
        }, 50);
      } catch (error) {
        console.error('Error parsing SSE message:', error);
      }
    };

    eventSource.onerror = (error) => {
      console.error('SSE connection error:', error);
      eventSource.close();
    };

    return () => {
      eventSource.close();
    };
  }, [isOpen, projectToken]);

  const clearLogs = () => {
    setLogs([]);
  };

  const getMethodColor = (method: string) => {
    switch (method) {
      case 'GET':
        return 'bg-blue-500 text-white dark:bg-blue-600';
      case 'POST':
        return 'bg-green-600 text-white dark:bg-green-600';
      case 'PUT':
        return 'bg-yellow-600 text-white dark:bg-yellow-600';
      case 'DELETE':
        return 'bg-red-600 text-white dark:bg-red-600';
      case 'PATCH':
        return 'bg-purple-600 text-white dark:bg-purple-600';
      default:
        return 'bg-gray-600 text-white dark:bg-gray-600';
    }
  };

  const getStatusColor = (statusCode: number) => {
    if (statusCode >= 200 && statusCode < 300) return 'text-green-600 dark:text-green-400';
    if (statusCode >= 300 && statusCode < 400) return 'text-blue-600 dark:text-blue-400';
    if (statusCode >= 400 && statusCode < 500) return 'text-yellow-600 dark:text-yellow-400';
    if (statusCode >= 500) return 'text-red-600 dark:text-red-400';
    return 'text-gray-600 dark:text-gray-400';
  };

  if (!isOpen) return null;

  return (
    <Card className="border-border/60 shadow-lg h-full flex flex-col">
      <CardHeader className="pb-3 shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="h-5 w-5" />
            <CardTitle className="text-base font-medium">
              {t('api_console', language)}
            </CardTitle>
            <Badge variant="outline" className="text-xs">
              {logs.length} {t('calls', language)}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={clearLogs}
              disabled={logs.length === 0}
              className="h-8 gap-1"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {t('clear', language)}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="h-8 w-8"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1 overflow-hidden">
        <ScrollArea className="h-full" ref={scrollRef}>
          <div className="space-y-1 p-4 pt-0">
            {logs.length === 0 ? (
              <div className="flex items-center justify-center h-[250px] text-muted-foreground text-sm">
                {t('waiting_for_api_calls', language)}
              </div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center gap-3 p-2 rounded-md hover:bg-muted/50 transition-colors font-mono text-xs cursor-pointer"
                  onClick={() => {
                    console.log('Log clicked:', log);
                    setSelectedLog(log);
                  }}
                >
                  <div className="flex items-center gap-2 min-w-[140px]">
                    <Badge className={cn("font-bold px-2 py-0.5", getMethodColor(log.method))}>
                      {log.method}
                    </Badge>
                    <span className={cn("font-bold", getStatusColor(log.statusCode))}>
                      {log.statusCode}
                    </span>
                  </div>
                  <div className="flex-1 text-muted-foreground truncate">
                    {log.path}
                  </div>
                  <div className="flex items-center gap-3 text-muted-foreground">
                    <span>{log.responseTime}ms</span>
                    <span className="text-xs">
                      {log.timestamp.toLocaleTimeString()}
                    </span>
                    <Eye className="h-3.5 w-3.5 opacity-50" />
                  </div>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </CardContent>

      {/* Details Dialog */}
      <Dialog open={!!selectedLog} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <Badge className={cn("font-bold px-2 py-1", getMethodColor(selectedLog?.method || "GET"))}>
                {selectedLog?.method}
              </Badge>
              <span className="font-mono text-base">{selectedLog?.path}</span>
            </DialogTitle>
            <DialogDescription className="flex items-center gap-4">
              <span className={cn("font-bold", getStatusColor(selectedLog?.statusCode || 200))}>
                Status: {selectedLog?.statusCode}
              </span>
              <span className="text-muted-foreground">
                {selectedLog?.responseTime}ms
              </span>
              <span className="text-muted-foreground">
                {selectedLog?.timestamp.toLocaleString()}
              </span>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Request Body */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label className="text-sm font-semibold">{t('request_body', language)}</Label>
                {selectedLog?.requestBody && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const body = typeof selectedLog.requestBody === 'string'
                        ? selectedLog.requestBody
                        : JSON.stringify(selectedLog.requestBody, null, 2);
                      navigator.clipboard.writeText(body);
                      toast({
                        title: t('copied', language),
                        description: t('request_body_copied', language),
                      });
                    }}
                    className="h-7 gap-1"
                  >
                    <Copy className="h-3 w-3" />
                    {t('copy', language)}
                  </Button>
                )}
              </div>
              <pre className="p-3 rounded-lg bg-muted overflow-x-auto max-h-[200px] overflow-y-auto text-xs leading-relaxed whitespace-pre-wrap break-words font-mono">
                {selectedLog?.requestBody && Object.keys(selectedLog.requestBody).length > 0
                  ? (typeof selectedLog.requestBody === 'string'
                    ? selectedLog.requestBody
                    : JSON.stringify(selectedLog.requestBody, null, 2))
                  : t('no_request_body', language)}
              </pre>
            </div>

            {/* Response Body */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label className="text-sm font-semibold">{t('response_body_label', language)}</Label>
                {selectedLog?.responseBody && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      const body = typeof selectedLog.responseBody === 'string'
                        ? selectedLog.responseBody
                        : JSON.stringify(selectedLog.responseBody, null, 2);
                      navigator.clipboard.writeText(body);
                      toast({
                        title: t('copied', language),
                        description: t('response_body_copied', language),
                      });
                    }}
                    className="h-7 gap-1"
                  >
                    <Copy className="h-3 w-3" />
                    {t('copy', language)}
                  </Button>
                )}
              </div>
              <pre className={cn(
                "p-3 rounded-lg overflow-x-auto max-h-[300px] overflow-y-auto text-xs leading-relaxed whitespace-pre-wrap break-words font-mono",
                (selectedLog?.statusCode || 200) >= 400 ? "bg-destructive/10" : "bg-green-500/10"
              )}>
                {selectedLog?.responseBody && Object.keys(selectedLog.responseBody).length > 0
                  ? (typeof selectedLog.responseBody === 'string'
                    ? selectedLog.responseBody
                    : JSON.stringify(selectedLog.responseBody, null, 2))
                  : t('no_response_body', language)}
              </pre>
            </div>

            <div className="flex justify-end">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedLog(null)}
              >
                {t('close', language)}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
