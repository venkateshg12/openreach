import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLogin } from "@/hooks/auth/useLogin";
import { AlertPopup } from "@/components/ui/alert-popup";
import { LoadingDots } from "@/components/ui/loading-dots";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import Squiggle from "@/components/auth/Squiggle";
import { GOOGLE_CLIENT_ID } from "@/constants/env";
import type { AlertType, FailureResponse } from "@/types";


const Signin = () => {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [popup, setPopup] = useState<{
    isOpen: boolean,
    type: AlertType,
    title: string,
    description: string,
    onAction?: () => void;
  }>({
    isOpen: false,
    type: "info",
    title: "",
    description: ""
  })


  const { mutate: signIn, isPending } = useLogin();

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    signIn({
      email,
      password,
    }, {
      onError: (error: FailureResponse) => {
        setPopup({
          isOpen: true,
          type: "error",
          title: "Error Occurred",
          description:
            error.errors?.[0]?.message || error.message || "Invalid credentials. Please try again.",
        });
      },
    }
    );
  }






  return (
    <div className="w-full max-w-md">
      <div className="rounded-[28px] border bg-card px-6 py-10 shadow-card sm:px-12 sm:py-12">
        <h1 className="text-center text-4xl font-bold tracking-[-0.03em]">Sign in</h1>
        <p className="mt-2 text-center text-[15px] text-muted-foreground">Welcome back to openReach.</p>
        <form onSubmit={handleSubmit} className="mt-9 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email" className="text-[15px] font-medium">Email</Label>
            <Input id="email" onChange={(e) => setEmail(e.target.value)} value={email} type="email" placeholder="you@example.com" className="h-12 text-[15px]" required />
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="password" className="text-[15px] font-medium">Password</Label>
              <button type="button" onClick={() => navigate("/password/forgot")} className="text-sm font-medium text-primary hover:underline">
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Input id="password" onChange={(e) => setPassword(e.target.value)} value={password} type={showPassword ? "text" : "password"} placeholder="Your password" className="h-12 pr-12 text-[15px]" required />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label={showPassword ? "Hide password" : "Show password"}>
                {showPassword ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
              </button>
            </div>
          </div>
          <Button type="submit" disabled={isPending} className="mt-2 h-12 w-full text-base">
            {isPending ? <LoadingDots /> : "Sign in"}
          </Button>
          {GOOGLE_CLIENT_ID ? (
            <div className="flex items-center gap-3 text-sm text-muted-foreground">
              <div className="h-px flex-1 bg-border" /> or <div className="h-px flex-1 bg-border" />
            </div>
          ) : null}
          <GoogleSignInButton />
        </form>
        <Squiggle />
        <button type="button" onClick={() => navigate("/register")} className="mx-auto block text-[17px] font-medium text-muted-foreground hover:text-foreground">
          New here? Create an account
        </button>
      </div>
      <AlertPopup
        isOpen={popup.isOpen}
        type={popup.type}
        title={popup.title}
        description={popup.description}
        onClose={() => setPopup((prev) => ({ ...prev, isOpen: false }))}
        onAction={popup.onAction}
      />
    </div >
  )
}

export default Signin;
