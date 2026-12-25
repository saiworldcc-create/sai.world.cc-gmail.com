// Sai's business details used in emails and PDFs. One place, so they always agree with the website.
module.exports = {
  NAME: 'Sai International Couriers & Cargo',
  GSTIN: process.env.SAI_GSTIN || '37BOPPS1122H1ZS',
  SITE: (process.env.FRONTEND_URL || 'https://saiexpresscourier.com').replace(/\/$/, ''),
  PHONES: ['+91 90599 49365', '+91 90000 22821', '+91 90008 67874'],
  PHONE_LINK: '+919059949365',
  WHATSAPP: '919059949365',
  EMAIL: 'saiinternationalcouriers83@gmail.com',
  ADDRESS: '41/1248, Ratna Sabhapathi Building, Co-operative Colony, Kadapa, Andhra Pradesh 516001',
};
