import React, { useEffect, useState } from "react";
import { useGetProfile } from "@/hooks/auth/useGetProfile";
import { clearUserQueries } from "@/lib/queryClient";
import { useAuthStore } from "@/store/auth.store";
import { useServerStore } from "@/store/server.store";
import Pebble from "@/components/app/Pebble";

interface AuthLoaderProps {
  children: React.ReactNode;
}


const AuthLoader: React.FC<AuthLoaderProps> = ({ children }) => {
  const { data, isSuccess, isError, isLoading } = useGetProfile();
  const setUser = useAuthStore((state) => state.setUser);
  const clearAuth = useAuthStore((state) => state.clearAuth);
  const isBootstrapped = useAuthStore((state) => state.isBootstrapped);
  const isServerWaking = useServerStore((state) => state.status === "waking");

  // The splash covers the whole page, which is right for a second or two but not for the minute a
  // sleeping server can take: the page's skeletons and the wake-up notice should be visible
  // instead. Once revealed it stays revealed, so the page never unmounts back to the splash.
  const [isRevealed, setIsRevealed] = useState(false);
  if (isServerWaking && !isRevealed) setIsRevealed(true);


  useEffect(() => {
    if (isSuccess && data?.data) {
      setUser({
        id: data?.data?.user?.id,
        name: data?.data?.user?.name,
        email: data?.data?.user?.email,
        avatar: data?.data?.user?.avatar,
        role: data?.data?.user?.role,
      });
    } else if (isError) {
      clearAuth();
      // No session resolved on this load — anything cached for a previous one goes with it.
      clearUserQueries();
    }
  }, [isSuccess, isError, data, setUser, clearAuth]);

  if (!isBootstrapped && isLoading && !isRevealed) {
    return (
      <div className="fixed inset-0 z-9999 flex select-none flex-col items-center justify-center overflow-hidden bg-background p-6 text-center text-foreground">
        <div className="relative mb-8 animate-in fade-in zoom-in-90 duration-500">
          <Pebble tone="sky" mood="grin" className="size-24 animate-float" />
          <img src="/logo.svg" alt="" className="absolute -right-2 -bottom-1 size-9 rounded-full border-2 border-background bg-card p-1 shadow-card" />
        </div>

        <div className="max-w-md space-y-3 animate-in fade-in slide-in-from-bottom-2 fill-mode-backwards duration-500 [animation-delay:120ms]">
          <h1 className="text-4xl font-bold tracking-[-0.03em] text-foreground md:text-5xl">
            open<span className="text-primary">Reach</span>
          </h1>
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            Cold email the founders you actually have a reason to write to.
          </p>
        </div>

        <div className="mt-10 w-40 animate-in fade-in fill-mode-backwards duration-500 [animation-delay:240ms] md:w-56">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full w-2/5 rounded-full bg-linear-to-r from-[#7cc9f3] to-[#0e93d8] animate-[server-notice-slide_1.4s_ease-in-out_infinite]" />
          </div>
          <p className="mt-3 text-[13px] text-muted-foreground">Loading your workspace…</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default AuthLoader;
