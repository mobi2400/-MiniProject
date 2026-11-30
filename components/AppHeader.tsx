"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "../app/account/actions";

const destinations = [
  { href: "/dashboard", label: "Dashboard", icon: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z" },
  { href: "/jobs", label: "Find jobs", icon: "M3 7h18v13H3z M8 7V4h8v3 M3 13h18 M10 13v2h4v-2" },
  { href: "/profile", label: "Profile", icon: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z M4 21v-1a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v1" },
] as const;

function Brand({ href }: { href: string }) {
  return <Link href={href} className="workspace-brand"><span className="workspace-brand-mark" aria-hidden="true">↗</span>CareerPilot</Link>;
}

function WorkspaceNav({ pathname }: { pathname: string }) {
  const activeRoute = pathname.startsWith("/preparations/") && pathname !== "/preparations/new" ? "/dashboard" : pathname;

  return (
    <header className="workspace-nav">
      <Brand href="/dashboard" />
      <nav className="workspace-links" aria-label="Main">
        {destinations.map(({ href, label, icon }) => (
          <Link key={href} href={href} aria-current={activeRoute === href ? (pathname === href ? "page" : "location") : undefined}>
            <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
            {label}
          </Link>
        ))}
      </nav>
      <Link className="workspace-add-job" href="/preparations/new" aria-current={pathname === "/preparations/new" ? "page" : undefined}>
        <span aria-hidden="true">+</span> Add a job
      </Link>
      <form className="workspace-signout" action={signOut}>
        <button type="submit">Sign out <span aria-hidden="true">↗</span></button>
      </form>
    </header>
  );
}

export function AppFrame({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/") return <div key={pathname} className="route-content">{children}</div>;

  if (!signedIn) {
    return (
      <>
        <header className="public-topbar">
          <Brand href="/" />
        </header>
        <div key={pathname} className="route-content">{children}</div>
      </>
    );
  }

  return (
    <div className="workspace-frame">
      <WorkspaceNav pathname={pathname} />
      <div className="workspace-content route-content" key={pathname}>{children}</div>
    </div>
  );
}
