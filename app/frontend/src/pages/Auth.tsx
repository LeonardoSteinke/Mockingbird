import { useState } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, t } from "@/hooks/use-language";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Terminal } from "lucide-react";
import { motion } from "framer-motion";

export default function AuthPage() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [login, setLogin] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const { language } = useLanguage();
  const { login: authLogin, register, isLoading } = useAuth();
  const [, setLocation] = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    try {
      if (isSignUp) {
        if (!name) {
          setError(t('name_required', language));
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
          <div className="flex items-center gap-3 text-primary">
            <div className="p-3 bg-primary/10 rounded-xl">
              <Terminal className="h-8 w-8" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Mockingbird</h1>
          </div>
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-muted/30"
                  required
                />
              </div>

              {error && <div className="p-3 bg-red-100 text-red-700 rounded-lg text-sm">{error}</div>}
            </CardContent>
            <CardFooter>
              <Button 
                type="submit" 
                className="w-full shadow-lg shadow-primary/20 hover:shadow-primary/30" 
                disabled={isLoading}
              >
                {isLoading ? (isSignUp ? t('creating_account', language) : t('signing_in', language)) : (isSignUp ? t('sign_up', language) : t('sign_in', language))}
              </Button>
            </CardFooter>
          </form>
        </Card>
        
        <button
          type="button"
          onClick={() => {
            setIsSignUp(!isSignUp);
            setError("");
          }}
          className="w-full mt-6 text-center text-sm text-muted-foreground hover:text-primary transition-colors"
        >
          {isSignUp ? t('already_have_account', language) : t('dont_have_account', language)}
        </button>
      </motion.div>
    </div>
  );
}
