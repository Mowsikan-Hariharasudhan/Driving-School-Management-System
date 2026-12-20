import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  MapPin,
  Phone,
  Mail,
  Clock,
  MessageCircle,
  Copy,
  Check,
  HelpCircle,
  ArrowLeft,
  Sparkles,
  CalendarClock,
  FileBadge2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const FAQ_CATEGORIES = ['All', 'Courses & Fees', 'Scheduling', 'Licences & RTO', 'Fleet & Safety', 'Payments'];

const FAQS = [
  {
    category: 'Courses & Fees',
    q: 'What courses does FirstGear Driving School offer?',
    a: 'We offer four structured courses: Two-Wheeler (₹3,500 — 10 × 30-min scooter lessons + road signs class), Car Learner (₹7,500 — 20 × 45-min dual-control car lessons, home pickup, theory & 4 simulator sessions), Car + Licence (₹10,500 — includes everything in Car Learner plus RTO forms, test booking & school car on test day), and Refresher (₹700 per 60-min confidence lesson for existing licence holders).',
  },
  {
    category: 'Courses & Fees',
    q: 'Can I take a trial lesson before enrolling in a full course?',
    a: 'Yes! Log an enquiry as a trial lesson first. Once you decide to enroll, our office staff converts your enquiry directly into an enrolled learner without re-entering any personal or pickup details.',
  },
  {
    category: 'Scheduling',
    q: 'What are the daily lesson timings and durations?',
    a: 'Training operates daily between 6:00 AM and 8:00 PM across morning and evening instructor shifts. Car lessons last 45 minutes, scooter lessons last 30 minutes, and refresher lessons last 60 minutes.',
  },
  {
    category: 'Scheduling',
    q: 'What happens if I cancel a lesson late?',
    a: 'Cancelling less than 3 hours before a scheduled lesson consumes 1 lesson from your course balance. Cancellations made 3 or more hours in advance are free with zero balance deduction.',
  },
  {
    category: 'Scheduling',
    q: 'Can learners request home pickup or a woman instructor?',
    a: 'Yes. Home pickup is included with Car Learner, Car + Licence, and Refresher courses, and you can enable the woman-instructor preference during registration, enquiry, or from your Profile page.',
  },
  {
    category: 'Licences & RTO',
    q: 'How long must I wait after getting a Learner’s Licence (LL) before the RTO driving test?',
    a: 'You must wait at least 30 days after Learner’s Licence issuance before becoming eligible for the permanent driving test at the RTO. Your LL remains valid for 6 months — FirstGear tracks both dates automatically and blocks ineligible test bookings.',
  },
  {
    category: 'Licences & RTO',
    q: 'What happens if I do not pass the RTO test on the first attempt?',
    a: 'If a test is marked FAIL, our staff keeps your LL record active in the pipeline, schedules extra practice lessons at the configured extra-lesson rate, and books a new RTO retest date before your LL expires.',
  },
  {
    category: 'Fleet & Safety',
    q: 'What happens if my assigned training car breaks down before a lesson?',
    a: 'When a breakdown is reported, the vehicle is immediately blocked from new bookings, all upcoming affected lessons are flagged automatically, learners receive an alert, and office staff reassigns each lesson to an available replacement vehicle.',
  },
  {
    category: 'Payments',
    q: 'Can I pay my course fees in installments and online?',
    a: 'Yes! FirstGear supports partial payments via Cash, Card, UPI, and online Razorpay Checkout directly from the Finance page. Every payment updates your outstanding balance instantly with a unique receipt reference.',
  },
  {
    category: 'Payments',
    q: 'Are government RTO licence fees charged with GST?',
    a: 'No. Government licence fees are strictly separated from FirstGear’s own school fees on every GST tax invoice. GST is applied only on the school’s taxable training revenue, never on pass-through government fees.',
  },
];

const SCHOOL_ADDRESS = 'FirstGear Driving School, Lane 4, Paud Road, Kothrud, Pune, Maharashtra 411038';

