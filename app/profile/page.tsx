import Link from "next/link";
import { one } from "../../lib/db";
import { requireAccount } from "../../lib/session";
import { ProfileForm } from "./profile-form";

export default async function Profile() {
  const accountId = await requireAccount();
  const profile = await one<{ name: string; career_goal: string }>(
    "SELECT name, career_goal FROM profiles WHERE account_id = $1",
    [accountId],
  );

  return (
    <main className="shell form-page preparation-page" id="main-content">
      <header className="preparation-title">
        <h1>{profile ? "Profile" : "Set up your profile"}</h1>
        <p>Your name and career goal help you keep your preparations organized.</p>
      </header>

      <div className="preparation-split">
        <section className="card" aria-labelledby="details-heading">
          <h2 id="details-heading" className="card-title">Your details</h2>
          <ProfileForm name={profile?.name ?? ""} goal={profile?.career_goal ?? ""} />
        </section>

        <section className="card" aria-labelledby="next-heading">
          <h2 id="next-heading" className="card-title">Your workspace</h2>
          <p>
            {profile
              ? "Open your jobs to add one you're preparing for, or compare your CV with it."
              : "Save your details, then add a job you're preparing for."}
          </p>
          <Link href="/dashboard" className="button-secondary">Go to dashboard</Link>
        </section>
      </div>
    </main>
  );
}
