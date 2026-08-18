import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage, t } from "@/hooks/use-language";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AlertCircle } from "lucide-react";
import type { InsertEndpoint } from "@shared/schema";

type HttpMethod = InsertEndpoint["method"];

interface CreateEndpointDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (data: {
    name: string;
    method: HttpMethod;
    path: string;
  }) => void;
  isLoading?: boolean;
  error?: string;
  initialData?: {
    name: string;
    method: HttpMethod;
    path: string;
  };
}

const HTTP_METHODS: HttpMethod[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];

export function CreateEndpointDialog({
  open,
  onOpenChange,
  onCreate,
  isLoading = false,
  error,
  initialData,
}: CreateEndpointDialogProps) {
  const { language } = useLanguage();
  const [name, setName] = useState("");
  const [method, setMethod] = useState<HttpMethod>("GET");
  const [path, setPath] = useState("/");

  // Reset form when dialog opens/closes
  useEffect(() => {
    if (open) {
      if (initialData) {
        setName(initialData.name || "");
        setMethod(initialData.method || "GET");
        const currentPath = initialData.path || "/";
        setPath(currentPath.startsWith("/") ? currentPath : `/${currentPath}`);
      } else {
        // Reset to defaults if no initial data
        setName("");
        setMethod("GET");
        setPath("/");
      }
    }
  }, [open, initialData]);

  const handleCreate = () => {
    if (!name.trim() || !path.trim()) {
      return;
    }
    const finalPath = path.startsWith("/") ? path : `/${path}`;
    onCreate({ name: name.trim(), method, path: finalPath.trim() });
    setName("");
    setMethod("GET");
    setPath("/");
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen) {
      setName("");
      setMethod("GET");
      setPath("/");
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t('create_endpoint_title', language)}</DialogTitle>
          <DialogDescription>
            {t('create_endpoint_desc', language)}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          {error && (
            <div className="flex gap-3 items-start p-3 bg-destructive/10 rounded-md border border-destructive/30">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <p className="text-sm text-destructive">{error}</p>
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor="endpoint-name">{t('endpoint_name', language)}</Label>
            <Input
              id="endpoint-name"
              placeholder={t('endpoint_name_placeholder', language)}
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isLoading}
              onKeyDown={(e) => {
                if (e.key === "Enter" && name.trim() && path.trim()) {
                  handleCreate();
                }
              }}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="endpoint-method">{t('method', language)}</Label>
            <Select value={method} onValueChange={(value) => setMethod(value as HttpMethod)} disabled={isLoading}>
              <SelectTrigger id="endpoint-method">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {HTTP_METHODS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="endpoint-path">{t('endpoint_path', language)}</Label>
            <Input
              id="endpoint-path"
              placeholder={t('endpoint_path_placeholder', language)}
              value={path}
              onChange={(e) => setPath(e.target.value)}
              disabled={isLoading}
              onKeyDown={(e) => {
                if (e.key === "Enter" && name.trim() && path.trim()) {
                  handleCreate();
                }
              }}
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isLoading}
          >
            {t('cancel', language)}
          </Button>
          <Button
            type="button"
            onClick={handleCreate}
            disabled={isLoading || !name.trim() || !path.trim()}
          >
            {t('create_endpoint', language)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
