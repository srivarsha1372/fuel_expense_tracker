import { z } from 'zod'

const email = z.string().trim().min(1, 'Enter your email').pipe(z.email('Enter a valid email address'))

export const signInSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
})

export const newPasswordField = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Include at least one letter and one number')

export const signUpSchema = z.object({ email, password: newPasswordField })

export const forgotSchema = z.object({ email })

export const resetPasswordSchema = z
  .object({ password: newPasswordField, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ['confirm'], message: 'Passwords don’t match' })

export type SignInValues = z.infer<typeof signInSchema>
export type SignUpValues = z.infer<typeof signUpSchema>
export type ForgotValues = z.infer<typeof forgotSchema>
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>
