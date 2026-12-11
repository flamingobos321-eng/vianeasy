import { ChevronDown } from "lucide-react";

type FaqItem = {
  question: string;
  answer: string;
};

const FAQ_ITEMS: FaqItem[] = [
  {
    question: "Is VianEasy really free?",
    answer:
      "Yes. VianEasy has an Always Free plan at ₹0 forever with up to 10 invoices and 10 quotations per business every calendar month. You do not need a credit card to sign up or keep using the Free plan.",
  },
  {
    question: "How many invoices can I create every month?",
    answer:
      "The Free plan includes 10 invoices and 10 quotations per business per calendar month. Copies and cancelled documents count towards the monthly limit, and your allowance resets on the 1st of every calendar month. The Pro plan raises the allowance to 200 invoices and 200 quotations per calendar month.",
  },
  {
    question: "Can I create GST quotations?",
    answer:
      "Yes. You can create itemised GST quotations with saved customers and products (including HSN/SAC codes and GST rates), share them as PDF or via WhatsApp, and convert an approved quotation into a Tax Invoice in one click.",
  },
  {
    question: "Do I need a credit card?",
    answer:
      "No. Creating a free VianEasy account and starting your seven-day Pro trial requires no credit card, UPI mandate or payment details.",
  },
  {
    question: "What happens after my seven-day Pro trial?",
    answer:
      "Every newly created business workspace receives a one-time seven-day Pro trial with no automatic charges. When the seven days end, your workspace automatically moves to the Free plan (10 invoices and 10 quotations per month) unless you have an active paid Pro plan. All existing documents remain accessible.",
  },
  {
    question: "What happens when my Pro subscription expires?",
    answer:
      "Pro renewals are always manual — there is no automatic debit or recurring charge. If a Pro subscription expires, your workspace reverts to the Free plan. All previously issued invoices, quotations and credit notes stay accessible and keep their saved template and presentation.",
  },
  {
    question: "Can I download and share invoices?",
    answer:
      "Yes. You can print any invoice, quotation or credit note, save it as a clean A4 PDF directly from your browser, copy a shareable view link, or open a ready-to-send WhatsApp message. Sharing is always initiated by you.",
  },
  {
    question: "Is my business data secure?",
    answer:
      "Your business, customer and billing records stay private to your authenticated workspace. Sign-in and sessions are handled through Clerk, tenant access is verified on the server, and VIAN TECHNOVATIONS LLP never sells your business or customer data.",
  },
];

export default function ConversionFaq() {
  return (
    <section
      id="faq"
      className="border-t border-border bg-white"
      aria-labelledby="faq-heading"
      data-testid="section-faq"
    >
      <div className="mx-auto max-w-4xl px-5 py-16 sm:py-20">
        <div className="text-center">
          <p className="eyebrow mb-2 text-primary">Common questions</p>
          <h2
            id="faq-heading"
            className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl"
          >
            Everything you should know before starting
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
            Straight answers about the Free plan, GST invoicing, trials and data privacy.
          </p>
        </div>

        <div className="mt-10 divide-y divide-border rounded-xl border border-border bg-white shadow-[0_12px_36px_-26px_hsl(203_95%_33%/.22)]">
          {FAQ_ITEMS.map((item, idx) => (
            <details
              key={item.question}
              open={idx === 0}
              className="group px-5 py-4 sm:px-6 sm:py-5"
              data-testid={`faq-item-${idx + 1}`}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left font-display text-base font-semibold text-foreground marker:content-none sm:text-lg">
                <span>{item.question}</span>
                <ChevronDown
                  className="h-5 w-5 shrink-0 text-primary transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <p className="mt-3 pr-6 text-sm leading-6 text-muted-foreground">
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
