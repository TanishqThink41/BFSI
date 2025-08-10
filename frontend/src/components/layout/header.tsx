import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/hooks/use-auth";
import { UserCircle, LogOut } from "lucide-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";

export function Header() {
  return (
    <header className="bg-gradient-to-r from-[#1D72D1] to-[#6D3BF5] py-3 px-8">
      <div className="flex justify-between items-center">
        <Link href="/" className="text-white font-bold text-xl pl-2">
          Home
        </Link>
        <div className="flex items-center gap-4 mr-6">
          <UserButton />
        </div>
      </div>
    </header>
  );
}

// function LogoutButton() {
//   const { logoutMutation } = useAuth();
//   const [, navigate] = useLocation();

//   const handleLogout = async () => {
//     await logoutMutation.mutateAsync();
//     navigate("/auth");
//   };

//   return (
//     <Button
//       variant="ghost"
//       onClick={handleLogout}
//       className="text-gray-500 hover:text-gray-700 hover:bg-gray-100"
//       size="sm"
//     >
//       <LogOut className="h-4 w-4" />
//     </Button>
//   );
// }

function UserButton() {
  const { user, logoutMutation } = useAuth();
  const [, navigate] = useLocation();
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null); // Create a ref for the settings dropdown

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as HTMLElement)) {
        setShowSettings(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);
  const handleUserLogOut = () => {
    if (user) {
      logoutMutation.mutate();
    }
    navigate("/auth");
  };
  const handleSetup=()=>{
    navigate("/dashboard/setup", { replace: true });
    window.location.reload();
  }
  return (
    <div ref={settingsRef} className="relative">
      <button
        className="rounded-full bg-white p-1"
        onClick={() => setShowSettings((prev) => !prev)}
      >
        <UserCircle className="h-6 w-6 text-blue-600" />
      </button>
      {showSettings && (
        <div className="absolute -right-2 mt-1 bg-white border rounded shadow-lg py-1 px-3 z-[100]">
          <div className="w-4 h-4 rotate-45 -z-[10] absolute -top-[2px] right-4 bg-white"></div>
          <button
            onClick={handleUserLogOut}
            className="text-blue-600 font-semibold text-sm w-max"
          >
            Log out
          </button>
          <button
            onClick={handleSetup}
            className="text-blue-600 font-semibold text-sm w-max"
          >
            Setup 
          </button>
        </div>
      )}
    </div>
  );
}
