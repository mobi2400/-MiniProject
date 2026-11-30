export default function RouteLoading() {
  return (
    <main id="main-content" className="route-loading">
      <div className="route-loading-status" role="status">
        <span className="route-loading-indicator" aria-hidden="true" />
        Loading CareerPilot…
      </div>
      <div className="route-loading-lines" aria-hidden="true"><span /><span /><span /></div>
    </main>
  );
}
