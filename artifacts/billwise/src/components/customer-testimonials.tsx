import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import styles from "./customer-testimonials.module.css";
import rakeshPortrait from "@/assets/testimonials/rakesh-gaikwad.webp";
import priyankaPortrait from "@/assets/testimonials/priyanka-sharma.webp";
import amitPortrait from "@/assets/testimonials/amit-bajaj.webp";
import sanjayPortrait from "@/assets/testimonials/sanjay-bhatt.webp";
import pankajPortrait from "@/assets/testimonials/pankaj-awasthi.webp";

const testimonials = [
  {
    name: "Rakesh Gaikwad",
    role: "Small Business Owner",
    quote: "VianEasy has made our daily billing so much easier. Creating GST invoices takes just a few clicks, and tracking pending payments helps us stay organised. It's exactly what a small business needs.",
    portrait: rakeshPortrait,
  },
  {
    name: "Priyanka Sharma",
    role: "Chartered Accountant",
    quote: "I appreciate how simple and organised VianEasy is. Managing invoices and keeping track of billing records is much easier now. The clean interface makes everyday billing less complicated.",
    portrait: priyankaPortrait,
  },
  {
    name: "Amit Bajaj",
    role: "Freelancer",
    quote: "Earlier, creating invoices and following up on payments used to take up a lot of my time. With VianEasy, I can create professional invoices quickly and keep track of outstanding payments without any hassle.",
    portrait: amitPortrait,
  },
  {
    name: "Sanjay Bhatt",
    role: "Proprietor – Stella Studio",
    quote: "VianEasy has simplified the way we handle client billing. Creating invoices is quick, and checking pending dues makes it easier to follow up with clients. A very convenient billing solution.",
    portrait: sanjayPortrait,
  },
  {
    name: "Pankaj Awasthi",
    role: "Proprietor – PA Computers",
    quote: "Managing multiple customer invoices is now much more organised. VianEasy makes GST billing straightforward and helps us keep an eye on payments due. Simple, practical and easy to use.",
    portrait: pankajPortrait,
  },
];

export default function CustomerTestimonials() {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const goTo = useCallback((index: number) => {
    const track = trackRef.current;
    const card = track?.children.item(index) as HTMLElement | null;
    if (!track || !card) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const left = track.scrollLeft + card.getBoundingClientRect().left - track.getBoundingClientRect().left
      - (track.clientWidth - card.clientWidth) / 2;
    track.scrollTo({ left: Math.max(0, Math.min(left, track.scrollWidth - track.clientWidth)), behavior: reduceMotion ? "auto" : "smooth" });
    setActiveIndex(index);
  }, []);

  const updateActiveCard = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const cards = Array.from(track.children) as HTMLElement[];
    const trackCenter = track.getBoundingClientRect().left + track.clientWidth / 2;
    const nearest = cards.reduce((best, card, index) => {
      const center = card.getBoundingClientRect().left + card.clientWidth / 2;
      const currentBest = cards[best].getBoundingClientRect().left + cards[best].clientWidth / 2;
      return Math.abs(center - trackCenter) < Math.abs(currentBest - trackCenter) ? index : best;
    }, 0);
    setActiveIndex(nearest);
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    track.addEventListener("scroll", updateActiveCard, { passive: true });
    return () => track.removeEventListener("scroll", updateActiveCard);
  }, [updateActiveCard]);

  return (
    <section className={styles.section} aria-labelledby="testimonial-heading" data-testid="section-testimonials">
      <div className={styles.inner}>
        <div className={styles.intro}>
          <div className={styles.brand} aria-label="VianEasy">
            <span className={styles.brandRule} aria-hidden="true" />
            <span className={styles.brandName}><span>Vian</span><span>Easy</span></span>
            <span className={styles.brandRule} aria-hidden="true" />
          </div>
          <h2 id="testimonial-heading">Loved by Businesses.<br className={styles.desktopBreak} /> <span>Trusted for Simplicity.</span></h2>
          <p className={styles.subheading}>See how VianEasy helps business owners, professionals and freelancers simplify invoicing and stay on top of payments.</p>
        </div>

        <div
          className={styles.track}
          ref={trackRef}
          role="region"
          aria-label="Customer testimonials"
          aria-roledescription="carousel"
          tabIndex={0}
          data-testid="carousel-testimonials"
        >
          {testimonials.map((testimonial, index) => (
            <article className={styles.card} key={testimonial.name} data-testid={`card-testimonial-${index + 1}`}>
              <img className={styles.portrait} src={testimonial.portrait} alt={`Portrait of ${testimonial.name}`} width={320} height={320} loading="lazy" />
              <div className={styles.review}>
                <span className={styles.quoteMark} aria-hidden="true">“</span>
                <blockquote className={styles.quote}>{testimonial.quote}</blockquote>
                <div className={styles.person}>
                  <span className={styles.personRule} aria-hidden="true" />
                  <p className={styles.name}>{testimonial.name}</p>
                  <p className={styles.role}>{testimonial.role}</p>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className={styles.controls} aria-label="Testimonial carousel controls">
          <div className={styles.dots} role="group" aria-label="Choose a testimonial">
            {testimonials.map((testimonial, index) => (
              <button
                className={`${styles.dot} ${index === activeIndex ? styles.dotActive : ""}`}
                key={testimonial.name}
                type="button"
                aria-label={`Show testimonial ${index + 1} of ${testimonials.length}: ${testimonial.name}`}
                aria-current={index === activeIndex ? "true" : undefined}
                onClick={() => goTo(index)}
                data-testid={`button-testimonial-dot-${index + 1}`}
              />
            ))}
          </div>
          <div className={styles.arrows}>
            <button
              className={styles.arrowButton}
              type="button"
              onClick={() => goTo(Math.max(0, activeIndex - 1))}
              disabled={activeIndex === 0}
              aria-label="Previous testimonial"
              data-testid="button-testimonial-previous"
            >
              <ArrowLeft aria-hidden="true" />
            </button>
            <button
              className={styles.arrowButton}
              type="button"
              onClick={() => goTo(Math.min(testimonials.length - 1, activeIndex + 1))}
              disabled={activeIndex === testimonials.length - 1}
              aria-label="Next testimonial"
              data-testid="button-testimonial-next"
            >
              <ArrowRight aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
