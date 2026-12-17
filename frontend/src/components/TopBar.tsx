/** Green band at the top of every screen, so all steps share one color. */
export function TopBar() {
  return (
    <header className="topbar">
      <div className="topbar__inner">
        <svg
          className="topbar__logo"
          viewBox="0 0 24 24"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M6 8h12l-1 12H7L6 8Z" />
          <path d="M9 8V6a3 3 0 0 1 6 0v2" fill="none" />
        </svg>
        <span className="topbar__name">Tienda</span>
        <span className="topbar__secure">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" />
          </svg>
          Pago seguro
        </span>
      </div>
    </header>
  );
}
