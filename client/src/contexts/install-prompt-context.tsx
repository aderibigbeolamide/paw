import { createContext, useContext, useState, useEffect, ReactNode } from "react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt(): Promise<void>;
}

interface InstallPromptContextType {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  wasRecentlyDismissed: boolean;
  showInstallPrompt: () => void;
  dismissInstallPrompt: () => void;
  markAsInstalled: () => void;
  clearInstallPrompt: () => void;
}

const InstallPromptContext = createContext<InstallPromptContextType | undefined>(undefined);

// Check if device is iOS
const isIOS = () => {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || 
         (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
};

// Check if app is already installed
const isAppInstalled = () => {
  return window.matchMedia('(display-mode: standalone)').matches ||
         (window.navigator as any).standalone === true ||
         localStorage.getItem('pwa-installed') === 'true';
};

// Check if prompt was recently dismissed
const checkRecentlyDismissed = () => {
  const dismissedTime = localStorage.getItem('pwa-dismissed-time');
  if (!dismissedTime) return false;
  
  const dismissedDate = new Date(dismissedTime);
  const now = new Date();
  const daysSinceDismissed = (now.getTime() - dismissedDate.getTime()) / (1000 * 60 * 60 * 24);
  
  return daysSinceDismissed < 7; // Don't show again for 7 days
};

interface InstallPromptProviderProps {
  children: ReactNode;
}

export function InstallPromptProvider({ children }: InstallPromptProviderProps) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [wasRecentlyDismissed, setWasRecentlyDismissed] = useState(false);

  useEffect(() => {
    // Check initial states
    const installed = isAppInstalled();
    const dismissed = checkRecentlyDismissed();
    setIsInstalled(installed);
    setWasRecentlyDismissed(dismissed);

    const beforeInstallHandler = (e: Event) => {
      // Prevent the mini-infobar from appearing on mobile
      e.preventDefault();
      // Stash the event so it can be triggered later
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const appInstalledHandler = () => {
      setIsInstalled(true);
      localStorage.setItem('pwa-installed', 'true');
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', beforeInstallHandler);
    window.addEventListener('appinstalled', appInstalledHandler);

    return () => {
      window.removeEventListener('beforeinstallprompt', beforeInstallHandler);
      window.removeEventListener('appinstalled', appInstalledHandler);
    };
  }, []);

  const showInstallPrompt = () => {
    // This will be handled by the component that consumes this context
  };

  const dismissInstallPrompt = () => {
    setWasRecentlyDismissed(true);
    localStorage.setItem('pwa-dismissed-time', new Date().toISOString());
    // Clear the prompt to avoid stale events
    setDeferredPrompt(null);
  };

  const markAsInstalled = () => {
    setIsInstalled(true);
    localStorage.setItem('pwa-installed', 'true');
  };

  const clearInstallPrompt = () => {
    setDeferredPrompt(null);
  };

  const value: InstallPromptContextType = {
    deferredPrompt,
    isInstalled,
    wasRecentlyDismissed,
    showInstallPrompt,
    dismissInstallPrompt,
    markAsInstalled,
    clearInstallPrompt,
  };

  return (
    <InstallPromptContext.Provider value={value}>
      {children}
    </InstallPromptContext.Provider>
  );
}

export function useInstallPrompt() {
  const context = useContext(InstallPromptContext);
  if (context === undefined) {
    throw new Error('useInstallPrompt must be used within an InstallPromptProvider');
  }
  return context;
}

// Hook to check if app can be installed
export function useCanInstall() {
  const { deferredPrompt, isInstalled, wasRecentlyDismissed } = useInstallPrompt();
  
  // Show install prompt for ALL users who are not in PWA mode and haven't dismissed recently
  const canInstall = !isInstalled && !wasRecentlyDismissed;
  
  return {
    canInstall,
    isIOS: isIOS(),
    hasPrompt: !!deferredPrompt,
    isInBrowser: !isAppInstalled(), // Helper to know if user is in browser vs PWA
  };
}