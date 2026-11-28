// Sign in: the "Sign in" tab, on the phone entry page (PhoneEntry) and on the web card.
// - Phone (design change, 28 Nov 2026): Email, Password (eye button), "Forgot password?" as a
//   centred teal pill with a key icon (the shared pill style in styles.ts), the "Sign in" button,
//   then "Keep me signed in on this phone", centred under it.
// - Web card (unchanged): Email, Password, a row with "Keep me signed in" and the "Forgot
//   password?" text link, "Sign in", then "New to Shelfie? Create an account".
// The keyboard order follows the screen order, and Enter in the password field submits.
// A wrong password and an unknown email always show the same message (errors.ts).

import { useRef, useState, type FormEvent } from 'react'
import { Button, Form } from 'react-aria-components'
import { useAuth } from '../../auth/useAuth'
import { CardTitle, FormProblem, useFocusOnMount } from './AuthLayout'
import { EmailField, KeepSignedIn } from './fields'
import { PasswordField } from './PasswordField'
import { ICON, INLINE_LINK, PHONE_FORM_GAP, PILL, PILL_BUTTON, PRIMARY, TEXT_LINK } from './styles'
import { useAuthSubmit } from './useAuthSubmit'
import { currentPasswordError, emailError, summaryOf } from './validation'

/** The checkbox label: "phone" in the iOS and Android apps (Capacitor), "device" on the web. */
export function keepSignedInLabel(nativeApp: boolean): string {
  return nativeApp ? 'Keep me signed in on this phone' : 'Keep me signed in on this device'
}

const isNativeApp = () => typeof window !== 'undefined' && 'Capacitor' in window

export interface SignInProps {
  wide: boolean
  autoFocus: boolean
  email: string
  onEmailChange: (email: string) => void
  onCreateAccount: () => void
  onForgotPassword: () => void
}

export function SignIn({
  wide,
  autoFocus,
  email,
  onEmailChange,
  onCreateAccount,
  onForgotPassword,
}: SignInProps) {
  const { signIn } = useAuth()
  const [password, setPassword] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [keep, setKeep] = useState(true)
  const [errors, setErrors] = useState<{
    email?: string | undefined
    password?: string | undefined
  }>({})
  const submit = useAuthSubmit()
  const emailRef = useRef<HTMLInputElement>(null)
  useFocusOnMount(emailRef, autoFocus)

  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    const found = { email: emailError(email), password: currentPasswordError(password) }
    setErrors(found)
    const summary = summaryOf([found.email, found.password])
    if (summary) {
      submit.fail(summary)
      return
    }
    void submit.run(async () => {
      await signIn(email.trim(), password, keep)
    })
  }

  const label = keepSignedInLabel(isNativeApp())
  const signInButton = (
    <Button type="submit" isDisabled={submit.pending} className={PRIMARY}>
      Sign in
    </Button>
  )

  const form = (
    <Form
      onSubmit={onSubmit}
      validationBehavior="aria"
      className={`flex flex-col ${wide ? 'gap-4' : PHONE_FORM_GAP}`}
    >
      <FormProblem message={submit.problem} problemRef={submit.problemRef} />
      <EmailField
        value={email}
        onChange={(value) => {
          onEmailChange(value)
          if (errors.email) setErrors((e) => ({ ...e, email: emailError(value) }))
        }}
        onBlur={() => {
          if (email !== '') setErrors((e) => ({ ...e, email: emailError(email) }))
        }}
        error={errors.email}
        autoComplete="username"
        inputRef={emailRef}
      />
      <PasswordField
        label="Password"
        value={password}
        onChange={(value) => {
          setPassword(value)
          if (errors.password) setErrors((e) => ({ ...e, password: currentPasswordError(value) }))
        }}
        autoComplete="current-password"
        revealed={revealed}
        onRevealedChange={setRevealed}
        error={errors.password}
        mono={wide}
      />
      {wide ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <KeepSignedIn isSelected={keep} onChange={setKeep} label={label} />
            <Button onPress={onForgotPassword} className={TEXT_LINK}>
              Forgot password?
            </Button>
          </div>
          {signInButton}
          <p className="m-0 text-center text-sm text-muted">
            New to Shelfie?{' '}
            <Button onPress={onCreateAccount} className={`${INLINE_LINK} min-h-[44px]`}>
              Create an account
            </Button>
          </p>
        </>
      ) : (
        <>
          <div className="-mt-2.5 flex justify-center">
            <Button onPress={onForgotPassword} className={PILL_BUTTON}>
              <span className={PILL}>
                <svg
                  viewBox="0 0 24 24"
                  width="15"
                  height="15"
                  aria-hidden="true"
                  className={`${ICON} [stroke-width:2.2]`}
                >
                  <circle cx="8" cy="15" r="4" />
                  <path d="M11 12l9-9M17 6l3 3M14.5 8.5l2 2" />
                </svg>
                <span className="underline underline-offset-2">Forgot password?</span>
              </span>
            </Button>
          </div>
          {signInButton}
          <KeepSignedIn
            isSelected={keep}
            onChange={setKeep}
            label={label}
            className="-mt-1.5 justify-center"
          />
        </>
      )}
    </Form>
  )

  if (wide) {
    return (
      <div className="flex flex-col gap-[18px]">
        <CardTitle title="Welcome Back" />
        {form}
      </div>
    )
  }
  return form
}
