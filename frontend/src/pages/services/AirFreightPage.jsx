import ServiceDetail from './ServiceDetail';

export default function AirFreightPage() {
  return (
    <ServiceDetail
      pageKey="air-freight"
      crumb="Air cargo"
      eyebrow="Business & heavy parcels"
      title="Air cargo for business and heavy shipments"
      lead="For shops, exporters and families sending large or many boxes: we arrange air cargo with the paperwork done for you."
      sections={[
        { icon: 'fa-pallet', title: 'Good for', points: ['Commercial samples and small export orders', 'Heavy or many boxes (students moving abroad, family shipments)', 'Regular business shipments on an account'] },
        { icon: 'fa-file-shield', title: 'Paperwork', points: ['Invoice and packing list help', 'KYC (Aadhaar / PAN / passport) of the sender', 'GST invoice from Sai for every shipment', 'E-way bill where needed'] },
        { icon: 'fa-indian-rupee-sign', title: 'Price', points: ['Up to 500 kg: check the price online', 'Above 500 kg or special goods: we send a written quote', 'Price includes 18% GST, shown separately on the invoice'] },
      ]}
      steps={[
        'Tell us what you are sending, the weight and the destination (online, phone or WhatsApp).',
        'We confirm the price and pickup date, and collect the goods or you drop them at a branch.',
        'We prepare the paperwork, book the cargo and send you the AWB number to track.',
      ]}
      cta={[{ to: '/contact', label: 'Ask for a quote', primary: true }, { to: '/calculator', label: 'Check price' }]}
    />
  );
}
