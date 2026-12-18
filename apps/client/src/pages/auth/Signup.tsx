import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff } from "lucide-react";
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { AlertType } from "@/types";
import { useRegister } from "@/hooks/auth/useRegister";
import { AlertPopup } from "@/components/ui/alert-popup";
import { LoadingDots } from "@/components/ui/loading-dots";
import GoogleSignInButton from "@/components/auth/GoogleSignInButton";
import Squiggle from "@/components/auth/Squiggle";


const Signup = () => {
    const navigate = useNavigate();
    const [showPassword, setShowPassword] = useState(false);
    const [email, setEmail] = useState("");
    const [name, setName] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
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

    const { mutate: register, isPending } = useRegister();

    const handleSubmit = (e: React.SubmitEvent<HTMLFormElement>) => {
        e.preventDefault();
        register(
            {
                name, email, password, confirmPassword
            }, {
            onSuccess: (response) => {
                setPopup({
                    isOpen: true,
                    type: "success",
                    title: response?.data?.title || "Account created",
                    description: response?.data?.message || "Check your email, and your spam folder too."
                })
            },
            onError: (error) => {
                setPopup({
                    isOpen: true,
                    type: "error",
                    title: "Error Occured",
                    description: error.errors?.[0]?.message || error.message || "Please try again after some time"
                })
            }
        }
        )

    }



    return (
        <div className="w-full max-w-md">
            <div className="rounded-[28px] border bg-card px-6 py-10 shadow-card sm:px-12 sm:py-12">
                <h1 className="text-center text-4xl font-bold tracking-[-0.03em]">Sign up</h1>
                <p className="mt-2 text-center text-[15px] text-muted-foreground">Find the founders you share something with.</p>
                <form onSubmit={handleSubmit} className="mt-9 flex flex-col gap-5">
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="name" className="text-[15px] font-medium">Name</Label>
                        <Input id="name" onChange={(e) => setName(e.target.value)} value={name} type="text" placeholder="Ananya Rao" className="h-12 text-[15px]" />
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="email" className="text-[15px] font-medium">Email</Label>
                        <Input id="email" onChange={(e) => setEmail(e.target.value)} value={email} type="email" placeholder="you@example.com" className="h-12 text-[15px]" />
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="password" className="text-[15px] font-medium">Password</Label>
                        <div className="relative">
                            <Input id="password" onChange={(e) => setPassword(e.target.value)} value={password} type={showPassword ? "text" : "password"} placeholder="At least 8 characters" className="h-12 pr-12 text-[15px]" />
                            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute top-1/2 right-3 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label={showPassword ? "Hide password" : "Show password"}>
                                {showPassword ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
                            </button>
                        </div>
                    </div>
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="confirm" className="text-[15px] font-medium">Confirm password</Label>
                        <Input id="confirm" onChange={(e) => setConfirmPassword(e.target.value)} value={confirmPassword} type={showPassword ? "text" : "password"} placeholder="Type it again" className="h-12 text-[15px]" />
                    </div>
                    <Button type="submit" disabled={isPending} className="mt-2 h-12 w-full text-base">
                        {isPending ? <LoadingDots /> : "Create account"}
                    </Button>
                    <GoogleSignInButton />
                    <p className="text-center text-sm leading-relaxed text-muted-foreground">openReach starts in test mode: every email comes to you until live sending is turned on.</p>
                </form>
                <Squiggle />
                <button type="button" onClick={() => navigate("/login")} className="mx-auto block text-[17px] font-medium text-muted-foreground hover:text-foreground">
                    Already have an account?
                </button>
            </div>
            <AlertPopup
                isOpen={popup.isOpen}
                type={popup.type}
                title={popup.title}
                description={popup.description}
                // After signing up there's nothing left to do here until the email link is opened, so closing
                // the message (or 8 seconds) leads to the main page. An error stays on the form.
                actionLabel={popup.type === "success" ? "Go to home page" : "Close"}
                autoCloseDuration={popup.type === "success" ? 8000 : undefined}
                onClose={() => {
                    setPopup((prev) => ({ ...prev, isOpen: false }));
                    if (popup.type === "success") navigate("/", { replace: true });
                }}
                onAction={popup.onAction}
            />
        </div>
    )
}

export default Signup;
