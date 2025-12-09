import { Home, Search, User, UserCircle, LogOut, Shield } from "lucide-react";
import { useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export default function BottomNavigation() {
  const [location, setLocation] = useLocation();
  const { user, logout } = useAuth();

  const handleHomeClick = () => {
    if (location === "/home") {
      // Already on home page - scroll to top and refresh
      window.scrollTo({ top: 0, behavior: 'smooth' });
      // Dispatch custom event for home page to refresh
      window.dispatchEvent(new CustomEvent('home-refresh'));
    } else {
      // Navigate to home page
      setLocation("/home");
    }
  };

  const navItems = [
    { icon: Home, label: "Home", path: "/home", testId: "nav-home", onClick: handleHomeClick },
    { icon: Search, label: "Search", path: "/search", testId: "nav-search" },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 sm:hidden z-40" data-testid="bottom-navigation">
      <div className="flex items-center justify-around py-2">
        {navItems.map(({ icon: Icon, label, path, testId, onClick }) => (
          <button
            key={path}
            onClick={() => onClick ? onClick() : setLocation(path)}
            className={`flex flex-col items-center py-2 px-3 transition-colors ${
              location === path ? "text-viewlimit-primary" : "text-gray-600"
            }`}
            data-testid={testId}
          >
            <Icon className="w-6 h-6" />
            <span className="text-xs mt-1">{label}</span>
          </button>
        ))}
        
        {/* Profile Dropdown for Mobile */}
        {user && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="flex flex-col items-center py-2 px-3 h-auto hover:bg-transparent"
                data-testid="nav-profile"
              >
                <div className="w-6 h-6 bg-viewlimit-secondary rounded-full flex items-center justify-center overflow-hidden">
                  {user.avatar ? (
                    <img 
                      src={user.avatar} 
                      alt={user.username}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-4 h-4 text-white" />
                  )}
                </div>
                <span className="text-xs mt-1 text-gray-600">Profile</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel className="font-normal">
                <div className="flex flex-col space-y-1">
                  <p className="text-sm font-medium leading-none">{user.username}</p>
                  <p className="text-xs leading-none text-muted-foreground">
                    {user.email}
                  </p>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setLocation("/profile")}
                data-testid="menu-profile"
              >
                <UserCircle className="mr-2 h-4 w-4" />
                <span>Profile</span>
              </DropdownMenuItem>
              {user.isAdmin && (
                <DropdownMenuItem
                  onClick={() => setLocation("/admin")}
                  data-testid="menu-admin"
                >
                  <Shield className="mr-2 h-4 w-4" />
                  <span>Admin</span>
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => {
                  logout();
                  setLocation("/");
                }}
                className="text-red-600 focus:text-red-600"
                data-testid="menu-logout"
              >
                <LogOut className="mr-2 h-4 w-4" />
                <span>Log out</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </nav>
  );
}
