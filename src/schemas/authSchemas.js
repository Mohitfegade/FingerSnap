import { z } from 'zod'

const emailField = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  .email('Enter a valid email address.')

const strongPasswordField = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password must be 128 characters or fewer.')
  .refine((val) => /[a-zA-Z]/.test(val) && /\d/.test(val), {
    message: 'Include at least one letter and one number.',
  })

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Enter your password.'),
})

const passwordMatchWhen = (payload) =>
  typeof payload.value?.password === 'string' &&
  typeof payload.value?.confirmPassword === 'string' &&
  payload.value.confirmPassword.length > 0

const newPasswordMatchWhen = (payload) =>
  typeof payload.value?.newPassword === 'string' &&
  typeof payload.value?.confirmPassword === 'string' &&
  payload.value.confirmPassword.length > 0

export const signupSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Enter your full name (at least 2 characters).')
      .max(80, 'Full name must be 80 characters or fewer.'),
    email: emailField,
    password: strongPasswordField,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
    acceptTerms: z.literal(true, {
      error: 'Accept the Terms of Use and Privacy Policy to continue.',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
    when: passwordMatchWhen,
  })

export const forgotPasswordSchema = z.object({
  email: emailField,
})

export const resetPasswordSchema = z
  .object({
    password: strongPasswordField,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
    when: passwordMatchWhen,
  })

export const changePasswordSchema = z
  .object({
    newPassword: strongPasswordField,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
    when: newPasswordMatchWhen,
  })
