import { useLocation } from "wouter";
import { Shield, LogOut, Settings, User, Clock, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useGetMe, useLogout } from "@workspace/api-client-react";
import { clearToken } from "@/lib/auth";

export default function DashboardPage() {
  const [, navigate] = useLocation();

  const meQuery = useGetMe({ query: { queryKey: ["getMe"] } });

  const logoutMutation = useLogout({
    mutation: {
      onSuccess: () => {
        clearToken();
        navigate("/");
      },
    },
  });

  const handleLogout = () => {
    logoutMutation.mutate(undefined as any);
  };

  if (meQuery.isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!meQuery.data) {
    navigate("/");
    return null;
  }

  const user = meQuery.data;

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card border-b border-border px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield className="w-6 h-6 text-primary" />
          <span className="font-bold text-foreground">SentinelGuard</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">{user.username}</span>
          <Button variant="ghost" size="sm" onClick={handleLogout}>
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-6 py-12 space-y-6">
        <div className="text-center space-y-2">
          <div className="flex justify-center">
            <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
              <User className="w-8 h-8 text-primary" />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-foreground">Welcome back, {user.username}</h1>
          <p className="text-muted-foreground text-sm">{user.email}</p>
        </div>

        <div className="bg-card border border-border rounded-xl p-6 space-y-4">
          <h2 className="font-semibold text-foreground">Account Details</h2>
          <div className="space-y-3">
            <div className="flex items-center justify-between py-2 border-b border-border">
              <span className="text-sm text-muted-foreground">Username</span>
              <span className="text-sm font-medium text-foreground">{user.username}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-border">
              <span className="text-sm text-muted-foreground">Email</span>
              <span className="text-sm font-medium text-foreground">{user.email}</span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-border">
              <span className="text-sm text-muted-foreground">Role</span>
              <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${user.role === "admin" ? "bg-primary/10 text-primary" : "bg-secondary text-secondary-foreground"}`}>
                {user.role.toUpperCase()}
              </span>
            </div>
            <div className="flex items-center justify-between py-2">
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock className="w-3.5 h-3.5" />
                Last login
              </div>
              <span className="text-sm font-medium text-foreground">
                {user.lastLogin ? new Date(user.lastLogin).toLocaleString() : "—"}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-green-50 border border-green-200 rounded-xl p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-green-100 border border-green-200 flex items-center justify-center">
              <Shield className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="font-semibold text-green-800">Your account is secure</p>
              <p className="text-xs text-green-600 mt-0.5">Login passed all fraud detection checks</p>
            </div>
          </div>
        </div>

        {user.role === "admin" && (
          <button
            onClick={() => navigate("/admin")}
            className="w-full bg-card border border-border rounded-xl p-5 flex items-center justify-between hover:bg-accent transition-colors group"
            data-testid="btn-admin-panel"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                <Settings className="w-5 h-5 text-primary" />
              </div>
              <div className="text-left">
                <p className="font-semibold text-foreground">Security Admin Panel</p>
                <p className="text-xs text-muted-foreground mt-0.5">Threat map, incidents, rules, simulation</p>
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-foreground transition-colors" />
          </button>
        )}
      </main>
    </div>
  );
}
