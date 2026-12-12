import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useAuth } from '@/app/providers/auth'
import { Button, buttonVariants } from '@/components/ui/button'
import { Field, Input } from '@/components/ui/form-controls'
import { useToast } from '@/components/ui/toast'
import { AuthLayout, FormMessage } from './auth-layout'
import { resetPasswordSchema, type ResetPasswordValues } from './schema'

/** Landing page for the password-reset email link (session comes from the link). */
export default function ResetPasswordPage() {
  const { status, updatePassword } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { password: '', confirm: '' } })

  if (status === 'loading') return <AuthLayout title="Reset password" subtitle="Checking your link…">{null}</AuthLayout>

  if (status === 'signedOut') {
    return (
      <AuthLayout title="Link expired" subtitle="This reset link is invalid or has already been used.">
        <Link to="/login" className={buttonVariants({ block: true, size: 'lg' })}>
          Back to sign in
        </Link>
      </AuthLayout>
    )
  }

  const onSubmit = async ({ password }: ResetPasswordValues) => {
    setFormError(null)
    try {
      await updatePassword(password)
      toast('Password updated')
      navigate('/', { replace: true })
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not update your password.')
    }
  }

  return (
    <AuthLayout title="Choose a new password">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        {formError && <FormMessage tone="error">{formError}</FormMessage>}
        <Field label="New password" error={errors.password?.message} hint="At least 8 characters, with a letter and a number.">
          {(p) => <Input {...p} {...register('password')} type="password" autoComplete="new-password" />}
        </Field>
        <Field label="Confirm password" error={errors.confirm?.message}>
          {(p) => <Input {...p} {...register('confirm')} type="password" autoComplete="new-password" />}
        </Field>
        <Button type="submit" size="lg" block loading={isSubmitting}>
          Update password
        </Button>
      </form>
    </AuthLayout>
  )
}
