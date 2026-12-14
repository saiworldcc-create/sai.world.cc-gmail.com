// Times shown to customers and staff are in India time (the server on Render runs in UTC).
const istTime = (date = new Date()) =>
  new Date(date).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
module.exports = { istTime };
