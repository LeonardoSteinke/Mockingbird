import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLanguage, t } from '@/hooks/use-language';
import { useUpdateProject } from '@/hooks/use-project';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Settings } from 'lucide-react';
import { Project } from '@shared/schema';

interface ProjectDialogProps {
  project: Project;
}

export function ProjectDialog({ project }: ProjectDialogProps) {
  const { language } = useLanguage();
  const { toast } = useToast();
  const updateProject = useUpdateProject();
  const [isOpen, setIsOpen] = useState(false);

  const form = useForm({
    defaultValues: {
      name: project.name || '',
      description: project.description || '',
    },
  });

  const onSubmit = (data: any) => {
    updateProject.mutate(
      {
        projectId: project.id,
        data: {
          name: data.name,
          description: data.description,
        },
      },
      {
        onSuccess: () => {
          toast({
            title: t('success', language),
            description: t('project_updated', language),
          });
          setIsOpen(false);
        },
        onError: (error: any) => {
          toast({
            title: t('error', language),
            description: error.message,
            variant: 'destructive',
          });
        },
      }
    );
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2">
          <Settings className="h-4 w-4" />
          {t('settings', language)}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t('project_settings', language)}</DialogTitle>
          <DialogDescription>
            {t('update_project', language)}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">{t('project_information', language)}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">{t('project_name', language)}</Label>
                <Input
                  id="name"
                  placeholder="My API Project"
                  {...form.register('name', { required: 'Project name is required' })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">{t('project_description', language)}</Label>
                <Textarea
                  id="description"
                  placeholder="Describe what this project is for..."
                  className="resize-none"
                  rows={3}
                  {...form.register('description')}
                />
                <p className="text-xs text-muted-foreground">
                  {t('helps_remember', language)}
                </p>
              </div>
            </CardContent>
          </Card>

          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsOpen(false)}
            >
              {t('cancel', language)}
            </Button>
            <Button
              type="submit"
              disabled={updateProject.isPending}
            >
              {updateProject.isPending ? t('saving', language) : t('save_changes', language)}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
