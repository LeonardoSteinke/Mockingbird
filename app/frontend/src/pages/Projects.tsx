import { useAuth } from "@/hooks/use-auth";
import { useLanguage, t } from "@/hooks/use-language";
import { useProjects } from "@/hooks/use-projects";
import { CreateProjectDialog } from "@/components/CreateProjectDialog";
import { ProfileDialog } from "@/components/ProfileDialog";
import { LanguageSelector } from "@/components/LanguageSelector";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import { 
  FolderGit2, 
  ArrowRight, 
  LogOut, 
  Activity,
  Clock,
  ShieldAlert
} from "lucide-react";
import { useTheme } from "@/hooks/use-theme";

export default function ProjectsPage() {
  const { user, logout } = useAuth();
  const { language } = useLanguage();
  const { data: projects, isLoading } = useProjects();
  const [, setLocation] = useLocation();

  if (!user) {
    setLocation("/");
    return null;
  }

  const container = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const item = {
    hidden: { opacity: 0, y: 20 },
    show: { opacity: 1, y: 0 }
  };

  return (
    <div className="min-h-screen bg-muted/10">
      {/* Header */}
      <header className="border-b bg-background/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/images/mockingbird-logo.svg"
              alt="Mockingbird"
                className={`h-12 w-auto ${useTheme().theme === "dark" ? "invert" : ""}`}
                        
            />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">{t('logged_in_as', language)} <span className="text-foreground font-medium">{user.name}</span></span>
            <LanguageSelector />
            <ProfileDialog />
            <Button variant="ghost" size="sm" onClick={() => { logout(); setLocation("/"); }}>
              <LogOut className="h-4 w-4 mr-2" />
              {t('sign_out', language)}
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-3xl font-bold tracking-tight">{t('your_projects', language)}</h2>
            <p className="text-muted-foreground mt-2">{t('manage_monitor_api', language)}</p>
          </div>
          <CreateProjectDialog />
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-48 rounded-xl bg-muted/20 animate-pulse" />
            ))}
          </div>
        ) : (
          <motion.div 
            variants={container}
            initial="hidden"
            animate="show"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {projects?.length === 0 ? (
              <div className="col-span-full flex flex-col items-center justify-center py-24 text-center border-2 border-dashed rounded-xl bg-muted/5">
                <div className="p-4 bg-muted rounded-full mb-4">
                  <FolderGit2 className="h-8 w-8 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-semibold">{t('no_projects_yet', language)}</h3>
                <p className="text-muted-foreground max-w-sm mt-2 mb-6">{t('create_first_project', language)}</p>
                <CreateProjectDialog />
              </div>
            ) : (
              projects?.map((project) => (
                <motion.div key={project.id} variants={item}>
                  <Link href={`/project/${project.id}`} className="block group h-full">
                    <Card className="h-full transition-all duration-300 hover:shadow-xl hover:shadow-primary/5 hover:-translate-y-1 border-border/60 hover:border-primary/50 cursor-pointer overflow-hidden">
                      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary/50 to-primary/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                      <CardHeader>
                        <CardTitle className="flex items-center justify-between">
                          <span className="truncate">{project.name}</span>
                          <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                        </CardTitle>
                        <CardDescription className="line-clamp-2 min-h-[40px]">
                          {project.description || t('no_description_provided', language)}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-border/50">
                          <div className="flex flex-col items-center gap-1 p-2 rounded bg-muted/30">
                            <Activity className="h-4 w-4 text-emerald-500" />
                            <span className="text-[10px] uppercase font-bold text-muted-foreground">{t('active', language)}</span>
                          </div>
                          <div className="flex flex-col items-center gap-1 p-2 rounded bg-muted/30">
                            <Clock className="h-4 w-4 text-blue-500" />
                            <span className="text-[10px] uppercase font-bold text-muted-foreground">{t('real_time', language)}</span>
                          </div>
                          <div className="flex flex-col items-center gap-1 p-2 rounded bg-muted/30">
                            <ShieldAlert className="h-4 w-4 text-amber-500" />
                            <span className="text-[10px] uppercase font-bold text-muted-foreground">{t('mock', language)}</span>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </motion.div>
              ))
            )}
          </motion.div>
        )}
      </main>
    </div>
  );
}
