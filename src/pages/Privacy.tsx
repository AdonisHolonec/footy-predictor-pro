import PublicHeader from "../components/PublicHeader";
import { CONTACT_EMAIL, contactLink } from "../constants/contact";
import { PRIVACY } from "../content/privacy";
import { useLocale } from "../context/LocaleContext";

/** Turns the contact address inside a sentence into a link. */
function WithContact({ text }: { text: string }) {
  const [before, ...rest] = text.split("{email}");
  if (!rest.length) return <>{text}</>;
  return (
    <>
      {before}
      <a href={contactLink()} className="font-semibold text-[var(--fp-accent)] underline underline-offset-4 [overflow-wrap:anywhere]">
        {CONTACT_EMAIL}
      </a>
      {rest.join(CONTACT_EMAIL)}
    </>
  );
}

export default function Privacy() {
  const { locale } = useLocale();
  const text = PRIVACY[locale];
  return (
    <div className="min-h-screen bg-[var(--fp-bg)] text-[var(--fp-text)]">
      <div className="bg-[var(--fp-navy)] text-white">
        <PublicHeader />
      </div>
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
        <h1 className="text-balance font-display text-[2.25rem] font-extrabold leading-none tracking-tight sm:text-5xl">{text.title}</h1>
        <p className="mt-3 text-sm text-[var(--fp-text-muted)]">{text.updated}</p>
        <p className="mt-6 rounded-[var(--fp-radius-lg)] bg-[var(--fp-accent)] p-5 text-xl font-bold leading-snug text-[var(--fp-on-accent)]">{text.summary}</p>
        {text.sections.map((section) => (
          <section key={section.title} className="mt-7">
            <h2 className="font-display text-[length:var(--fp-section)] font-bold">{section.title}</h2>
            {section.body && (
              <p className="mt-2 text-base leading-relaxed">
                <WithContact text={section.body} />
              </p>
            )}
            {section.items && (
              <ul className="mt-2 space-y-2.5 text-base leading-relaxed">
                {section.items.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <span aria-hidden="true" className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fp-accent)]" />
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <a
          href={contactLink()}
          className="mt-8 flex min-h-14 items-center justify-center rounded-full bg-[var(--fp-accent)] px-6 py-3 text-center text-lg leading-snug font-bold text-[var(--fp-on-accent)] transition-colors duration-fp ease-fp hover:bg-[var(--fp-accent-hover)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fp-accent)]"
        >
          {text.contactLabel.replace("{email}", CONTACT_EMAIL)}
        </a>
      </main>
    </div>
  );
}
