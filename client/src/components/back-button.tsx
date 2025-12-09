import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";

interface BackButtonProps {
  onClick?: () => void;
  className?: string;
  variant?: "default" | "outline" | "ghost" | "link" | "destructive" | "secondary";
  size?: "default" | "sm" | "lg" | "icon";
  fallbackPath?: string;
}

export default function BackButton({ 
  onClick, 
  className = "", 
  variant = "ghost", 
  size = "sm",
  fallbackPath = "/home"
}: BackButtonProps) {
  const [, setLocation] = useLocation();

  const handleBack = () => {
    if (onClick) {
      onClick();
    } else {
      // Check if there's history to go back to and we're not at the first page
      if (window.history.length > 1 && document.referrer.includes(window.location.origin)) {
        window.history.back();
      } else {
        // Fallback to a safe default route
        setLocation(fallbackPath);
      }
    }
  };

  return (
    <Button
      variant={variant}
      size={size}
      onClick={handleBack}
      className={`flex items-center space-x-2 ${className}`}
      data-testid="button-back"
      aria-label="Go back"
    >
      <ArrowLeft className="w-4 h-4" aria-hidden="true" />
      <span>Back</span>
    </Button>
  );
}