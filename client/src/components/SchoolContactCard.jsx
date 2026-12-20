import { Building2, Clock, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';

export const SCHOOL_CONTACT = {
  name: 'FirstGear Driving School (Pune)',
  tagline: 'RTO-Approved Motor Training & Licence Assistance Centre',
  address: 'Office 204, Velocity Arcade, FC Road, Shivajinagar, Pune, Maharashtra 411004',
  phonePrimary: '+91 20 2553 4810',
  phoneMobile: '+91 98230 45120',
  email: 'support@firstgeardriving.in',
  hours: 'Mon – Sun: 6:00 AM – 8:00 PM',
  rtoDesk: 'Mon – Sat: 9:30 AM – 5:30 PM',
};

export default function SchoolContactCard() {
  return (
    <div className="card">
      <div className="card-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Building2 size={16} color="#624461" />
          <h3 className="card-title">Driving School Contact Details</h3>
        </div>
        <span className="badge badge-green">Open Daily</span>
      </div>

      <p style={{ fontSize: 12.5, color: '#4b5563', marginBottom: 14 }}>
        {SCHOOL_CONTACT.tagline}
      </p>

      <div className="contact-list">
        <div className="contact-row">
          <MapPin size={15} className="contact-icon" />
          <div>
            <div className="contact-label">Head Office &amp; Training Hub</div>
            <div className="contact-value">{SCHOOL_CONTACT.address}</div>
          </div>
        </div>

        <div className="contact-row">
          <Phone size={15} className="contact-icon" />
          <div>
            <div className="contact-label">Phone &amp; WhatsApp Desk</div>
            <div className="contact-value">
              <a href={`tel:${SCHOOL_CONTACT.phonePrimary.replace(/\s+/g, '')}`} className="ref-link">
                {SCHOOL_CONTACT.phonePrimary}
              </a>
              {' · '}
              <a href={`tel:${SCHOOL_CONTACT.phoneMobile.replace(/\s+/g, '')}`} className="ref-link">
                {SCHOOL_CONTACT.phoneMobile}
              </a>
            </div>
          </div>
        </div>

        <div className="contact-row">
          <Mail size={15} className="contact-icon" />
          <div>
            <div className="contact-label">Email Support</div>
            <div className="contact-value">
              <a href={`mailto:${SCHOOL_CONTACT.email}`} className="ref-link">
                {SCHOOL_CONTACT.email}
              </a>
            </div>
          </div>
        </div>

        <div className="contact-row">
          <Clock size={15} className="contact-icon" />
          <div>
            <div className="contact-label">Practical Training Hours</div>
            <div className="contact-value">{SCHOOL_CONTACT.hours}</div>
          </div>
        </div>

        <div className="contact-row">
          <ShieldCheck size={15} className="contact-icon" />
          <div>
            <div className="contact-label">RTO &amp; Licence Desk</div>
            <div className="contact-value">{SCHOOL_CONTACT.rtoDesk}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
