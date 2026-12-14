const eventBus = require('../utils/eventBus');
const Shipment = require('../models/Shipment');

console.log('🚛 Enterprise Logistics Worker initialized and listening for events...');

// Asynchronous Consumer for 'ORDER_PACKED' event
eventBus.on('ORDER_PACKED', async (orderData) => {
  try {
    console.log(`[Logistics Worker] Received ORDER_PACKED event for AWB: ${orderData.awbNumber}`);
    
    // Simulate delay or external API call to 3PL provider
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    const sa = orderData.shippingAddress || {};
    const kg = (orderData.items || []).reduce((t, i) => t + (Number(i.quantity) || 0), 0);
    // Field names match the Shipment model (sender/receiver are text)
    await Shipment.create({
      awb: orderData.awbNumber,
      status: 'Booked',
      stage: 1,
      sender: (orderData.shop && orderData.shop.name) || 'Sai seller',
      receiver: sa.name || 'Buyer',
      contents: `B2B order ${orderData.poNumber || ''}`.trim(),
      carrier: 'Sai International',
      deadWeight: 'To be weighed',
      volWeight: 'To be weighed',
      chargeableWeight: kg ? `${kg} items` : 'To be weighed',
      origin: (orderData.shop && (orderData.shop.city || orderData.shop.name)) || 'Seller warehouse',
      destination: [sa.address, sa.city, sa.state, sa.country].filter(Boolean).join(', ') || 'Buyer address',
      eta: 'To be confirmed',
      history: [{ status: 'Booked', time: require('../utils/time').istTime(), location: 'Seller warehouse', completed: true, active: true }],
    });

    console.log(`[Logistics Worker] Successfully created Shipment for AWB: ${orderData.awbNumber}`);
  } catch (error) {
    console.error(`[Logistics Worker] Failed to process ORDER_PACKED event:`, error.message);
  }
});
