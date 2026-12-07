// Every page loads its code on first visit, so a cold first paint downloads far less JavaScript. The
// layouts wrap their <Outlet /> in <Suspense> while a chunk loads.
// Kept in a .ts file so router.tsx stays free of component declarations (react-refresh lint rule).
import { lazy } from "react";

export const Signin = lazy(() => import("./auth/Signin"));
export const Signup = lazy(() => import("./auth/Signup"));
export const ForgotPassword = lazy(() => import("./auth/ForgotPassword"));
export const VerifyEmail = lazy(() => import("./auth/VerifyEmail"));
export const ResetPassword = lazy(() => import("./auth/ResetPassword"));
export const Landing = lazy(() => import("./Landing"));
export const Dashboard = lazy(() => import("./app/Dashboard"));
export const Profile = lazy(() => import("./app/Profile"));
export const People = lazy(() => import("./app/People"));
export const Messages = lazy(() => import("./app/Messages"));
export const Pipeline = lazy(() => import("./app/Pipeline"));
export const Meetings = lazy(() => import("./app/Meetings"));
export const Settings = lazy(() => import("./app/Settings"));
