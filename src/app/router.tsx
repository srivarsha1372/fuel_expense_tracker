import { lazy } from 'react'
import { createBrowserRouter, Link } from 'react-router'
import { MapPinOff } from 'lucide-react'
import { AppShell } from '@/components/layout/app-shell'
import { EmptyState } from '@/components/ui/feedback'
import { buttonVariants } from '@/components/ui/button'
import { ActiveMotorcycleProvider } from '@/app/providers/active-motorcycle'
import { RequireAuth } from '@/features/auth/require-auth'
import DashboardPage from '@/features/dashboard/dashboard-page'

// Home ships in the main bundle; other screens load on demand (forms share a validation chunk).
const LoginPage = lazy(() => import('@/features/auth/login-page'))
const ResetPasswordPage = lazy(() => import('@/features/auth/reset-password-page'))
const FuelEntryPage = lazy(() => import('@/features/fuel/fuel-entry-page'))
const FuelHistoryPage = lazy(() => import('@/features/fuel/fuel-history-page'))
const ExpensesPage = lazy(() => import('@/features/expenses/expenses-page'))
const ExpenseEntryPage = lazy(() => import('@/features/expenses/expense-entry-page'))
const AnalyticsPage = lazy(() => import('@/features/analytics/analytics-page'))
const GaragePage = lazy(() => import('@/features/garage/garage-page'))
const MotorcycleFormPage = lazy(() => import('@/features/garage/motorcycle-form-page'))

function NotFound() {
  return (
    <div className="pt-safe pt-16">
      <EmptyState
        icon={MapPinOff}
        title="Page not found"
        description="That page doesn’t exist."
        action={<Link to="/" className={buttonVariants()}>Go home</Link>}
      />
    </div>
  )
}

function ProtectedLayout() {
  return (
    <RequireAuth>
      <ActiveMotorcycleProvider>
        <AppShell />
      </ActiveMotorcycleProvider>
    </RequireAuth>
  )
}

export const router = createBrowserRouter([
  { path: 'login', element: <LoginPage /> },
  { path: 'reset-password', element: <ResetPasswordPage /> },
  {
    element: <ProtectedLayout />,
    children: [
      { index: true, element: <DashboardPage /> },
      { path: 'fuel', element: <FuelHistoryPage /> },
      { path: 'fuel/new', element: <FuelEntryPage /> },
      { path: 'fuel/:id/edit', element: <FuelEntryPage /> },
      { path: 'expenses', element: <ExpensesPage /> },
      { path: 'expenses/new', element: <ExpenseEntryPage /> },
      { path: 'analytics', element: <AnalyticsPage /> },
      { path: 'garage', element: <GaragePage /> },
      { path: 'garage/new', element: <MotorcycleFormPage /> },
      { path: 'garage/:id/edit', element: <MotorcycleFormPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])

