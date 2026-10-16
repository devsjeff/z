import { siteContact } from "./content";
import { PageHero } from "./ui";

/** Shared layout for policy pages. Have a lawyer review the wording before relying on it. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  const contact = siteContact();
  return (
    <>
      <PageHero eyebrow="Policies" title={title} text={`Last updated: ${updated}`} />
      <article className="mx-auto grid max-w-3xl gap-6 px-4 py-16 text-white/75 [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc [&_ul]:grid [&_ul]:gap-2">
        {children}
        <h2>Contact</h2>
        <p>
          Questions about this policy? Use the contact form on our website
          {contact.email && (
            <>
              {" "}
              or email <a className="text-primary underline" href={`mailto:${contact.email}`}>{contact.email}</a>
            </>
          )}
          {contact.address && <> — {contact.address}</>}.
        </p>
      </article>
    </>
  );
}
