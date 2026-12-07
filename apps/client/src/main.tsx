import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import queryClient from "@/lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import QueryDevtools from "@/components/common/QueryDevtools";
import ServerWakeNotice from "@/components/common/ServerWakeNotice";
import "./App.css";
import App from "./App.tsx";
import { reloadOnNewVersion } from "@/lib/reloadOnNewVersion";

reloadOnNewVersion();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <QueryDevtools />
      <ServerWakeNotice />
      <App />
    </QueryClientProvider>
  </StrictMode>
);
