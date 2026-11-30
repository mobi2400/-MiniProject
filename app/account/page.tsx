import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAccountId } from "../../lib/session";
import { AccountForm } from "./account-form";

export default async function Account({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const register = (await searchParams).mode === "register";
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

        <AccountForm key={String(register)} register={register} />
      </section>
    </main>
  );
}
