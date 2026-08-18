import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '@/hooks/use-auth';
import { useLanguage, t } from '@/hooks/use-language';
import { useUpdateProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { motion } from 'framer-motion';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { User } from 'lucide-react';

export function ProfileDialog() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const updateProfile = useUpdateProfile();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'profile' | 'password' | 'theme'>('profile');
  const tabIndex = activeTab === 'profile' ? 0 : activeTab === 'password' ? 1 : 2;

  const form = useForm({
    defaultValues: {
      name: user?.name || '',
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  });

  const handleCancel = () => {
    form.reset({
      name: user?.name || '',
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    });
    setIsOpen(false);
  };

  useEffect(() => {
    if (isOpen) {
      form.reset({
        name: user?.name || '',
        currentPassword: '',
        newPassword: '',
        confirmPassword: '',
      });
      setActiveTab('profile');
    }
  }, [isOpen, user?.name, form]);

  const onSubmit = (data: any) => {
    if (data.newPassword && (data.newPassword.length < 10 || data.newPassword.length > 128)) {
      toast({
        title: t('error', language),
        description: t('password_min_length', language),
        variant: 'destructive',
      });
      return;
    }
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
      <DialogContent className="sm:max-w-[720px]">
        <DialogHeader>
          <DialogTitle>{t('profile', language)}</DialogTitle>
          <DialogDescription>
            {t('update_name_password', language)}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as typeof activeTab)} className="w-full">
            <TabsList className="relative grid w-full grid-cols-3">
              <motion.div
                className="absolute inset-y-1 left-1 rounded-md bg-primary/20 border border-primary/30"
                style={{ width: 'calc((100% - 0.5rem) / 3)' }}
                animate={{ x: `calc(100% * ${tabIndex})` }}
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              />
              <TabsTrigger value="profile" className="relative z-10 data-[state=active]:text-primary data-[state=active]:font-semibold">{t('basic_information', language)}</TabsTrigger>
              <TabsTrigger value="password" className="relative z-10 data-[state=active]:text-primary data-[state=active]:font-semibold">{t('change_password', language)}</TabsTrigger>
              <TabsTrigger value="theme" className="relative z-10 data-[state=active]:text-primary data-[state=active]:font-semibold">{t('display_settings', language)}</TabsTrigger>
            </TabsList>
            <TabsContent value="profile" className="pt-4">
              <Card className="border-border/60">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">{t('basic_information', language)}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="login">{t('login', language)}</Label>
                      <Input
                        id="login"
                        value={user?.login || ''}
                        disabled
                        className="bg-muted"
                      />
                      <p className="text-xs text-muted-foreground">{t('login_cannot_be_changed', language)}</p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="userId">{t('user_id', language)}</Label>
                      <Input
                        id="userId"
                        value={user?.id ? String(user.id) : ''}
                        disabled
                        className="bg-muted"
                      />
                    </div>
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
            </TabsContent>

            <TabsContent value="password" className="pt-4">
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
            </TabsContent>

            <TabsContent value="theme" className="pt-4">
              <Card className="border-border/60">
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">{t('display_settings', language)}</CardTitle>
                  <CardDescription className="text-xs">
                    {t('display_settings_desc', language)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label>{t('theme', language)}</Label>
                    <Select
                      value={theme}
                      onValueChange={(val) => setTheme(val as "light" | "dark")}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={t('select_theme', language)} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="light">{t('light_mode', language)}</SelectItem>
                        <SelectItem value="dark">{t('dark_mode', language)}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleCancel}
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
