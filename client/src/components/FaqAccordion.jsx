import { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';

export const SCHOOL_FAQS = [
  {
    q: 'How long are practical driving lessons?',
    a: 'Car driving sessions are 45 minutes long, while two-wheeler (scooter/bike) sessions are 30 minutes long. Slots run daily between 6:00 AM and 8:00 PM.',
  },
  {
    q: 'What is the lesson cancellation or rescheduling policy?',
    a: 'You can reschedule a lesson free of charge at least 3 hours before the scheduled slot. Cancellations made under 3 hours before start time count as 1 completed lesson.',
  },
  {
    q: 'Do you provide door-to-door pickup and drop-off?',
    a: 'Yes, door-to-door pickup is available across our Pune service zones. You can set or update your pickup address during registration or from your learner profile.',
  },
  {
    q: 'Can I request a woman driving instructor?',
    a: 'Yes. During registration or enquiry, check "Prefer a woman instructor" and our scheduling team will prioritize assigning a certified female instructor.',
  },
  {
    q: 'Does FirstGear assist with Learner’s Licence (LL) and Permanent Licence (DL)?',
    a: 'Yes, our RTO Assistance Desk helps with Parivahan form filing, document verification, LL mock tests, and booking your final RTO driving test slot.',
  },
  {
    q: 'What documents are required to enroll?',
    a: 'You will need a valid age and address proof (Aadhaar Card, Passport, or Voter ID), 2 passport-size photographs, and Form 1A medical certificate if applicable.',
  },
];

export default function FaqAccordion({ items = SCHOOL_FAQS, compact = false }) {
  const [openIndex, setOpenIndex] = useState(0);

  function toggle(idx) {
    setOpenIndex((prev) => (prev === idx ? -1 : idx));
  }

  return (
    <div className="card">
      <div className="card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <HelpCircle size={16} color="#624461" />
          <h3 className="card-title">Frequently Asked Questions</h3>
        </div>
        <span className="badge badge-purple">{items.length} Topics</span>
      </div>

      <div className="faq-list">
        {items.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.q} className={`faq-item${isOpen ? ' open' : ''}`}>
              <button
                type="button"
                className="faq-trigger"
                aria-expanded={isOpen}
                onClick={() => toggle(idx)}
              >
                <span className="faq-question">{item.q}</span>
                <ChevronDown size={16} className="faq-chevron" />
              </button>
              {isOpen && (
                <div className={`faq-answer${compact ? ' compact' : ''}`}>
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
