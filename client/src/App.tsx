import { Switch, Route, useLocation } from "wouter";
import { useEffect } from "react";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthContext, useAuthState, useAuth } from "@/lib/auth";
import { InstallPromptProvider } from "@/contexts/install-prompt-context";
import NotFound from "@/pages/not-found";
import Home from "@/pages/home";
import AuthPage from "@/pages/auth";
import ProfilePage from "@/pages/profile";
import UserProfilePage from "@/pages/user-profile";
import ForgotPassword from "@/pages/forgot-password";
import ResetPassword from "@/pages/reset-password";
import Admin from "@/pages/admin";
import SearchPage from "@/pages/search";

// Protected Route Component
function ProtectedRoute({ component: Component, ...props }: { component: React.ComponentType<any>, [key: string]: any }) {
  const { user } = useAuth();
  
  if (!user) {
    return <AuthPage />;
  }
  
  return <Component {...props} />;
}

// Public Route Component (only for auth-related pages)
function PublicRoute({ component: Component, redirectTo = "/home", ...props }: { component: React.ComponentType<any>, redirectTo?: string, [key: string]: any }) {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  
  useEffect(() => {
    if (user) {
      setLocation(redirectTo);
    }
  }, [user, redirectTo, setLocation]);
  
  if (user) {
    return null;
  }
  
  return <Component {...props} />;
}

function Router() {
  return (
    <Switch>
      {/* Index route - Auth page for unauthenticated users */}
      <Route path="/" component={(props) => <PublicRoute component={AuthPage} {...props} />} />
      
      {/* Auth routes - only accessible when not logged in */}
      <Route path="/auth" component={(props) => <PublicRoute component={AuthPage} {...props} />} />
      <Route path="/signin" component={(props) => <PublicRoute component={AuthPage} {...props} />} />
      <Route path="/signup" component={(props) => <PublicRoute component={AuthPage} {...props} />} />
      <Route path="/forgot-password" component={(props) => <PublicRoute component={ForgotPassword} redirectTo="/home" {...props} />} />
      <Route path="/reset-password" component={(props) => <PublicRoute component={ResetPassword} redirectTo="/home" {...props} />} />
      
      {/* Protected routes - require authentication */}
      <Route path="/home" component={(props) => <ProtectedRoute component={Home} {...props} />} />
      <Route path="/search" component={(props) => <ProtectedRoute component={SearchPage} {...props} />} />
      <Route path="/profile" component={(props) => <ProtectedRoute component={ProfilePage} {...props} />} />
      <Route path="/profile/:userId" component={(props) => <ProtectedRoute component={UserProfilePage} {...props} />} />
      <Route path="/admin" component={(props) => <ProtectedRoute component={Admin} {...props} />} />

      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const authState = useAuthState();

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authState}>
        <InstallPromptProvider>
          <TooltipProvider>
            <Toaster />
            <Router />
          </TooltipProvider>
        </InstallPromptProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

export default App;