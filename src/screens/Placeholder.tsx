interface Props {
  title: string;
  subtitle: string;
  sections: string[];
  next: string;
}

/** Stand-in for screens not built yet: shows their sub-sections from the design. */
export function Placeholder({ title, subtitle, sections, next }: Props) {
  return (
    <main class="screen">
      <header class="screen-head">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </header>
      <div class="segmented" role="presentation">
        {sections.map((s, i) => (
          <span key={s} aria-current={i === 0 ? 'true' : 'false'}>
            {s}
          </span>
        ))}
      </div>
      <section class="card">
        <h2>Not built yet</h2>
        <p>{next}</p>
      </section>
    </main>
  );
}
