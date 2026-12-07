import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useForgotPassword } from "@/hooks/auth/useForgotPassword";
import { AlertPopup } from "@/components/ui/alert-popup";
import { LoadingDots } from "@/components/ui/loading-dots";
import Squiggle from "@/components/auth/Squiggle";
import type { AlertType, FailureResponse } from "@/types";

const ForgotPassword = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [popup, setPopup] = useState<{
    isOpen: boolean;
    type: AlertType;
    title: string;
    description: string;
    onAction?: () => void;
  }>({
    isOpen: false,
    type: "info",
    title: "",
    description: "",
  });

  const { mutate: sendResetEmail, isPending } = useForgotPassword();

  const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email.trim()) return;

    sendResetEmail(email.trim(), {
      onSuccess: (response) => {
        setPopup({
          isOpen: true,
          type: "success",
          title: "Email Sent",
          description: response?.data?.message || "Password reset link sent to your email. Please check your spam folder too.",
          onAction: () => {
            navigate("/login");
          },
        });
      },
      onError: (error: FailureResponse) => {
        const errorMsg = error?.errors?.[0]?.message || "Something went wrong. Please try again.";
        setPopup({
          isOpen: true,
          type: "error",
          title: "Error Occurred",
          description: errorMsg,
        });
      },
    });
  };

  return (
    <div className="w-full max-w-md">
      <div className="rounded-[28px] border bg-card px-6 py-10 shadow-card sm:px-12 sm:py-12">
        <h1 className="text-center text-4xl font-bold tracking-[-0.03em]">Reset password</h1>
        <p className="mt-2 text-center text-[15px] text-muted-foreground">We'll email you a link to choose a new one.</p>
        <form onSubmit={handleSubmit} className="mt-9 flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="email" className="text-[15px] font-medium">Email</Label>
            <Input id="email" onChange={(e) => setEmail(e.target.value)} value={email} type="email" placeholder="you@example.com" className="h-12 text-[15px]" required />
          </div>
          <Button type="submit" disabled={isPending} className="mt-2 h-12 w-full text-base">
            {isPending ? <LoadingDots /> : "Send reset link"}
          </Button>
        </form>
        <Squiggle />
        <button type="button" onClick={() => navigate("/login")} className="mx-auto block text-[17px] font-medium text-muted-foreground hover:text-foreground">
          Back to sign in
        </button>
      </div>
      <AlertPopup
        isOpen={popup.isOpen}
        type={popup.type}
        title={popup.title}
        description={popup.description}
        onClose={() => {
          setPopup((prev) => ({ ...prev, isOpen: false }));
          if (popup.type === "success") {
            navigate("/login");
          }
        }}
      />
    </div>
  );
};

export default ForgotPassword;
