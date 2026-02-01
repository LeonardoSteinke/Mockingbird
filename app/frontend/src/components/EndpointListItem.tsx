import { Endpoint } from "@shared/schema";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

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
  isDragOver
}: EndpointListItemProps) {
  const methodClass = `method-${endpoint.method.toLowerCase()}`;

  return (
    <div
      data-draggable="true"
      draggable
      onDragStart={(e: any) => onDragStart?.(e, endpoint)}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={(e: any) => onDrop?.(e, endpoint)}
      onClick={onClick}
      className={cn(
        "relative group flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all duration-200",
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
          "w-16 justify-center font-bold text-[10px] tracking-wide uppercase shadow-sm", 
          methodClass
        )}
      >
        {endpoint.method}
      </Badge>
      
      <div className="flex-1 min-w-0 overflow-hidden">
        <div className="flex items-center justify-between">
          <p className={cn(
            "text-sm font-medium truncate transition-colors",
            isSelected ? "text-primary font-semibold" : "text-foreground"
          )}>
            {endpoint.name}
          </p>
          <span className={cn(
            "text-[10px] px-1.5 py-0.5 rounded font-mono ml-2",
            (endpoint.activeResponseStatusCode || endpoint.statusCode || 200) >= 400 ? "text-red-500 bg-red-50 dark:bg-red-950/20" : "text-green-600 bg-green-50 dark:bg-green-950/20"
          )}>
            {endpoint.activeResponseStatusCode || endpoint.statusCode}
          </span>
        </div>
        <p className="text-xs text-muted-foreground font-mono truncate mt-0.5 opacity-80 group-hover:opacity-100 transition-opacity">
          {endpoint.path}
        </p>
      </div>
    </div>
  );
}
