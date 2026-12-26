import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertCircle,
  CheckCircle2,
  LogOut,
  Monitor,
  Moon,
  RefreshCw,
  Save,
  Sun,
} from 'lucide-react'
import { PasswordInput } from '@/components/auth/PasswordInput'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select } from '@/components/ui/Input'
import { ROUTES } from '@/constants/routes'
import { useAuth } from '@/hooks/useAuth'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useProfile, useUpdateProfile } from '@/hooks/useProfile'
import { useTheme } from '@/hooks/useTheme'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/cn'
import { changePasswordSchema } from '@/schemas/authSchemas'
import { ORGANISER_TYPES, profileSchema } from '@/schemas/profileSchema'
import { mapAuthError } from '@/utils/authErrors'
import { formatEventDate, getInitials } from '@/utils/formatters'

const THEME_OPTIONS = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

export function SettingsPage() {
  useDocumentTitle('Settings', 'Manage your FingerSnap organiser profile, account, and theme.')

  const navigate = useNavigate()
  const { user, profile: authProfile, updatePassword, signOut } = useAuth()
  const {
    data: fetchedProfile,
    isLoading: isProfileLoading,
    isError: isProfileLoadError,
    error: profileLoadError,
    refetch: refetchProfile,
  } = useProfile()
  const updateProfile = useUpdateProfile()
  const { theme, themePreference, setTheme } = useTheme()
  const { addToast } = useToast()

  const profile = fetchedProfile ?? authProfile ?? null

  const [profileError, setProfileError] = useState('')
  const [profileSaved, setProfileSaved] = useState(false)
  const [passwordError, setPasswordError] = useState('')
  const [passwordSaved, setPasswordSaved] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)

  const hydratedProfileKeyRef = useRef('')

  const {
    register: registerProfile,
    handleSubmit: handleProfileSubmit,
    reset: resetProfile,
    formState: { errors: profileErrors, isDirty },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: '',
      phone: '',
      organisation_name: '',
      organiser_type: '',
    },
  })

  useEffect(() => {
    if (!profile && !user) return
    const key = `${user?.id || ''}:${profile?.updated_at || ''}:${profile?.full_name || ''}`
    if (hydratedProfileKeyRef.current === key) return
    hydratedProfileKeyRef.current = key

    resetProfile({
      full_name: profile?.full_name || user?.user_metadata?.full_name || '',
      phone: profile?.phone || '',
      organisation_name: profile?.organisation_name || '',
      organiser_type: profile?.organiser_type || '',
    })
  }, [profile, user, resetProfile])

  const {
    register: registerPassword,
    handleSubmit: handlePasswordSubmit,
    reset: resetPasswordForm,
    formState: { errors: passwordErrors, isSubmitting: isSavingPassword },
  } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { newPassword: '', confirmPassword: '' },
  })

  const onSaveProfile = async (values) => {
    if (!user?.id || updateProfile.isPending) return
    setProfileError('')
    setProfileSaved(false)
    try {
      const updated = await updateProfile.mutateAsync(values)
      hydratedProfileKeyRef.current = `${user.id}:${updated?.updated_at || ''}:${updated?.full_name || ''}`
      resetProfile({
        full_name: updated?.full_name || '',
        phone: updated?.phone || '',
        organisation_name: updated?.organisation_name || '',
        organiser_type: updated?.organiser_type || '',
      })
      setProfileSaved(true)
      addToast({ variant: 'success', title: 'Profile updated' })
    } catch (err) {
      setProfileError(mapAuthError(err, 'Could not update your profile. Please retry.'))
    }
  }

  const onChangePassword = async (values) => {
    if (isSavingPassword) return
    setPasswordError('')
    setPasswordSaved(false)
    try {
      await updatePassword(values.newPassword)
      resetPasswordForm()
      setPasswordSaved(true)
      addToast({ variant: 'success', title: 'Password updated' })
    } catch (err) {
      setPasswordError(mapAuthError(err, 'Could not update your password.'))
    }
  }

  const handleSignOut = async () => {
    if (isSigningOut) return
    setIsSigningOut(true)
    try {
      await signOut()
      addToast({ variant: 'info', title: 'Signed out' })
      navigate(ROUTES.home, { replace: true })
    } catch {
      addToast({ variant: 'error', title: 'Sign-out failed. Please retry.' })
      setIsSigningOut(false)
    }
  }

  const displayName =
    profile?.full_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Organiser'
  const initials = getInitials(displayName)
  const joinedDate = formatEventDate(profile?.created_at || user?.created_at)
  const isSavingProfile = updateProfile.isPending
  const organiserTypeLabel = ORGANISER_TYPES.find(
    (opt) => opt.value === profile?.organiser_type,
  )?.label

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="font-[var(--font-heading)] text-[clamp(1.65rem,3vw,2.15rem)] font-extrabold tracking-[-0.03em] text-ink">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-ink-secondary">
          Manage your organiser profile, account security, and workspace appearance.
        </p>
      </header>

      {/* Section 1: Profile */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
          <div className="flex min-w-0 items-center gap-4">
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary-light font-[var(--font-heading)] text-lg font-extrabold text-primary">
              {initials}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate font-[var(--font-heading)] text-lg font-bold text-ink">
                  {displayName}
                </h2>
                {organiserTypeLabel ? <Badge variant="neutral">{organiserTypeLabel}</Badge> : null}
              </div>
              <p className="truncate text-sm text-ink-secondary">{user?.email}</p>
            </div>
          </div>

          {isDirty ? (
            <Badge variant="warning">Unsaved changes</Badge>
          ) : profileSaved ? (
            <Badge variant="success">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Saved
            </Badge>
          ) : null}
        </div>

        {isProfileLoadError ? (
          <div
            role="alert"
            className="mt-5 flex flex-col gap-3 rounded-xl border border-error/25 bg-[var(--color-error-soft)] px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5 text-xs text-ink">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
              <p>{mapAuthError(profileLoadError, 'Could not refresh your profile details.')}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetchProfile()}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </Button>
          </div>
        ) : null}

        {profileError ? (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] px-4 py-3 text-xs text-ink"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
            <p>{profileError}</p>
          </div>
        ) : null}

        {profileSaved && !isDirty ? (
          <div
            role="status"
            className="mt-5 flex items-center gap-2 rounded-xl border border-success/25 bg-[var(--color-success-soft)] px-4 py-2.5 text-xs font-medium text-ink"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            Your profile changes have been saved.
          </div>
        ) : null}

        <form
          onSubmit={(event) => {
            void handleProfileSubmit(onSaveProfile)(event)
          }}
          className="mt-5 space-y-5"
          noValidate
        >
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field
              label="Full name"
              htmlFor="settings-name"
              error={profileErrors.full_name?.message}
            >
              <Input
                id="settings-name"
                disabled={isSavingProfile || isProfileLoading}
                error={profileErrors.full_name?.message}
                {...registerProfile('full_name')}
              />
            </Field>

            <Field
              label="Email address"
              htmlFor="settings-email"
              hint="Managed through Supabase Auth."
            >
              <Input id="settings-email" value={user?.email || ''} disabled readOnly />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Field
              label="Phone number (optional)"
              htmlFor="settings-phone"
              error={profileErrors.phone?.message}
            >
              <Input
                id="settings-phone"
                type="tel"
                placeholder="+91 98765 43210"
                disabled={isSavingProfile || isProfileLoading}
                error={profileErrors.phone?.message}
                {...registerProfile('phone')}
              />
            </Field>

            <Field label="Organiser type (optional)" htmlFor="settings-type">
              <Select
                id="settings-type"
                disabled={isSavingProfile || isProfileLoading}
                {...registerProfile('organiser_type')}
              >
                <option value="">Select type...</option>
                {ORGANISER_TYPES.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field
            label="Organisation or studio name (optional)"
            htmlFor="settings-org"
            error={profileErrors.organisation_name?.message}
          >
            <Input
              id="settings-org"
              placeholder="e.g. Pune Indie Collective"
              disabled={isSavingProfile || isProfileLoading}
              error={profileErrors.organisation_name?.message}
              {...registerProfile('organisation_name')}
            />
          </Field>

          <div className="flex justify-end border-t border-line pt-4">
            <Button type="submit" disabled={isSavingProfile || isProfileLoading || !isDirty}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {isSavingProfile ? 'Saving...' : 'Save changes'}
            </Button>
          </div>
        </form>
      </section>

      {/* Section 2: Account */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <h2 className="font-[var(--font-heading)] text-base font-bold text-ink">Account</h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Review your account membership, update your password, or sign out.
            </p>
          </div>
          {joinedDate ? (
            <Badge variant="neutral">Member since {joinedDate}</Badge>
          ) : null}
        </div>

        {/* Change password */}
        <div className="pt-5">
          <h3 className="text-sm font-semibold text-ink">Change password</h3>
          <p className="mt-1 text-xs text-ink-secondary">
            Must be at least 8 characters and include at least one letter and one number.
          </p>

          {passwordError ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-error/25 bg-[var(--color-error-soft)] px-4 py-3 text-xs text-ink"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-error" aria-hidden="true" />
              <p>{passwordError}</p>
            </div>
          ) : null}

          {passwordSaved ? (
            <div
              role="status"
              className="mt-4 flex items-center gap-2 rounded-xl border border-success/25 bg-[var(--color-success-soft)] px-4 py-2.5 text-xs font-medium text-ink"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              Password updated successfully.
            </div>
          ) : null}

          <form
            onSubmit={(event) => {
              void handlePasswordSubmit(onChangePassword)(event)
            }}
            className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2"
            noValidate
          >
            <Field
              label="New password"
              htmlFor="settings-new-password"
              error={passwordErrors.newPassword?.message}
            >
              <PasswordInput
                id="settings-new-password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                disabled={isSavingPassword}
                error={passwordErrors.newPassword?.message}
                {...registerPassword('newPassword')}
              />
            </Field>

            <Field
              label="Confirm new password"
              htmlFor="settings-confirm-password"
              error={passwordErrors.confirmPassword?.message}
            >
              <PasswordInput
                id="settings-confirm-password"
                autoComplete="new-password"
                placeholder="Re-enter password"
                disabled={isSavingPassword}
                error={passwordErrors.confirmPassword?.message}
                {...registerPassword('confirmPassword')}
              />
            </Field>

            <div className="flex justify-end sm:col-span-2">
              <Button type="submit" variant="outline" disabled={isSavingPassword}>
                {isSavingPassword ? 'Updating...' : 'Update password'}
              </Button>
            </div>
          </form>
        </div>

        {/* Sign out */}
        <div className="mt-6 flex flex-col gap-3 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-ink">Sign out</p>
            <p className="mt-0.5 text-xs text-ink-secondary">
              End your active session on this browser. Your saved drafts remain in your account.
            </p>
          </div>
          <Button
            variant="outline"
            disabled={isSigningOut}
            className="text-error hover:bg-[var(--color-error-soft)] hover:text-error"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {isSigningOut ? 'Signing out...' : 'Sign out'}
          </Button>
        </div>
      </section>

      {/* Section 3: Appearance */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-7">
        <h2 className="font-[var(--font-heading)] text-base font-bold text-ink">Appearance</h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Choose how FingerSnap looks on this browser. Preferences persist even after sign-out.
        </p>

        <div
          role="radiogroup"
          aria-label="Theme preference"
          className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl border border-line bg-bg-secondary p-1.5 sm:max-w-sm"
        >
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon
            const isActive = themePreference === option.value
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setTheme(option.value)}
                className={cn(
                  'inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-surface text-ink shadow-[var(--shadow-subtle)]'
                    : 'text-ink-secondary hover:text-ink',
                )}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{option.label}</span>
              </button>
            )
          })}
        </div>

        {themePreference === 'system' ? (
          <p className="mt-2.5 text-xs text-ink-tertiary">
            Matching your device settings (currently {theme} mode).
          </p>
        ) : null}
      </section>
    </div>
  )
}

export default SettingsPage
