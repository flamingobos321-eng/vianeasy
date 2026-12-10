import { useLocation } from "wouter";
import { LegalLayout } from "@/components/legal-layout";
import {
  CONTACT_ADDRESS,
  CONTACT_EMAIL,
  CONTACT_PHONE,
  CONTACT_PHONE_HREF,
  LEGAL_DATE,
  OPERATOR,
  SUBSCRIPTION_SELLER,
  legalPages,
} from "@/lib/legal-content";

export default function LegalPage() {
  const [location] = useLocation();
  const page = legalPages.find((entry) => entry.path === location.replace(/\/$/, ""));
  if (!page) return null;
  return (
    <LegalLayout
      title={page.title}
      introduction={page.introduction}
      date={LEGAL_DATE}
      eyebrow={page.path === "/about" ? "VianEasy · About" : "VianEasy · Legal information"}
    >
      {page.sections.map((section, index) => (
        <section key={section.heading} aria-labelledby={`legal-section-${index}`}>
          <h2 id={`legal-section-${index}`}>{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph.split(CONTACT_EMAIL).map((part, i) => (
              <span key={i}>{i > 0 && <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>}{part}</span>
            ))}</p>
          ))}
        </section>
      ))}
      <section aria-labelledby="operator-contact">
        <h2 id="operator-contact">Operator contact details</h2>
        <address className="not-italic">
          <strong>{OPERATOR}</strong><br />
          <a className="break-words" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>{" · "}
          <a href={CONTACT_PHONE_HREF}>{CONTACT_PHONE}</a>
          <p>Contact address: {CONTACT_ADDRESS}</p>
          <p>GSTIN: {SUBSCRIPTION_SELLER.gstin} · {SUBSCRIPTION_SELLER.registrationType} registration · {SUBSCRIPTION_SELLER.state} ({SUBSCRIPTION_SELLER.stateCode})</p>
          <p>Registered billing address: {SUBSCRIPTION_SELLER.registeredAddress}</p>
        </address>
      </section>
    </LegalLayout>
  );
}
