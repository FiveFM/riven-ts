/** Decorative gradient layers rendered behind page content. */
export function ImmersiveBackground() {
  return (
    <div className="pointer-events-none fixed inset-0 z-[-1] contain-strict">
      <div
        className="
          absolute inset-0 bg-linear-to-b from-zinc-900 via-zinc-950 to-black
        "
      />
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(600px circle at 10% 0%, color-mix(in oklab, var(--color-primary) 7%, transparent), transparent 70%), radial-gradient(500px circle at 92% 95%, rgb(59 130 246 / 0.06), transparent 70%)",
        }}
      />
    </div>
  );
}
