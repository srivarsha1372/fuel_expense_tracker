import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { ThemeProvider } from '@/app/providers/theme'
import { AuthProvider } from '@/app/providers/auth'
import { ConfigErrorScreen } from '@/app/config-error-screen'
import { ToastProvider } from '@/components/ui/toast'
import { SplashScreen } from '@/features/auth/require-auth'
import { RepositoryError, ValidationError, backend } from '@/services'
import { router } from '@/app/router'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      // Retry transient failures only; validation and permission errors won't fix themselves.
      retry: (count, error) =>
        count < 2 && !(error instanceof ValidationError) && !(error instanceof RepositoryError && !error.retryable),
    },
    // Fail fast offline instead of silently pausing; offline queueing arrives with the offline phase.
    mutations: { networkMode: 'always', retry: false },
  },
})

const root = createRoot(document.getElementById('root')!)

if (backend.configError) {
  root.render(
    <StrictMode>
      <ThemeProvider>
        <ConfigErrorScreen message={backend.configError.message} />
      </ThemeProvider>
    </StrictMode>,
  )
} else {
  root.render(
    <StrictMode>
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider>
            <ToastProvider>
              <Suspense fallback={<SplashScreen />}>
                <RouterProvider router={router} />
              </Suspense>
            </ToastProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </StrictMode>,
  )
}
