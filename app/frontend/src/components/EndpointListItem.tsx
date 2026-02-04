import { Endpoint } from "@shared/schema";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { useLanguage, t } from "@/hooks/use-language";
import { useTheme } from "@/hooks/use-theme";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { MoreVertical, Copy, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface EndpointListItemProps {
  endpoint: Endpoint;
  isSelected: boolean;
  onClick: () => void;
  onDragStart?: (e: React.DragEvent, endpoint: Endpoint) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent, endpoint: Endpoint) => void;
  isDragging?: boolean;
  isDragOver?: boolean;
  onDuplicate?: (endpoint: Endpoint) => void;
  onDelete?: (endpoint: Endpoint) => void;
}

export function EndpointListItem({ 
  endpoint, 
  isSelected, 
  onClick,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  isDragging,
  isDragOver,
  onDuplicate,
  onDelete,
}: EndpointListItemProps) {
  const { language } = useLanguage();
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const methodClassesLight: Record<string, string> = {
    get: "text-emerald-600 bg-emerald-50 border-emerald-200",
    post: "text-blue-600 bg-blue-50 border-blue-200",
    put: "text-amber-600 bg-amber-50 border-amber-200",
    delete: "text-red-600 bg-red-50 border-red-200",
    patch: "text-purple-600 bg-purple-50 border-purple-200",
  };
  const methodClassesDark: Record<string, string> = {
    get: "text-emerald-400 bg-emerald-950/30 border-emerald-900",
    post: "text-blue-400 bg-blue-950/30 border-blue-900",
    put: "text-amber-400 bg-amber-950/30 border-amber-900",
    delete: "text-red-400 bg-red-950/30 border-red-900",
    patch: "text-purple-400 bg-purple-950/30 border-purple-900",
  };
  const methodClass = (isDark ? methodClassesDark : methodClassesLight)[endpoint.method.toLowerCase()] || (isDark ? "text-gray-400 bg-gray-950/30 border-gray-900" : "text-gray-600 bg-gray-50 border-gray-200");

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div
            data-draggable="true"
            draggable
            onDragStart={(e: any) => onDragStart?.(e, endpoint)}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={(e: any) => onDrop?.(e, endpoint)}
            onClick={onClick}
            className={cn(
              "relative group flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all duration-200 h-16",
              isDragging && "opacity-50 bg-muted/30 border-muted",
              isDragOver && "border-primary/60 bg-primary/10 border-2",
              isSelected 
                ? "bg-primary/5 border-primary/20 shadow-sm" 
                : "bg-card border-border/50 hover:bg-muted/50 hover:border-border"
            )}
          >
            <Badge 
              variant="outline" 
              className={cn(
                "w-16 justify-center font-bold text-[10px] tracking-wide uppercase shadow-sm flex-shrink-0", 
                methodClass
              )}
            >
              {endpoint.method}
            </Badge>
            
            <div className="flex-1 min-w-0 overflow-hidden flex flex-col justify-center gap-1">
              <p className={cn(
                "text-sm font-medium line-clamp-2 transition-colors",
                isSelected ? "text-primary font-semibold" : "text-foreground"
              )}>
                {endpoint.name}
              </p>
            </div>

            <span className={cn(
              "text-[10px] px-1.5 py-0.5 rounded font-mono whitespace-nowrap flex-shrink-0",
              (endpoint.activeResponseStatusCode || endpoint.statusCode || 200) >= 400 
                ? isDark ? "text-red-400 bg-red-950/20" : "text-red-500 bg-red-50"
                : isDark ? "text-green-400 bg-green-950/20" : "text-green-600 bg-green-50"
              )}>
              {endpoint.activeResponseStatusCode || endpoint.statusCode}
            </span>

            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                >
                  <MoreVertical className="h-4 w-4" />
                  <span className="sr-only">Open menu</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    onDuplicate?.(endpoint);
                  }}
                >
                  <Copy className="mr-2 h-4 w-4" />
                  <span>{t('duplicate', language)}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete?.(endpoint);
                  }}
                  className="text-red-600 dark:text-red-400"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  <span>{t('delete', language)}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </TooltipTrigger>
        <TooltipContent side="right" className="max-w-xs">
          <div className="space-y-1">
            <p className="font-semibold">{endpoint.name}</p>
            <p className="text-xs font-mono text-muted-foreground">{endpoint.method} {endpoint.path}</p>
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
