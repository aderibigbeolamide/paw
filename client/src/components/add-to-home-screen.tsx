import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Smartphone, X, Share } from "lucide-react";
import { useInstallPrompt, useCanInstall } from "@/contexts/install-prompt-context";
import { useAuth } from "@/lib/auth";

interface AddToHomeScreenProps {
  showAfterLogin?: boolean;
  onInstall?: () => void;
  onDismiss?: () => void;
}

export default function AddToHomeScreen({ showAfterLogin = false, onInstall, onDismiss }: AddToHomeScreenProps) {
  const { user } = useAuth();
  const { deferredPrompt, dismissInstallPrompt, markAsInstalled, clearInstallPrompt } = useInstallPrompt();
  const { canInstall, isIOS, hasPrompt, isInBrowser } = useCanInstall();
  const [showPrompt, setShowPrompt] = useState(false);
  const [showIOSInstructions, setShowIOSInstructions] = useState(false);
  const [showGenericInstructions, setShowGenericInstructions] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  // Auto-show prompt after login if conditions are met
  useEffect(() => {
    if (!showAfterLogin || !user || !canInstall) return;

    const timer = setTimeout(() => {
      if (hasPrompt) {
        setShowPrompt(true);
      } else if (isIOS) {
        setShowIOSInstructions(true);
      } else {
        setShowGenericInstructions(true);
      }
    }, 2000); // Delay to not overwhelm user immediately after login
    
    return () => clearTimeout(timer);
  }, [showAfterLogin, user, canInstall, hasPrompt, isIOS, isInBrowser]);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    setIsInstalling(true);
    
    try {
      // Show the install prompt
      await deferredPrompt.prompt();
      
      // Wait for the user to respond to the prompt
      const choiceResult = await deferredPrompt.userChoice;
      
      if (choiceResult.outcome === 'accepted') {
        console.log('User accepted the install prompt');
        markAsInstalled();
        onInstall?.();
      } else {
        console.log('User dismissed the install prompt');
        handleDismiss();
      }
    } catch (error) {
      console.error('Error during installation:', error);
    } finally {
      // Clear the prompt regardless of outcome to avoid stale events
      clearInstallPrompt();
      setIsInstalling(false);
      setShowPrompt(false);
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    setShowIOSInstructions(false);
    setShowGenericInstructions(false);
    dismissInstallPrompt();
    onDismiss?.();
  };

  const handleDialogClose = (open: boolean) => {
    if (!open) {
      // Treat modal close (via overlay/ESC) as dismissal
      handleDismiss();
    }
  };

  const handleIOSDialogClose = (open: boolean) => {
    if (!open) {
      // Treat modal close (via overlay/ESC) as dismissal for iOS too
      handleDismiss();
    }
  };

  const handleGenericDialogClose = (open: boolean) => {
    if (!open) {
      // Treat modal close (via overlay/ESC) as dismissal for generic too
      handleDismiss();
    }
  };

  // Don't render if conditions not met
  if (!canInstall || (showAfterLogin && !user)) {
    return null;
  }

  return (
    <>
      {/* Standard PWA Install Dialog */}
      <Dialog open={showPrompt} onOpenChange={handleDialogClose}>
        <DialogContent className="sm:max-w-md" data-testid="dialog-install-prompt">
          <DialogHeader>
            <div className="flex items-center space-x-2">
              <div className="w-10 h-10 bg-viewlimit-primary rounded-lg flex items-center justify-center">
                <Smartphone className="w-6 h-6 text-white" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold" data-testid="title-install-app">
                  Install Exusly
                </DialogTitle>
                <DialogDescription className="text-sm text-gray-600" data-testid="description-install-app">
                  Get the full app experience on your device
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          
          <div className="py-4">
            <div className="bg-gradient-to-r from-viewlimit-primary/10 to-purple-500/10 rounded-lg p-4">
              <h4 className="font-medium text-gray-900 mb-2">Why install?</h4>
              <ul className="space-y-2 text-sm text-gray-700">
                <li className="flex items-center space-x-2">
                  <div className="w-1.5 h-1.5 bg-viewlimit-primary rounded-full"></div>
                  <span>Access from your home screen</span>
                </li>
                <li className="flex items-center space-x-2">
                  <div className="w-1.5 h-1.5 bg-viewlimit-primary rounded-full"></div>
                  <span>Works offline</span>
                </li>
                <li className="flex items-center space-x-2">
                  <div className="w-1.5 h-1.5 bg-viewlimit-primary rounded-full"></div>
                  <span>Faster loading</span>
                </li>
                <li className="flex items-center space-x-2">
                  <div className="w-1.5 h-1.5 bg-viewlimit-primary rounded-full"></div>
                  <span>Push notifications</span>
                </li>
              </ul>
            </div>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={handleDismiss}
              className="w-full sm:w-auto"
              data-testid="button-dismiss-install"
            >
              <X className="w-4 h-4 mr-2" />
              Not Now
            </Button>
            <Button
              onClick={handleInstall}
              disabled={isInstalling}
              className="w-full sm:w-auto bg-viewlimit-primary hover:bg-viewlimit-primary/90"
              data-testid="button-install-app"
            >
              {isInstalling ? (
                <div className="flex items-center space-x-2">
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Installing...</span>
                </div>
              ) : (
                <div className="flex items-center space-x-2">
                  <Smartphone className="w-4 h-4" />
                  <span>Install App</span>
                </div>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* iOS Instructions Dialog */}
      <Dialog open={showIOSInstructions} onOpenChange={handleIOSDialogClose}>
        <DialogContent className="sm:max-w-md" data-testid="dialog-ios-install-instructions">
          <DialogHeader>
            <div className="flex items-center space-x-2">
              <div className="w-10 h-10 bg-viewlimit-primary rounded-lg flex items-center justify-center">
                <Share className="w-6 h-6 text-white" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold" data-testid="title-ios-install">
                  Add to Home Screen
                </DialogTitle>
                <DialogDescription className="text-sm text-gray-600" data-testid="description-ios-install">
                  Install Exusly on your iPhone or iPad
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          
          <div className="py-4">
            <div className="bg-gray-50 rounded-lg p-4 space-y-4">
              <h4 className="font-medium text-gray-900">Installation Steps:</h4>
              <ol className="space-y-3 text-sm text-gray-700">
                <li className="flex items-start space-x-3">
                  <span className="w-6 h-6 bg-viewlimit-primary text-white rounded-full flex items-center justify-center text-xs font-medium">1</span>
                  <div>
                    <span className="block">Tap the </span>
                    <div className="inline-flex items-center space-x-1 bg-blue-100 text-blue-800 px-2 py-1 rounded text-xs mt-1">
                      <Share className="w-3 h-3" />
                      <span>Share</span>
                    </div>
                    <span className="block">button in Safari</span>
                  </div>
                </li>
                <li className="flex items-start space-x-3">
                  <span className="w-6 h-6 bg-viewlimit-primary text-white rounded-full flex items-center justify-center text-xs font-medium">2</span>
                  <span>Scroll down and select "Add to Home Screen"</span>
                </li>
                <li className="flex items-start space-x-3">
                  <span className="w-6 h-6 bg-viewlimit-primary text-white rounded-full flex items-center justify-center text-xs font-medium">3</span>
                  <span>Tap "Add" to install the app</span>
                </li>
              </ol>
            </div>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={handleDismiss}
              className="w-full sm:w-auto"
              data-testid="button-dismiss-ios-install"
            >
              <X className="w-4 h-4 mr-2" />
              Not Now
            </Button>
            <Button
              onClick={handleDismiss}
              className="w-full sm:w-auto bg-viewlimit-primary hover:bg-viewlimit-primary/90"
              data-testid="button-ios-got-it"
            >
              Got It
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Generic Install Instructions Dialog (for browsers without beforeinstallprompt) */}
      <Dialog open={showGenericInstructions} onOpenChange={handleGenericDialogClose}>
        <DialogContent className="sm:max-w-md" data-testid="dialog-generic-install-instructions">
          <DialogHeader>
            <div className="flex items-center space-x-2">
              <div className="w-10 h-10 bg-viewlimit-primary rounded-lg flex items-center justify-center">
                <Smartphone className="w-6 h-6 text-white" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold" data-testid="title-generic-install">
                  Install Exusly
                </DialogTitle>
                <DialogDescription className="text-sm text-gray-600" data-testid="description-generic-install">
                  Get the app on your device for a better experience
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          
          <div className="py-4">
            <div className="bg-gradient-to-r from-viewlimit-primary/10 to-purple-500/10 rounded-lg p-4 space-y-4">
              <h4 className="font-medium text-gray-900">How to install:</h4>
              <div className="space-y-3 text-sm text-gray-700">
                <div className="flex items-start space-x-3">
                  <span className="w-6 h-6 bg-viewlimit-primary text-white rounded-full flex items-center justify-center text-xs font-medium">1</span>
                  <span>Open your browser menu (⋮ or ≡)</span>
                </div>
                <div className="flex items-start space-x-3">
                  <span className="w-6 h-6 bg-viewlimit-primary text-white rounded-full flex items-center justify-center text-xs font-medium">2</span>
                  <span>Look for "Add to Home Screen" or "Install App"</span>
                </div>
                <div className="flex items-start space-x-3">
                  <span className="w-6 h-6 bg-viewlimit-primary text-white rounded-full flex items-center justify-center text-xs font-medium">3</span>
                  <span>Follow the prompts to install Exusly</span>
                </div>
              </div>
              
              <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                <p className="text-xs text-blue-800">
                  <strong>Tip:</strong> Installing the app gives you faster access, offline support, and a native app experience!
                </p>
              </div>
            </div>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              onClick={handleDismiss}
              className="w-full sm:w-auto"
              data-testid="button-dismiss-generic-install"
            >
              <X className="w-4 h-4 mr-2" />
              Not Now
            </Button>
            <Button
              onClick={handleDismiss}
              className="w-full sm:w-auto bg-viewlimit-primary hover:bg-viewlimit-primary/90"
              data-testid="button-generic-got-it"
            >
              Got It
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}