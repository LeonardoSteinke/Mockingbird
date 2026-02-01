import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLanguage, t } from '@/hooks/use-language';
import { useUpdateProject, useDeleteProject } from '@/hooks/use-project';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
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
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Settings, Trash2 } from 'lucide-react';
import { Project } from '@shared/schema';
import { useLocation } from 'wouter';

interface ProjectDialogProps {
  project: Project;
}

export function ProjectDialog({ project }: ProjectDialogProps) {
  const { language } = useLanguage();
  const { toast } = useToast();
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();
  const [isOpen, setIsOpen] = useState(false);
  const [, setLocation] = useLocation();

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

  const handleDelete = () => {
    deleteProject.mutate(project.id, {
      onSuccess: () => {
        setIsOpen(false);
        setLocation('/');
      },
    });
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

          <div className="flex flex-col gap-4">
            <div className="flex justify-end gap-2">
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

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="gap-2 w-full"
                >
                  <Trash2 className="h-4 w-4" />
                  {t('delete_project', language)}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t('delete_project_confirm', language)}</AlertDialogTitle>
                  <AlertDialogDescription>
                    {t('delete_project_warning', language)}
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
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
