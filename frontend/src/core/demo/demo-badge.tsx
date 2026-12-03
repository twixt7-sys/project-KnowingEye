/** A small fixed pill that says this build runs on sample data. Demo mode only. */
export function DemoBadge() {
  return (
    <div
      role="note"
      data-testid="demo-badge"
      className="pointer-events-none fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom,0px))] left-1/2 z-[25] flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 select-none items-center gap-2 rounded-full border border-border bg-card/90 px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur print:hidden lg:bottom-3"
    >
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-status-watch" />
      <span className="truncate">Demo - sample data, nothing is saved</span>
    </div>
  );
}

export default DemoBadge;
