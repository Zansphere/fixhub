/*
 * HelpTab website settings. Edit this file only; no build step needed.
 * Empty values hide or fall back gracefully (see script.js).
 */
window.HELPTAB = {
  // Pincodes where booking is live.
  serviceablePincodes: ['600099'],
  // Friendly names for pincodes (shown in messages).
  localities: { '600099': 'Kolathur', '600082': 'Peravallur', '600011': 'Perambur', '600049': 'Villivakkam', '600040': 'Anna Nagar' },

  // Marketing "starting from" price in ₹ (shown as "from ₹49*").
  startingPrice: 49,

  // Google Play links for the QR codes and download buttons.
  // TODO: replace with the direct listing links once the apps are published, e.g.
  //   https://play.google.com/store/apps/details?id=<your.package.name>
  // Until then they open a Play Store search for the app name.
  customerAppUrl: 'https://play.google.com/store/search?q=HelpTab&c=apps',
  partnerAppUrl: 'https://play.google.com/store/search?q=HelpTab%20Partner&c=apps',

  // Where "Book Fan Repair" sends people (app store page, web app, WhatsApp link…).
  // Empty = use customerAppUrl.
  bookingUrl: '',

  // TODO: replace with real contact details before going live.
  contactEmail: 'hello@helptab.in',
  contactPhone: '', // digits only, e.g. '9840012345'

  // Optional form endpoints (e.g. Formspree, Google Apps Script, your API).
  // They receive a JSON POST. If empty, the forms open a pre-filled email instead.
  notifyMeEndpoint: '',
  partnerEndpoint: '',

  privacyUrl: '',
  termsUrl: '',
};
