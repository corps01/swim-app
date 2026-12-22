export function AgendaBackdrop() {
  return (
    <>
      <div
        className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-[#0284C7]/20 blur-2xl"
        aria-hidden
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="agenda-wave-box">
          <div className="agenda-wave" />
          <div className="agenda-wave agenda-wave-two" />
          <div className="agenda-wave agenda-wave-three" />
        </div>
      </div>
    </>
  )
}
