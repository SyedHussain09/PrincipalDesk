import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nextProvider } from "react-i18next";
import { localization, setDocumentLocale } from "@nizamhq/localization";
import { App } from "./app/App";
import { AuthProvider } from "./app/providers/AuthProvider";
import { WorkspaceProvider } from "./app/providers/WorkspaceProvider";
import { AppErrorBoundary } from "./components/AppErrorBoundary";
import "./styles/tokens.css";
import "./styles/global.css";
import "./styles/components.css";
import "./styles/layout.css";
import "./styles/today.css";
import "./styles/operations.css";
import "./styles/platform.css";
import "./styles/security.css";
import "./pwa";

setDocumentLocale("en");

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true
    }
  }
});

const root = document.getElementById("root");
if (!root) throw new Error("Application root is missing.");

createRoot(root).render(
  <StrictMode>
    <I18nextProvider i18n={localization}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AppErrorBoundary>
            <AuthProvider>
              <WorkspaceProvider>
                <App />
              </WorkspaceProvider>
            </AuthProvider>
          </AppErrorBoundary>
        </BrowserRouter>
      </QueryClientProvider>
    </I18nextProvider>
  </StrictMode>
);
