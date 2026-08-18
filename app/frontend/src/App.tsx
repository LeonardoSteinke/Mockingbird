import { Switch, Route, Redirect } from "wouter";
import { lazy, Suspense } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useTheme } from "@/hooks/use-theme";
import { useAuth } from "@/hooks/use-auth";
import { useClearCacheOnAuthChange } from "@/hooks/use-clear-cache-on-auth";
const AuthPage = lazy(() => import("@/pages/Auth"));
const ProjectsPage = lazy(() => import("@/pages/Projects"));
const EmulatorPage = lazy(() => import("@/pages/Emulator"));
const NotFound = lazy(() => import("@/pages/not-found"));

function RootRedirect() {
  const { user } = useAuth();
  if (user) {
    return <Redirect to="/projects" />;
  }
  return <AuthPage />;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={RootRedirect} />
      <Route path="/auth" component={AuthPage} />
      <Route path="/projects" component={ProjectsPage} />
      <Route path="/project/:id" component={EmulatorPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function AppContent() {
  useTheme();
  useClearCacheOnAuthChange();
  return (
    <TooltipProvider>
      <Toaster />
      <Suspense fallback={<div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>}>
        <Router />
      </Suspense>
    </TooltipProvider>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  );
}

export default App;
