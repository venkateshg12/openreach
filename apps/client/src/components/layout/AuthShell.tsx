import { Suspense } from "react";
import { Link, Outlet } from "react-router-dom";
import RouteFallback from "@/components/common/RouteFallback";
import Logo from "@/components/app/Logo";

// Auth pages have no layout of their own, so they need the Suspense boundary a layout would provide.
const AuthShell = () => (
  <main className="flex min-h-screen flex-col items-center bg-background px-4 pt-10 pb-8 sm:pt-14">
    <div className="flex w-full flex-1 items-start justify-center sm:items-center">
      <Suspense fallback={<RouteFallback />}>
        <Outlet />
      </Suspense>
    </div>
    <Link to="/" className="mt-12 flex flex-col items-center gap-1.5">
      <Logo />
      <span className="text-sm text-muted-foreground">Open-source cold email</span>
    </Link>
  </main>
);

export default AuthShell;
