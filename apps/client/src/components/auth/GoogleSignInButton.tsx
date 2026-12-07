import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useGoogleLogin } from "@/hooks/auth/useGoogleLogin";
import { GOOGLE_CLIENT_ID } from "@/constants/env";
import type { GoogleCredentialResponse } from "@/lib/google/google";
import { loadGoogleSdk } from "@/lib/google/loadGsi";



function isGoogleSdkReady(): boolean {
  return Boolean(window.google?.accounts?.id);
}

function initializeGoogleSignIn(
  buttonContainer: HTMLDivElement,
  onCredential: (response: GoogleCredentialResponse) => void
): void {
  if (!isGoogleSdkReady()) {
    return;
  }

  window.google!.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: onCredential,
    auto_select: false,
    error_callback: (error: unknown) => {
      console.error("[Google Identity Services Error]:", error);
    },
  });

  window.google!.accounts.id.renderButton(buttonContainer, {
    theme : "filled_blue",
    size: "medium",
    text: "continue_with",
    shape: "rectangular",
    width: buttonContainer.clientWidth || 300,
  });
}

const ConfiguredGoogleSignInButton = () => {
  const buttonRef = useRef<HTMLDivElement>(null);
  const { mutate: loginWithGoogle, isPending, isSuccess, error } = useGoogleLogin();
  const [sdk, setSdk] = useState<"loading" | "ready" | "failed">("loading");
  // After the account picker closes, our server still has to verify the token and open a session,
  // which takes a few seconds. Cover Google's button meanwhile so the page never looks stuck.
  const signingIn = isPending || isSuccess;

  useEffect(() => {
    const handleCredentialResponse = (response: GoogleCredentialResponse) => {
      if (response.credential) {
        loginWithGoogle(response.credential);
      }
    };

    let cancelled = false;

    loadGoogleSdk()
      .then(() => {
        if (!cancelled && buttonRef.current) {
          initializeGoogleSignIn(buttonRef.current, handleCredentialResponse);
          setSdk("ready");
        }
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setSdk("failed");
      });

    return () => {
      cancelled = true;
    };
  }, [loginWithGoogle]);

  return (
    <div className="w-full">
      <div className="relative w-full" aria-busy={signingIn || sdk === "loading"}>
        <div ref={buttonRef} className={`flex w-full transition-opacity duration-200 ${signingIn ? "pointer-events-none opacity-0" : "opacity-100"}`} style={{ minHeight: "36px" }} />
        {sdk === "loading" && (
          <div className="absolute inset-0 flex items-center justify-center gap-2 rounded-md border bg-card text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Loading Google sign-in…
          </div>
        )}
        {signingIn && (
          <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 rounded-md bg-[#1a73e8] text-sm font-medium text-white animate-in fade-in duration-200">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Signing you in…
          </div>
        )}
      </div>
      {sdk === "failed" && <p role="alert" className="mt-2 text-xs text-destructive">Google sign-in couldn't load. Check your connection or use email and password.</p>}
      {error && !isPending && <p role="alert" className="mt-2 text-xs text-destructive">{error.message || "Google sign-in failed. Please try again."}</p>}
    </div>
  );
};


/*

┌─────────────┐         ┌──────────────┐         ┌─────────────┐
│   Browser   │◄───────►│    Google    │         │  Your API   │
│  (React)    │         │   Servers    │         │  (Express)  │
└──────┬──────┘         └──────────────┘         └──────┬──────┘
       │                                                  │
       │  1. User clicks "Sign in with Google"            │
       │  2. Google shows account picker, user confirms   │
       │  3. Google hands browser a signed "ID token"     │
       │     (a piece of proof, like a sealed envelope)   │
       │                                                  │
       │  4. Browser forwards that sealed envelope ───────►
       │                                                  │
       │                          5. Your server asks Google:
       │                             "is this envelope real?"
       │                                                  │
       │                          6. Google confirms it's real
       │                             and hands back what's inside
       │                                                  │
       │  7. Server creates a session + login cookies      │
       │  8. Browser is now logged in ◄────────────────────

       */

export const GoogleSignInButton = () => (GOOGLE_CLIENT_ID ? <ConfiguredGoogleSignInButton /> : null);

export default GoogleSignInButton;
