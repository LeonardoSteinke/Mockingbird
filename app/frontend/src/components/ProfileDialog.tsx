import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '@/hooks/use-auth';
import { useLanguage, t } from '@/hooks/use-language';
import { useUpdateProfile } from '@/hooks/use-profile';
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { User } from 'lucide-react';

export function ProfileDialog() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const { toast } = useToast();
  const updateProfile = useUpdateProfile();
  const [isOpen, setIsOpen] = useState(false);

  const form = useForm({
    defaultValues: {
      name: user?.name || '',
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const onSubmit = (data: any) => {
    if (data.newPassword && data.newPassword !== data.confirmPassword) {
      toast({
        title: t('error', language),
        description: t('passwords_not_match', language),
        variant: 'destructive',
      });
      return;
    }

    updateProfile.mutate(
      {
        name: data.name,
        currentPassword: data.currentPassword || undefined,
        newPassword: data.newPassword || undefined,
      },
      {
        onSuccess: () => {
          toast({
            title: t('success', language),
            description: t('profile_updated', language),
          });
          setIsOpen(false);
          form.reset({
            name: data.name,
            currentPassword: '',
            newPassword: '',
            confirmPassword: '',
          });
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
          <User className="h-4 w-4" />
          {t('profile', language)}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t('profile', language)}</DialogTitle>
          <DialogDescription>
            {t('update_name_password', language)}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">{t('basic_information', language)}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="login">Login</Label>
                <Input
                  id="login"
                  value={user?.login || ''}
                  disabled
                  className="bg-muted"
                />
                <p className="text-xs text-muted-foreground">{t('login_cannot_be_changed', language)}</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="name">{t('name', language)}</Label>
                <Input
                  id="name"
                  placeholder={t('name', language)}
                  {...form.register('name')}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">{t('change_password', language)}</CardTitle>
              <CardDescription className="text-xs">
                {t('leave_blank_no_change', language)}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="currentPassword">{t('current_password', language)}</Label>
                <Input
                  id="currentPassword"
                  type="password"
                  placeholder={t('enter_current_password', language)}
                  {...form.register('currentPassword')}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="newPassword">{t('new_password', language)}</Label>
                <Input
                  id="newPassword"
                  type="password"
                  placeholder={t('enter_new_password', language)}
                  {...form.register('newPassword')}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">{t('confirm_password', language)}</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder={t('confirm_new_password', language)}
                  {...form.register('confirmPassword')}
                />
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
              disabled={updateProfile.isPending}
            >
              {updateProfile.isPending ? t('saving', language) : t('save_changes', language)}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
