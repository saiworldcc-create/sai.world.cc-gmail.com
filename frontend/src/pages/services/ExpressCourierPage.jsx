import ServiceDetail from './ServiceDetail';

export default function ExpressCourierPage() {
  return (
    <ServiceDetail
      pageKey="express-courier"
      crumb="Express courier"
      eyebrow="Door to door"
      title="Express courier abroad"
      lead="Parcels and documents from your door in Andhra Pradesh to the receiver's door abroad, with live tracking and one price that includes GST."
      sections={[
        { icon: 'fa-plane-departure', title: 'Services', points: ['Sai Express: our fastest service, about 4–5 working days to major countries', 'Sai Priority: dependable service at a lower price, about 5–7 working days', 'Within India: Sai Domestic Express and Standard'] },
        { icon: 'fa-box', title: 'What you can send', points: ['Documents and gifts', 'Clothes and personal items', 'Homemade food and pickles, packed for travel', 'Medicines with a doctor\'s prescription and the bill (rules differ by country: ask us first)'] },
        { icon: 'fa-indian-rupee-sign', title: 'Price', points: ['Check the price online before you book', 'Final price is set when we weigh the parcel at pickup', 'Pay the pickup executive by UPI or cash and get a receipt'] },
      ]}
      steps={[
        'Check the price and book a free doorstep pickup online, or call us.',
        'Our pickup executive weighs and packs your parcel at your door and gives you the AWB number.',
        'Track the parcel any time with the AWB number, including the live map when it is out for delivery.',
      ]}
      cta={[{ to: '/calculator', label: 'Check price', primary: true }, { to: '/book-pickup', label: 'Book pickup' }]}
    />
  );
}
