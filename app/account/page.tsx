import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAccountId } from "../../lib/session";
import { AccountForm } from "./account-form";

const errorMessages: Record<string, string> = {
  google_cancelled: "Google sign-in was cancelled.",
  google_failed: "Google sign-in did not complete. Please try again.",
  google_not_configured: "Google sign-in is not set up yet. Use your email and password for now.",
  email_in_use: "An account already uses this email with a password. Sign in with your password instead.",
};

const googleIcon = (
  <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.9 2.4 30.4 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.4 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4 7.1-10 7.1-17.5z" />
    <path fill="#FBBC05" d="M10.5 28.7c-.5-1.5-.8-3-.8-4.7s.3-3.2.8-4.7l-7.9-6.1C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.8l7.9-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
  </svg>
);

export default async function Account({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; error?: string }>;
}) {
  const params = await searchParams;
  const register = params.mode === "register";
  const notice = params.error ? errorMessages[params.error] : undefined;
  // Already signed in: send them to their profile instead of showing the form.
  if (await currentAccountId()) redirect("/profile");
  return (
    <main className="auth-page candidate-auth" id="main-content">
      <aside className="candidate-auth-intro" aria-label="CareerPilot preparation">
        <p>Prepare for a real role</p>
        <h2>Make your experience count.</h2>
        <p>Save target jobs, compare your CV, and return to the skills you want to practice.</p>
      </aside>
      <section className="auth-card" aria-labelledby="auth-title">
        <h1 id="auth-title">{register ? "Create your account" : "Sign in"}</h1>
        <p className="auth-lead">
          {register
            ? "Save your jobs and CV, and pick up where you left off."
            : "Continue your career preparation."}
        </p>

        <nav className="segmented" aria-label="Account">
          <Link href="/account" aria-current={register ? undefined : "page"}>Sign in</Link>
          <Link href="/account?mode=register" aria-current={register ? "page" : undefined}>Create account</Link>
        </nav>

        {notice && <p role="alert" className="auth-notice">{notice}</p>}

        <Link className="google-button" href="/auth/google" prefetch={false}>
          {googleIcon}
          <span>{register ? "Sign up with Google" : "Continue with Google"}</span>
        </Link>

        <div className="auth-divider" role="separator" aria-label="or">
          <span>or</span>
        </div>

        <AccountForm key={String(register)} register={register} />
      </section>
    </main>
  );
}