export default function HelpPage() {
  const { user } = useAuth();
  const [category, setCategory] = useState('All');
  const [openIndex, setOpenIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  const visibleFaqs = FAQS.filter((item) => category === 'All' || item.category === category);

  function copyAddress() {
    navigator.clipboard?.writeText(SCHOOL_ADDRESS).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className={user ? '' : 'public-help-shell'}>
      {!user && (
        <header className="public-help-topbar">
          <Link to="/login" className="brand" style={{ color: '#fff', textDecoration: 'none' }}>
            <span className="brand-wordmark">
              first<span className="brand-gear">gear</span>
            </span>
          </Link>
          <Link to="/login" className="btn btn-sm" style={{ background: 'rgba(255,255,255,0.14)', borderColor: 'rgba(255,255,255,0.22)', color: '#fff' }}>
            <ArrowLeft size={13} /> Back to Sign In
          </Link>
        </header>
      )}

      <div className={user ? '' : 'public-help-body'}>
        <div className="control-bar">
          <div className="page-title-row">
            <HelpCircle size={20} color="#624461" />
            <h1 className="page-title">Help, FAQs &amp; Contact</h1>
          </div>
          <div className="control-actions">
            {user && (
              <Link to="/assistant" className="btn btn-primary btn-sm">
                <Sparkles size={13} /> Ask AI Assistant
              </Link>
            )}
          </div>
        </div>

        <div className="help-grid">
          {/* Expandable FAQs Column */}
          <div className="card">
            <div className="card-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <h2 className="card-title">Frequently Asked Questions</h2>
              <span className="badge badge-gray">{visibleFaqs.length} answers</span>
            </div>

            <div className="faq-cats">
              {FAQ_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  className={`btn btn-sm${category === cat ? ' btn-primary' : ''}`}
                  onClick={() => { setCategory(cat); setOpenIndex(0); }}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="faq-list">
              {visibleFaqs.map((faq, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div key={faq.q} className={`faq-item${isOpen ? ' open' : ''}`}>
                    <button
                      type="button"
                      className="faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                    >
                      <span>
                        <span className="faq-q">{faq.q}</span>
                        <span className="badge badge-purple" style={{ marginLeft: 8, fontSize: 10 }}>
                          {faq.category}
                        </span>
                      </span>
                      <ChevronDown size={16} className={`faq-chevron${isOpen ? ' rot' : ''}`} />
                    </button>
                    {isOpen && <div className="faq-answer">{faq.a}</div>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Driving School Contact Details Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">FirstGear Driving School — Pune</h2>
                <span className="badge badge-green">Open Daily</span>
              </div>

              <div className="contact-row">
                <span className="contact-icon"><MapPin size={16} /></span>
                <div style={{ flex: 1 }}>
                  <div className="contact-label">Branch Address</div>
                  <div className="contact-value">{SCHOOL_ADDRESS}</div>
                  <button type="button" className="btn btn-sm" style={{ marginTop: 6 }} onClick={copyAddress}>
                    {copied ? <><Check size={12} /> Copied!</> : <><Copy size={12} /> Copy Address</>}
                  </button>
                </div>
              </div>

              <div className="contact-row">
                <span className="contact-icon"><Phone size={16} /></span>
                <div>
                  <div className="contact-label">Phone Desk</div>
                  <a href="tel:+912025461234" className="contact-link">+91 20 2546 1234</a>
                  <div className="contact-sub">Mobile: <a href="tel:+919822000001" className="contact-link">+91 98220 00001</a></div>
                </div>
              </div>

              <div className="contact-row">
                <span className="contact-icon green"><MessageCircle size={16} /></span>
                <div>
                  <div className="contact-label">WhatsApp Enquiries</div>
                  <a href="https://wa.me/919822000002" target="_blank" rel="noreferrer" className="contact-link">
                    +91 98220 00002
                  </a>
                  <div className="contact-sub">Trial bookings, pickups &amp; quick queries</div>
                </div>
              </div>

              <div className="contact-row">
                <span className="contact-icon"><Mail size={16} /></span>
                <div>
                  <div className="contact-label">Email Support</div>
                  <a href="mailto:support@firstgear.in" className="contact-link">support@firstgear.in</a>
                  <div className="contact-sub">RTO Desk: <a href="mailto:rto@firstgear.in" className="contact-link">rto@firstgear.in</a></div>
                </div>
              </div>

              <div className="contact-row" style={{ borderBottom: 'none', paddingBottom: 2 }}>
                <span className="contact-icon amber"><Clock size={16} /></span>
                <div>
                  <div className="contact-label">Operating Hours</div>
                  <div className="contact-value">Training Lessons: 6:00 AM – 8:00 PM (Mon – Sun)</div>
                  <div className="contact-sub">Office &amp; RTO Desk: 9:30 AM – 6:30 PM (Mon – Sat)</div>
                </div>
              </div>
            </div>

            {user && (
              <div className="card">
                <h3 className="card-title" style={{ marginBottom: 10 }}>Quick Shortcuts</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <Link to="/scheduling" className="btn" style={{ justifyContent: 'flex-start' }}>
                    <CalendarClock size={14} /> Open Scheduling &amp; Calendar
                  </Link>
                  <Link to="/licences" className="btn" style={{ justifyContent: 'flex-start' }}>
                    <FileBadge2 size={14} /> Check Licence &amp; RTO Eligibility
                  </Link>
                  <Link to="/assistant" className="btn" style={{ justifyContent: 'flex-start' }}>
                    <Sparkles size={14} /> Ask Analytics Assistant
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
