import { Suspense, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { CalendarDays, House, KanbanSquare, LogOut, Mail, Menu, Search, Settings, UserRound, Users } from "lucide-react";
import RouteFallback from "@/components/common/RouteFallback";
import UserAvatarMenu from "@/components/common/UserAvatarMenu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { useLogout } from "@/hooks/auth/useLogout";
import { useDashboard } from "@/hooks/pipeline/usePipeline";
import Logo from "./Logo";
import Toaster from "./Toaster";

const NAV = [
  { to: "/dashboard", label: "Home", icon: House, tour: "nav-dashboard" },
  { to: "/people", label: "People", icon: Users, tour: "nav-people" },
  { to: "/messages", label: "Messages", icon: Mail, tour: "nav-messages" },
  { to: "/pipeline", label: "Pipeline", icon: KanbanSquare, tour: "nav-pipeline" },
  { to: "/meetings", label: "Meetings", icon: CalendarDays, tour: "nav-meetings" },
];
const FOOT = [
  { to: "/profile", label: "My background", icon: UserRound, tour: "nav-profile" },
  { to: "/settings", label: "Settings", icon: Settings, tour: "nav-settings" },
];

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { data } = useDashboard();
  const { mutate: logout, isPending: isLoggingOut } = useLogout();
  const counts: Record<string, number | undefined> = {
    "/messages": data?.readyToSend.count || undefined,
    "/pipeline": data ? Object.values(data.funnel).reduce((a, b) => a + (b ?? 0), 0) || undefined : undefined,
  };
  const item = (n: (typeof NAV)[number]) => (
    <NavLink
      key={n.to}
      to={n.to}
      onClick={onNavigate}
      data-tour={n.tour}
      className={({ isActive }) =>
        `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors ${isActive ? "bg-sidebar-accent font-medium text-foreground" : "text-foreground/80 hover:bg-sidebar-accent/60 hover:text-foreground"}`
      }
    >
      <n.icon className="size-[18px] shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" strokeWidth={1.8} />
      <span className="flex-1">{n.label}</span>
      {counts[n.to] ? <span key={counts[n.to]} className="text-sm tabular-nums text-muted-foreground animate-in zoom-in-50 fade-in duration-300">{counts[n.to]}</span> : null}
    </NavLink>
  );
  return (
    <div className="flex h-full flex-col px-4 pt-6 pb-5">
      <div className="px-2">
        <UserAvatarMenu accountHref="/settings" accountLabel="Settings" align="start" />
        <p className="mt-4 text-[22px] font-bold tracking-tight">openReach</p>
      </div>
      <NavLink
        to="/people"
        onClick={onNavigate}
        className="group mt-5 flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] text-foreground/80 transition-colors hover:bg-sidebar-accent/60 hover:text-foreground"
      >
        <Search className="size-[18px] transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" strokeWidth={1.8} /> Search people
      </NavLink>
      <p className="mt-5 mb-1.5 px-3 text-[13px] text-muted-foreground">Outreach</p>
      <nav className="flex flex-col gap-0.5">{NAV.map(item)}</nav>
      <p className="mt-5 mb-1.5 px-3 text-[13px] text-muted-foreground">You</p>
      <nav className="flex flex-col gap-0.5">{FOOT.map(item)}</nav>
      <button
        type="button"
        onClick={() => logout()}
        disabled={isLoggingOut}
        className="group mt-auto flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] text-foreground/80 transition-colors hover:bg-sidebar-accent/60 hover:text-foreground disabled:cursor-default disabled:opacity-60"
      >
        <LogOut className="size-[18px] shrink-0 transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={1.8} />
        {isLoggingOut ? "Logging out…" : "Log out"}
      </button>
    </div>
  );
}

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  // Keyed by the top-level section, so /people -> /people/:id keeps the page and only a real page change animates.
  const section = useLocation().pathname.split("/")[1];
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <div className="pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-center">
        <div className="absolute inset-x-0 top-0 h-[3px] bg-peach-tag" />
        <span className="relative hidden rounded-b-xl bg-peach-tag px-4 py-1 text-xs font-semibold text-peach-ink sm:inline">Test mode · every email comes to you</span>
      </div>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
        <NavList />
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72 bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <NavList onNavigate={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/85 px-4 pt-[3px] backdrop-blur lg:hidden">
          <button className="text-foreground" onClick={() => setOpen(true)} aria-label="Open navigation">
            <Menu className="size-5" />
          </button>
          <Logo />
        </header>
        <main className="flex-1 px-4 pt-8 pb-10 sm:px-6 lg:px-12 lg:pt-14">
          <Suspense fallback={<RouteFallback />}>
            <div key={section} className="animate-in fade-in slide-in-from-bottom-2 fill-mode-backwards duration-300 ease-out">
              <Outlet />
            </div>
          </Suspense>
        </main>
      </div>
      <Toaster />
    </div>
  );
}
