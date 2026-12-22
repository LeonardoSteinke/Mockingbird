import { useEffect, useState } from "react";
import { getApiUrl } from "@/lib/api";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, t } from "@/hooks/use-language";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { motion } from "framer-motion";
import { useTheme } from "@/hooks/use-theme";
import { AdSenseBanner } from "@/components/AdSenseBanner";
import { Check, X } from "lucide-react";

const calculatePasswordStrength = (password: string): { strength: number; level: string; color: string } => {
  if (!password) return { strength: 0, level: 'none', color: 'bg-muted' };
  
  let strength = 0;
  // Length check
  if (password.length >= 8) strength++;
  if (password.length >= 12) strength++;
  if (password.length >= 16) strength++;
  
  // Character variety
  if (/[a-z]/.test(password)) strength++;
  if (/[A-Z]/.test(password)) strength++;
  if (/[0-9]/.test(password)) strength++;
  if (/[^a-zA-Z0-9]/.test(password)) strength++;
  
  strength = Math.min(strength, 4);
  
  if (strength <= 1) return { strength: 1, level: 'weak', color: 'bg-red-500' };
  if (strength <= 2) return { strength: 2, level: 'fair', color: 'bg-yellow-500' };
  if (strength <= 3) return { strength: 3, level: 'good', color: 'bg-blue-500' };
  return { strength: 4, level: 'strong', color: 'bg-green-500' };
};

export default function AuthPage() {
  const { theme } = useTheme();
  const [isSignUp, setIsSignUp] = useState(false);
  const [login, setLogin] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [registrationOpen, setRegistrationOpen] = useState(false);

  useEffect(() => {
    fetch(`${getApiUrl()}/config`)
      .then((res) => res.json())
      .then((config) => setRegistrationOpen(config.registrationOpen === true))
      .catch(() => setRegistrationOpen(false));
  }, []);
  const { language } = useLanguage();
  const { login: authLogin, register, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  const passwordStrength = calculatePasswordStrength(password);
  const passwordsMatch = !isSignUp || password === confirmPassword;
  const isPasswordValid = isSignUp ? (password.length >= 10 && passwordsMatch) : true;
  const passwordStrengthLabel = {
    weak: t('password_strength_weak', language),
    fair: t('password_strength_fair', language),
    good: t('password_strength_good', language),
    strong: t('password_strength_strong', language),
  }[passwordStrength.level as 'weak' | 'fair' | 'good' | 'strong'] || passwordStrength.level;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    try {
      if (isSignUp) {
        if (!name) {
          setError(t('name_required', language));
          return;
        }
        if (password.length < 10) {
          setError(t('password_min_length', language));
          return;
        }
        if (!passwordsMatch) {
          setError(t('passwords_not_match', language));
          return;
        }
        await register(login, name, password);
      } else {
        await authLogin(login, password);
      }
      setLocation("/projects");
    } catch (err: any) {
      setError(err.message || t('an_error_occurred', language));
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-muted/30 p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md"
      >
        <div className="flex justify-center mb-8">
          <img
            src="/images/mockingbird-logo.svg"
            alt="Mockingbird"
            className={theme === "dark" ? "h-24 w-auto invert" : "h-24 w-auto"}
          />
        </div>

        <Card className="border-border/50 shadow-xl shadow-black/5">
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl font-bold">
              {isSignUp ? t('signup', language) : t('welcome_back', language)}
            </CardTitle>
            <CardDescription>
              {isSignUp
                ? t('create_account_desc', language)
                : t('enter_credentials', language)}
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              {isSignUp && (
                <div className="space-y-2">
                  <Label htmlFor="name">{t('name', language)}</Label>
                  <Input 
                    id="name"
                    type="text"
                    placeholder={t('your_name', language)}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="bg-muted/30"
                    required
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="login">Login</Label>
                <Input 
                  id="login"
                  type="text"
                  placeholder={t('username_or_email_placeholder', language)}
                  value={login}
                  onChange={(e) => setLogin(e.target.value)}
                  className="bg-muted/30"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">{t('password', language)}</Label>
                <Input 
                  id="password"
                  type="password"
                  placeholder={isSignUp ? t('password_min_length', language) : t('your_password', language)}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-muted/30"
                  required
                />
                {isSignUp && password && (
                  <div className="space-y-2">
                    <div className="flex gap-1">
                      {[1, 2, 3, 4].map((i) => (
                        <div
                          key={i}
                          className={`h-2 flex-1 rounded-full transition-colors ${
                            i <= passwordStrength.strength ? passwordStrength.color : 'bg-muted'
                          }`}
                        />
                      ))}
                    </div>
                    <p className={`text-xs font-medium ${
                      passwordStrength.level === 'weak' ? 'text-red-600 dark:text-red-400' :
                      passwordStrength.level === 'fair' ? 'text-yellow-600 dark:text-yellow-400' :
                      passwordStrength.level === 'good' ? 'text-blue-600 dark:text-blue-400' :
                      'text-green-600 dark:text-green-400'
                    }`}>
                      {t('password_strength', language)}: {passwordStrengthLabel}
                    </p>
                  </div>
                )}
              </div>

              {isSignUp && (
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">{t('confirm_password_signup', language)}</Label>
                  <Input 
                    id="confirmPassword"
                    type="password"
                    placeholder={t('confirm_password_signup_placeholder', language)}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="bg-muted/30"
                    required
                  />
                  {confirmPassword && (
                    <div className="flex items-center gap-2 text-sm">
                      {passwordsMatch ? (
                        <>
                          <Check className="h-4 w-4 text-green-600 dark:text-green-400" />
                          <span className="text-green-600 dark:text-green-400">{t('passwords_match', language)}</span>
                        </>
                      ) : (
                        <>
                          <X className="h-4 w-4 text-red-600 dark:text-red-400" />
                          <span className="text-red-600 dark:text-red-400">{t('passwords_not_match', language)}</span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              {error && <div className="p-3 bg-red-100 dark:bg-red-950/30 text-red-700 dark:text-red-400 rounded-lg text-sm">{error}</div>}
            </CardContent>
            <CardFooter>
              <Button 
                type="submit" 
                className="w-full shadow-lg shadow-primary/20 hover:shadow-primary/30" 
                disabled={isLoading || !isPasswordValid}
              >
                {isLoading ? (isSignUp ? t('creating_account', language) : t('signing_in', language)) : (isSignUp ? t('sign_up', language) : t('sign_in', language))}
              </Button>
            </CardFooter>
          </form>
        </Card>
        
        {registrationOpen && (
          <button
            type="button"
            onClick={() => {
              setIsSignUp(!isSignUp);
              setError("");
              setPassword("");
              setConfirmPassword("");
            }}
            className="w-full mt-6 text-center text-sm text-muted-foreground hover:text-primary transition-colors"
          >
            {isSignUp ? t('already_have_account', language) : t('dont_have_account', language)}
          </button>
        )}

        <AdSenseBanner />
      </motion.div>
    </div>
  );
}
