import { Suspense } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import PublicRoute from "./components/auth/PublicRoute";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import AuthShell from "./components/layout/AuthShell";
import AppLayout from "./components/app/AppLayout";
import ErrorPage from "./components/common/ErrorPage";
import RouteFallback from "./components/common/RouteFallback";
import {
    Dashboard,
    ForgotPassword,
    Landing,
    Meetings,
    Messages,
    People,
    Pipeline,
    Profile,
    ResetPassword,
    Settings,
    Signin,
    Signup,
    VerifyEmail,
} from "./pages/lazyPages";

export const router = createBrowserRouter([
    {
        errorElement: <ErrorPage />,
        children: [
            // The landing page sends a signed-in user straight to the dashboard.
            { path: "/", element: <Suspense fallback={<RouteFallback />}><Landing /></Suspense> },

            // Guest-only routes (redirects to the dashboard when the user IS logged in).
            {
                element: <PublicRoute />,
                children: [
                    {
                        element: <AuthShell />,
                        children: [
                            { path: "login", element: <Signin /> },
                            { path: "register", element: <Signup /> },
                            { path: "forgot-password", element: <ForgotPassword /> },
                            { path: "password/forgot", element: <Navigate to="/forgot-password" replace /> },
                            { path: "auth/verify/:token", element: <VerifyEmail /> },
                            { path: "password/reset/:token", element: <ResetPassword /> },
                        ],
                    },
                ],
            },

            // The app (requires login). Every route's data is scoped to the signed-in user by the API.
            {
                element: <ProtectedRoute />,
                children: [
                    {
                        element: <AppLayout />,
                        children: [
                            { path: "dashboard", element: <Dashboard /> },
                            { path: "profile", element: <Profile /> },
                            { path: "onboarding", element: <Navigate to="/profile" replace /> },
                            { path: "people", element: <People /> },
                            { path: "people/:founderId", element: <People /> },
                            { path: "messages", element: <Messages /> },
                            { path: "messages/:draftId", element: <Messages /> },
                            { path: "pipeline", element: <Pipeline /> },
                            { path: "meetings", element: <Meetings /> },
                            { path: "settings", element: <Settings /> },
                        ],
                    },
                ],
            },

            { path: "*", element: <Navigate to="/" replace /> },
        ],
    },
]);
