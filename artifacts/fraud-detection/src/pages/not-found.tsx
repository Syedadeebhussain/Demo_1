import { Link } from "wouter";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="text-center space-y-4">
        <div className="flex justify-center">
          <ShieldAlert className="w-16 h-16 text-muted-foreground" />
        </div>
        <h1 className="text-3xl font-bold text-foreground">404</h1>
        <p className="text-muted-foreground">Page not found</p>
        <Link href="/">
          <Button>Return to Login</Button>
        </Link>
      </div>
    </div>
  );
}
