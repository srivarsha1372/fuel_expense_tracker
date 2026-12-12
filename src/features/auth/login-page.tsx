import { useState } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { useAuth } from '@/app/providers/auth'
import { Button } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form-controls'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { AuthLayout, FormMessage } from './auth-layout'
import { forgotSchema, signInSchema, signUpSchema, type ForgotValues, type SignInValues } from './schema'

type Mode = 'signIn' | 'signUp' | 'forgot'

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong. Please try again.')

export default function LoginPage() {
  const { status } = useAuth()
  const location = useLocation()
  const [mode, setMode] = useState<Mode>('signIn')
  const [sentTo, setSentTo] = useState<{ email: string; kind: 'confirm' | 'reset' } | null>(null)

  if (status === 'signedIn') {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from !== '/login' ? from : '/'} replace />
  }

  if (sentTo) {
    return (
      <AuthLayout title="Check your email" subtitle={`We sent a link to ${sentTo.email}.`}>
        <div className="flex flex-col items-center rounded-lg border bg-card px-5 py-8 text-center">
          <MailCheck className="size-10 text-primary" aria-hidden />
          <p className="mt-3 text-[15px]">
            {sentTo.kind === 'confirm'
              ? 'Open the link to confirm your account, then sign in.'
              : 'Open the link on this device to choose a new password.'}
          </p>
        </div>
        <Button variant="ghost" block className="mt-4" onClick={() => { setSentTo(null); setMode('signIn') }}>
          Back to sign in
        </Button>
      </AuthLayout>
    )
  }

  if (mode === 'forgot') {
    return (
      <AuthLayout title="Reset password" subtitle="We’ll email you a link to choose a new password.">
        <ForgotForm onSent={(email) => setSentTo({ email, kind: 'reset' })} onBack={() => setMode('signIn')} />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={mode === 'signIn' ? 'Welcome back' : 'Create your account'}
      subtitle="Track fuel, mileage and running costs for your motorcycle."
    >
      <SegmentedControl<Mode>
        label="Account"
        className="mb-5"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'signIn', label: 'Sign in' },
          { value: 'signUp', label: 'Create account' },
        ]}
      />
      <CredentialsForm
        key={mode}
        mode={mode}
        onNeedsConfirmation={(email) => setSentTo({ email, kind: 'confirm' })}
        onForgot={() => setMode('forgot')}
      />
    </AuthLayout>
  )
}

function CredentialsForm({
  mode,
  onNeedsConfirmation,
  onForgot,
}: {
  mode: 'signIn' | 'signUp'
  onNeedsConfirmation: (email: string) => void
  onForgot: () => void
}) {
  const { signIn, signUp } = useAuth()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(mode === 'signIn' ? signInSchema : signUpSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = async ({ email, password }: SignInValues) => {
    setFormError(null)
    try {
      if (mode === 'signIn') {
        await signIn(email, password)
      } else {
        const { needsConfirmation } = await signUp(email, password)
        if (needsConfirmation) onNeedsConfirmation(email)
      }
      // On success the auth listener updates status and <Navigate> takes over.
    } catch (e) {
      setFormError(errorMessage(e))
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {formError && <FormMessage tone="error">{formError}</FormMessage>}
      <Field label="Email" error={errors.email?.message}>
        {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} />}
      </Field>
      <Field
        label="Password"
        error={errors.password?.message}
        hint={mode === 'signUp' ? 'At least 8 characters, with a letter and a number.' : undefined}
      >
        {(p) => (
          <Input {...p} {...register('password')} type="password" autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'} />
        )}
      </Field>
      <Button type="submit" size="lg" block loading={isSubmitting}>
        {mode === 'signIn' ? 'Sign in' : 'Create account'}
      </Button>
      {mode === 'signIn' && (
        <Button variant="link" block onClick={onForgot} className="h-11">
          Forgot password?
        </Button>
      )}
    </form>
  )
}

function ForgotForm({ onSent, onBack }: { onSent: (email: string) => void; onBack: () => void }) {
  const { sendPasswordReset } = useAuth()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: '' } })

  const onSubmit = async ({ email }: ForgotValues) => {
    setFormError(null)
    try {
      await sendPasswordReset(email)
      onSent(email)
    } catch (e) {
      setFormError(errorMessage(e))
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {formError && <FormMessage tone="error">{formError}</FormMessage>}
      <Field label="Email" error={errors.email?.message}>
        {(p) => <Input {...p} {...register('email')} type="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} />}
      </Field>
      <Button type="submit" size="lg" block loading={isSubmitting}>
        Send reset link
      </Button>
      <Button variant="ghost" block onClick={onBack}>
        Back to sign in
      </Button>
    </form>
  )
}
