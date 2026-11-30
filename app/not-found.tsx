import Link from "next/link";

export default function NotFound() {
  return (
    <main className="candidate-missing" id="main-content">
      <h1>Page unavailable</h1>
      <p>The page may have moved or may be unavailable to this account.</p>
      <Link className="button" href="/dashboard">Back to dashboard</Link>
    </main>
  );
}
