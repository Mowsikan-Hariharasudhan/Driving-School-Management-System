import { HelpCircle } from 'lucide-react';
import FaqAccordion from '../components/FaqAccordion';
import SchoolContactCard from '../components/SchoolContactCard';

export default function HelpContactPage() {
  return (
    <div>
      <div className="control-bar">
        <div className="page-title-row">
          <HelpCircle size={19} color="#624461" />
          <h1 className="page-title">Help, FAQs &amp; School Contact</h1>
        </div>
      </div>

      <div className="grid-2">
        <FaqAccordion />
        <SchoolContactCard />
      </div>
    </div>
  );
}
