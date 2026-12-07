import { useEffect } from "react";
import { useRouteError } from "react-router-dom";
import Pebble from "@/components/app/Pebble";
import { Button } from "@/components/ui/button";

/** Shown when a page crashes or its code can't be loaded, instead of the router's developer screen. */
export default function ErrorPage() {
  const error = useRouteError();
  useEffect(() => console.error(error), [error]);

  return (
    <main className="flex min-h-svh flex-col items-center justify-center bg-background p-6 text-center">
      <Pebble tone="sky" mood="calm" className="size-20" />
      <h1 className="mt-6 text-3xl font-bold tracking-[-0.03em]">This page didn't load</h1>
      <p className="mt-2 max-w-sm text-[15px] leading-relaxed text-muted-foreground">openReach may have just been updated. Reload to get the latest version.</p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Button type="button" onClick={() => window.location.reload()}>Reload</Button>
        <Button type="button" variant="outline" onClick={() => window.location.assign("/")}>Go to home page</Button>
      </div>
    </main>
  );
}
