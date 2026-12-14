import ServiceDetail from './ServiceDetail';

export default function SeaFreightPage() {
  return (
    <ServiceDetail
      pageKey="sea-freight"
      crumb="Sea freight"
      eyebrow="Large, non-urgent shipments"
      title="Sea freight, by quote"
      lead="For very large or heavy shipments that don't need to arrive fast. Sea freight is quoted case by case: tell us what you need and we'll reply with a price and time."
      sections={[
        { icon: 'fa-ship', title: 'Good for', points: ['Household goods when moving abroad', 'Large business shipments', 'Goods too heavy or bulky for air'] },
        { icon: 'fa-clock', title: 'Time', points: ['Slower than air: usually several weeks', 'We give you the expected time with the quote'] },
        { icon: 'fa-file-signature', title: 'What we need from you', points: ['A list of goods with values', 'Sender KYC (Aadhaar / PAN / passport)', 'Delivery address and receiver phone number'] },
      ]}
      steps={[
        'Send us your list of goods, the destination and when you want to ship.',
        'We reply with a written quote and the expected time.',
        'Once you agree, we arrange packing, paperwork and shipping, and share tracking details.',
      ]}
      cta={[{ to: '/contact', label: 'Ask for a quote', primary: true }]}
    />
  );
}
