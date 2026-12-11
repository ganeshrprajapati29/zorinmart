// Default CMS-managed content. All copy is original ZorinMart text and editable by admins.

export const HOME = {
  intro: {
    title: 'ZorinMart — Shop Global • Live Better',
    highlight: 'Shop Global • Live Better',
    subtitle: 'Discover millions of products at unbeatable prices — mobiles, fashion, electronics, home & kitchen and more from verified sellers across India.',
  },
  trust: [
    { icon: 'ShieldCheck', title: 'Secure Payments', text: 'UPI, cards, net banking & COD' },
    { icon: 'Truck', title: 'Fast Delivery', text: 'Tracked shipping across India' },
    { icon: 'RotateCcw', title: 'Easy Returns', text: 'Clear return policy on every product' },
    { icon: 'BadgeCheck', title: 'Verified Sellers', text: 'Every store is reviewed before it sells' },
  ],
  showcaseSections: [
    { title: 'Top Deals on Electronics & Mobiles', subtitle: 'Earbuds, smartwatches, phones and more', categorySlugs: ['electronics', 'mobiles'] },
    { title: 'Fashion, Home & Lifestyle', subtitle: 'Everyday essentials at the best prices', categorySlugs: ['fashion', 'home-kitchen', 'appliances', 'beauty-personal-care'] },
  ],
  regions: { title: 'Shop Local From Every State', subtitle: 'Discover sellers and specialities from across India' },
  steps: {
    title: 'Shopping Made Simple',
    subtitle: 'From browsing to delivery in four easy steps',
    items: [
      { icon: 'Search', title: 'Find It', text: 'Search or browse categories, compare prices and reviews.' },
      { icon: 'ShoppingCart', title: 'Add to Cart', text: 'Pick your size, colour and quantity.' },
      { icon: 'CreditCard', title: 'Pay Securely', text: 'UPI, cards, net banking or Cash on Delivery.' },
      { icon: 'Truck', title: 'Track Delivery', text: 'Live order tracking until it reaches your door.' },
    ],
  },
  rfq: {
    titleLines: ['Can’t Find What You Need?', 'Tell Us And We’ll Help.'],
    benefits: [
      { icon: 'Zap', text: 'Our team and sellers respond quickly' },
      { icon: 'ShieldCheck', text: 'Your details are shared only with matched sellers' },
      { icon: 'IndianRupee', text: 'Free for customers' },
    ],
  },
};

export const SITE = {
  name: 'ZorinMart',
  tagline: 'Shop Global • Live Better',
  about: 'ZorinMart is a multi-vendor online marketplace where verified sellers across India list their products and customers shop with secure payments, fast delivery and easy returns.',
  // Contact details are intentionally blank until the client supplies real ones (see DECISIONS_NEEDED.md).
  contact: { email: 'support@zorinmart.in', phone: '', whatsapp: '', hours: 'Mon–Sat, 10:00–19:00 IST' },
  offices: [],
  social: { facebook: '', instagram: '', linkedin: '', youtube: '', x: '' },
  footerLinks: {
    buyers: [
      { label: 'All Categories', href: '/categories' }, { label: 'Top Brands', href: '/brands' }, { label: 'Stores', href: '/suppliers' },
      { label: 'My Orders', href: '/account/orders' }, { label: 'Help Centre', href: '/faq' },
    ],
    sellers: [
      { label: 'Sell on ZorinMart', href: '/sell' }, { label: 'Become a Seller', href: '/become-a-vendor' }, { label: 'Seller Plans', href: '/packages' },
      { label: 'Advertise With Us', href: '/advertise' },
    ],
    company: [
      { label: 'About Us', href: '/about' }, { label: 'Contact Us', href: '/contact' }, { label: 'FAQs', href: '/faq' },
      { label: 'Refund Policy', href: '/refund-policy' }, { label: 'Shipping Policy', href: '/shipping-policy' },
    ],
  },
};

// Home hero banners. Admin → Banners can replace any of them (centre 1600×900, sides 800×650).
// `image` is left empty so the themed text banner renders until real campaign artwork is uploaded.
export const BANNERS = [
  { placement: 'hero-center', theme: 'navy', title: 'Big Savings — Up to 70% OFF', subtitle: 'Top deals on earbuds, headphones, smartwatches and more', ctaLabel: 'Shop Now', ctaHref: '/category/electronics', image: '', imageAlt: 'Big savings, up to 70% off on electronics', isActive: true },
  { placement: 'hero-left-top', theme: 'orange', title: 'Fashion Week Sale', subtitle: 'Min. 50% off on top styles', ctaLabel: 'Explore Fashion', ctaHref: '/category/fashion', image: '', imageAlt: 'Fashion sale', isActive: true },
  { placement: 'hero-left-bottom', theme: 'cream', title: 'New Smartphones', subtitle: '5G phones from ₹10,499', ctaLabel: 'Shop Mobiles', ctaHref: '/category/mobiles', image: '', imageAlt: 'New smartphones', isActive: true },
  { placement: 'hero-right-top', theme: 'green', title: 'Kitchen Essentials', subtitle: 'Mixers, air fryers & cookware', ctaLabel: 'Shop Home', ctaHref: '/category/home-kitchen', image: '', imageAlt: 'Kitchen essentials', isActive: true },
  { placement: 'hero-right-bottom', theme: 'blue', title: 'Sell on ZorinMart', subtitle: 'Reach customers across India', ctaLabel: 'Start Selling', ctaHref: '/sell', image: '', imageAlt: 'Become a seller on ZorinMart', isActive: true },
];

// Seller plans — provisional until ZorinMart confirms commercial terms (see DECISIONS_NEEDED.md).
export const PLANS = [
  { name: 'Seller Basic', slug: 'seller-basic', tagline: 'Start selling with zero fixed fee', priceMinor: 0, durationDays: 30, trialDays: 0, leadQuota: { quantity: 0, period: 'month' }, listingLimit: 50, isProvisional: true, sortOrder: 1,
    features: ['Up to 50 live products', 'Seller dashboard, orders & shipping', 'Weekly settlements', 'Email support'] },
  { name: 'Seller Pro', slug: 'seller-pro', tagline: 'For growing brands', priceMinor: 99900, durationDays: 30, trialDays: 15, leadQuota: { quantity: 0, period: 'month' }, listingLimit: 1000, highlighted: true, isProvisional: true, sortOrder: 2,
    features: ['Up to 1,000 live products', 'Featured placement in deals', 'Coupon & campaign tools', 'Priority support'] },
];

export const FAQS = [
  { group: 'Orders', question: 'How do I track my order?', answer: 'Go to Account → My Orders and open the order. You will see each status — placed, confirmed, shipped, out for delivery and delivered — with the courier tracking link once it ships.' },
  { group: 'Orders', question: 'Can I order from two different sellers together?', answer: 'Each checkout contains products from one seller. If your cart has items from different sellers, they are placed as separate orders.' },
  { group: 'Payments', question: 'Which payment methods are accepted?', answer: 'UPI, credit/debit cards, net banking and wallets through our payment partner. Cash on Delivery is available for eligible sellers and pincodes.' },
  { group: 'Payments', question: 'My payment failed but money was debited. What now?', answer: 'Failed payments are reversed automatically by the bank, usually within 5–7 working days. Your order is only confirmed after our server verifies the payment.' },
  { group: 'Returns', question: 'How do I return a product?', answer: 'Open the order in My Orders and choose Return. Select a reason and upload a photo if needed. The return window and eligibility are shown on the product page and at checkout.' },
  { group: 'Sellers', question: 'How do I start selling on ZorinMart?', answer: 'Register as a seller, complete your store profile with GSTIN/PAN and bank details, and add products. Your store and products go live after our team approves them.' },
];


// Legal pages. Written for Google Play / App Store review and India's DPDP Act 2023 and IT Rules 2011/2021.
// Editable later from Admin → Pages & FAQs; `scripts/sync-legal-pages.js` refreshes untouched pages in production.
export const LEGAL_CONTACT = { email: 'support@zorinmart.in', website: 'https://zorinmart.in' };
export const LEGAL_EFFECTIVE_DATE = '20 October 2026';
const { email: MAIL } = LEGAL_CONTACT;

const legal = (title, sections) => ({ slug: title.slug, title: title.title, summary: title.summary, seo: { title: title.title, description: title.summary }, sections });

export const CMS_PAGES = [
  legal({ slug: 'about', title: 'About ZorinMart', summary: 'ZorinMart is a multi-vendor online marketplace — Shop Global • Live Better.' }, [
    { heading: 'Who we are', body: 'ZorinMart is an online marketplace where verified third-party sellers list their products and customers across India shop them on our Android app and website. ZorinMart acts as a marketplace intermediary: each seller is responsible for its stock, packing, fulfilment and product information.' },
    { heading: 'What you can do here', body: 'Customers can browse and search mobiles, fashion, electronics, home & kitchen, beauty and more; pay securely by UPI, cards, net banking or Cash on Delivery (where eligible); track orders; and request returns and refunds.\n\nSellers can apply through the Seller Portal, get verified, list products, manage inventory and orders, and see settlements and statements.' },
    { heading: 'Our promise', body: 'Secure payments through an authorised payment partner, tracked delivery through courier partners, clear return policies shown before checkout, and a Help Centre with ticket tracking for every order.' },
    { heading: 'How we keep it trustworthy', body: 'Seller stores marked “Verified” have had their GST, PAN and bank documents reviewed by our team. Every product listing is moderated before it goes live, and suspicious accounts are suspended. We still recommend that you do your own due diligence before making any payment.' },
    { heading: 'Contact us', body: `Email: ${MAIL}\n\nWebsite: https://zorinmart.in — or use the Contact Us page and our team will get back to you within one business day.` },
  ]),

  legal({ slug: 'privacy', title: 'Privacy Policy', summary: `How ZorinMart collects, uses, shares and protects your personal data on the website and mobile app. Effective ${LEGAL_EFFECTIVE_DATE}.` }, [
    { heading: '1. About this policy', body: `This Privacy Policy explains how ZorinMart (“ZorinMart”, “we”, “us”) handles personal data when you use the website https://zorinmart.in and the ZorinMart mobile app for Android and iOS (together, the “Platform”).\n\nWe process personal data in accordance with the Digital Personal Data Protection Act, 2023 (“DPDP Act”), the Information Technology Act, 2000 and the rules made under them. By using the Platform you acknowledge this policy. If you do not agree, please do not use the Platform.` },
    { heading: '2. Personal data we collect', body: 'Data you give us:\n\n• Account details — name, email address, mobile number and password (stored only as a one-way hash).\n\n• Business details — company or trade name, business type, GSTIN, address, city, state, website and the documents you upload for seller verification.\n\n• Content you submit — product listings, photos, prices, buy requirements (RFQs), enquiries, messages, contact-form messages, EV loan enquiries and transport/logistics requests, including the contact details you enter in them.\n\nData collected automatically:\n\n• Device and log data — IP address, browser or device type, operating system, app version, pages or screens visited, and timestamps. We use this to keep the Platform secure, prevent spam and fraud and fix errors.\n\n• Push notification token — if you allow notifications in the app, a Firebase Cloud Messaging token that lets us deliver notifications to your device.\n\n• Cookies and local storage — the website uses a strictly necessary, HttpOnly cookie to keep you signed in, and browser storage for preferences. We do not use advertising cookies or third-party ad trackers.\n\nData we do not collect: we do not access your contacts, call logs, SMS inbox, precise location, microphone or files other than the photos you choose to upload. The app requests camera/photo access only when you choose to upload an image.' },
    { heading: '3. How we use your data', body: '• To create and manage your account and verify your mobile number with a one-time password (OTP).\n\n• To run the marketplace — show your listings, deliver your enquiries and requirements to relevant suppliers, and let suppliers respond to you.\n\n• To verify sellers and moderate listings.\n\n• To process EV loan enquiries and transport requests you submit, including passing them to the partners described below.\n\n• To send service messages — OTPs, enquiry and lead alerts, account and security notices — by SMS, email and push notification.\n\n• To keep the Platform safe — detecting spam, fraud, abuse and unauthorised access, and enforcing our Terms of Use.\n\n• To improve the Platform using aggregated statistics, and to meet legal and tax obligations.\n\nWe send promotional messages only where you have agreed to receive them, and you can opt out at any time. We do not sell your personal data and we do not use it for third-party advertising.' },
    { heading: '4. Legal basis', body: 'We process personal data on the basis of your consent, which you give when you create an account or submit a form, and for legitimate uses permitted by the DPDP Act — for example, providing a service you have asked for, complying with law, and responding to fraud or security incidents. You can withdraw consent at any time (see section 8); this does not affect processing already carried out.' },
    { heading: '5. Who we share data with', body: '• Other users of the Platform — when you send an enquiry or post a requirement, your name, business name, contact details and message are shared with the supplier(s) concerned so they can respond. Seller business profiles and listings are public.\n\n• Lending and finance partners — only when you submit an EV loan enquiry, and only the details in that enquiry. ZorinMart does not decide on loans; the lender does.\n\n• Logistics partners — only when you submit a transport request, and only the details needed to quote and carry out the shipment.\n\n• Service providers who process data on our behalf under contract: cloud hosting and database servers; Google Firebase Cloud Messaging for push notifications; our SMS gateway provider for OTP and alert messages; and our email service provider for transactional emails.\n\n• Authorities — when required by law, court order or a lawful request from a government agency, or to protect the rights, property or safety of our users or the public.\n\n• A successor business — if ZorinMart is involved in a merger, acquisition or sale of assets, subject to this policy.' },
    { heading: '6. How long we keep data', body: '• Account data is kept while your account is active. When you delete your account, your name, email address, mobile number and password are erased straight away (see section 9).\n\n• Enquiries, requirements and service requests are kept for as long as needed to provide the service and resolve disputes, normally up to 3 years, after which they are deleted or anonymised.\n\n• In-app notifications are deleted automatically after 180 days.\n\n• Security and server logs are kept for up to 180 days unless needed to investigate an incident.\n\n• Records we must keep by law (for example tax invoices and payment records) are kept for the period the law requires, usually 8 years.' },
    { heading: '7. How we protect data', body: 'All traffic to the Platform is encrypted in transit with HTTPS/TLS. Passwords are stored only as salted hashes, sensitive secrets are encrypted at rest, access to production systems is limited to authorised staff with multi-factor authentication, and administrative actions are recorded in audit logs. No method of transmission or storage is completely secure, but we work to protect your data and will notify you and the Data Protection Board of India of a personal data breach as required by law.' },
    { heading: '8. Your rights', body: 'Subject to the DPDP Act, you have the right to:\n\n• access a summary of the personal data we hold about you and how it is used;\n\n• correct, complete or update inaccurate data — most of it you can edit yourself under Account settings;\n\n• erase your data by deleting your account;\n\n• withdraw consent you have given;\n\n• nominate another person to exercise these rights in the event of your death or incapacity; and\n\n• raise a grievance with us, and if it is not resolved, complain to the Data Protection Board of India.\n\nTo exercise any right, email us from your registered email address. We will respond within 30 days.' },
    { heading: '9. Deleting your account', body: 'You can delete your account at any time:\n\n• In the app: Account → Delete account → type DELETE → confirm.\n\n• On the website: sign in → Account settings → Delete account.\n\n• Without signing in: follow the steps at https://zorinmart.in/delete-account.\n\nWhen you delete your account we immediately remove your name, email address, mobile number and password, sign you out on every device, delete your notifications and push tokens, take down your product listings and remove your contact details from loan and transport requests. Enquiries you already sent remain with the businesses you contacted. Records we must retain by law are kept in anonymised form for the required period.' },
    { heading: '10. Children', body: 'ZorinMart is a business-to-business platform and is not intended for anyone under 18 years of age. We do not knowingly collect personal data from children. If you believe a child has given us personal data, contact us and we will delete it.' },
    { heading: '11. Third-party links', body: 'Seller websites and other external links on the Platform are run by third parties with their own privacy policies. We are not responsible for their content or practices.' },
    { heading: '12. Changes to this policy', body: 'We may update this policy from time to time. The latest version will always be available on this page with its effective date. If we make significant changes we will notify you by email or in the app before they take effect.' },
    { heading: '13. Contact and grievance officer', body: `For any question, request or complaint about your personal data, contact our Grievance Officer:\n\nGrievance Officer, ZorinMart\n\nEmail: ${MAIL}\n\nWe acknowledge complaints within 24 hours and resolve them within 30 days.` },
  ]),

  legal({ slug: 'terms', title: 'Terms of Use', summary: `The rules for using the ZorinMart website and mobile app. Effective ${LEGAL_EFFECTIVE_DATE}.` }, [
    { heading: '1. Acceptance', body: 'These Terms of Use (“Terms”) govern your use of the ZorinMart website and mobile app (the “Platform”). By creating an account or using the Platform you agree to these Terms and to our Privacy Policy. If you use the Platform on behalf of a business, you confirm that you are authorised to bind that business.' },
    { heading: '2. Eligibility', body: 'The Platform is intended for businesses and professionals. You must be at least 18 years old and able to enter into a binding contract under Indian law.' },
    { heading: '3. Your account', body: 'You must provide accurate information and keep it up to date, keep your password and OTPs confidential, and tell us immediately at the email below if you suspect unauthorised use. You are responsible for all activity on your account. One person or business may not hold multiple accounts to evade limits or suspensions.' },
    { heading: '4. Our role', body: 'ZorinMart is an online marketplace and intermediary under the Information Technology Act, 2000. We help buyers and sellers find each other. Unless we expressly say otherwise for a particular transaction, we are not a party to any contract between buyers and sellers, we do not own or inspect the products listed, and we do not guarantee their quality, safety, legality, delivery or price. Loan decisions are made only by lenders, and shipments are carried out by logistics partners.' },
    { heading: '5. Seller obligations', body: 'Sellers must:\n\n• hold all licences, registrations, homologation and type approvals required for the products they list;\n\n• describe products, specifications, prices, taxes, MOQ and warranty accurately, and keep stock and prices current;\n\n• provide genuine verification documents and a valid GSTIN where applicable;\n\n• honour the quotations and commitments they make to buyers; and\n\n• comply with consumer protection, tax and other applicable laws.\n\nWe may review, edit for formatting, reject or remove any listing, and the “Verified” badge only means that documents were reviewed — it is not an endorsement.' },
    { heading: '6. Buyer obligations', body: 'Buyers must submit genuine requirements and enquiries, use supplier contact details only to transact on the matter enquired about, and carry out their own checks (documents, samples, inspection, references) before paying a supplier.' },
    { heading: '7. Prohibited use', body: 'You must not: post false, misleading, infringing, obscene or unlawful content; list counterfeit, stolen, unsafe or banned products; spam, scrape or harvest user data; impersonate anyone; circumvent security, rate limits or verification; upload malware; or use the Platform to commit fraud. We may remove content and suspend or terminate accounts that break these rules, and report unlawful activity to the authorities.' },
    { heading: '8. Content and licence', body: 'You keep ownership of the content you upload. You grant ZorinMart a non-exclusive, royalty-free licence to host, display, resize and distribute it on the Platform and in our marketing of your listing. You confirm that you have the right to upload it. The ZorinMart name, logo and Platform design belong to us and may not be used without permission.' },
    { heading: '9. Fees', body: 'Browsing, posting requirements and sending enquiries are free for buyers. Some seller features are offered through paid membership plans shown on the Membership Plans page. Prices, inclusions and taxes are shown before you pay, and refunds follow our Refund Policy.' },
    { heading: '10. Disclaimers and liability', body: 'The Platform is provided “as is” and “as available”. To the extent permitted by law, ZorinMart is not liable for losses arising from transactions between users, from content posted by users, or for indirect or consequential losses. Our total liability for any claim relating to the Platform is limited to the fees you paid us in the 12 months before the claim.' },
    { heading: '11. Indemnity', body: 'You agree to indemnify ZorinMart against claims, losses and costs arising from your content, your transactions with other users or your breach of these Terms or the law.' },
    { heading: '12. Suspension and termination', body: 'You may stop using the Platform and delete your account at any time. We may suspend or terminate access if you breach these Terms, if required by law, or to protect users. Sections that by their nature should survive termination will continue to apply.' },
    { heading: '13. Grievances and takedown requests', body: `To report content that is unlawful, infringing or violates these Terms, or to raise any grievance, email our Grievance Officer at ${MAIL} with the link and the reason. We acknowledge complaints within 24 hours and act on them within the timelines set by the Information Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021.` },
    { heading: '14. Governing law', body: 'These Terms are governed by the laws of India. Subject to any applicable dispute-resolution process, the courts having jurisdiction over ZorinMart’s registered office have exclusive jurisdiction.' },
    { heading: '15. Changes', body: 'We may update these Terms. The latest version is always on this page with its effective date; significant changes will be notified by email or in the app. Continuing to use the Platform after the changes take effect means you accept them.' },
  ]),

  legal({ slug: 'refund-policy', title: 'Refund & Cancellation Policy', summary: `Refunds and cancellations for ZorinMart membership plans and services. Effective ${LEGAL_EFFECTIVE_DATE}.` }, [
    { heading: 'Purchases between buyers and sellers', body: 'Products listed on ZorinMart are sold directly by the sellers. ZorinMart does not collect payment for these purchases, so returns, replacements, warranty claims and refunds are handled by the seller under the terms agreed between you. Please agree payment, delivery, warranty and return terms in writing before paying. If a seller does not respond to a genuine complaint, report it to us and we will review the seller’s account.' },
    { heading: 'Membership plans for sellers', body: '• You can cancel a plan request at any time before payment.\n\n• If you are charged twice for the same plan, or the plan is not activated within 2 working days of a successful payment, we will refund the amount in full.\n\n• If you request cancellation within 7 days of activation and have not used any paid benefit (such as viewing paid buy-leads or featured listing), we will refund the fee after deducting payment gateway charges.\n\n• After that, or once paid benefits have been used, plan fees are non-refundable, but your plan stays active until the end of its term.\n\n• If we suspend an account for breaching our Terms of Use, fees for the remaining period are not refunded.' },
    { heading: 'Services (logistics, loan assistance and others)', body: 'Logistics charges are quoted and collected by the logistics partner, and their cancellation terms apply. Loan assistance is free for you; any fees charged by a lender are governed by the lender’s terms. For other paid business services, the cancellation and refund terms are stated in the quotation you accept.' },
    { heading: 'How to request a refund', body: `Email ${MAIL} from your registered email address with your registered mobile number, the plan or service, the payment reference and the reason. We reply within 2 working days. Approved refunds are made to the original payment method within 7–10 working days; your bank may take a little longer to show the credit.` },
  ]),

  legal({ slug: 'shipping-policy', title: 'Shipping & Delivery Policy', summary: `How delivery works for products bought through ZorinMart and for logistics bookings. Effective ${LEGAL_EFFECTIVE_DATE}.` }, [
    { heading: 'Who ships the goods', body: 'ZorinMart is a marketplace. Products are dispatched by the seller from their own location, or through a transporter arranged by the seller, the buyer, or a logistics partner booked on ZorinMart. Shipping charges, dispatch time, mode of transport, transit insurance and the point at which risk passes to the buyer are agreed between the buyer and the seller and should be confirmed in the quotation or purchase order.' },
    { heading: 'Delivery timelines', body: 'Typical timelines are 2–7 working days for parts, batteries and accessories, and 5–15 working days for vehicles and CKD/SKD kits, depending on stock, distance and the transport mode. These are indicative only; the seller’s quotation is the binding commitment.' },
    { heading: 'Logistics bookings on ZorinMart', body: 'When you submit a transport request, our logistics desk or a registered partner shares a quote. The booking is confirmed only after you accept the quote. Loading, unloading, e-way bills, invoices and transit documents are the responsibility of the consignor unless agreed otherwise in the quote.' },
    { heading: 'Inspection on delivery', body: 'Inspect goods at delivery. Note any visible damage or shortage on the delivery receipt, take photos, and inform the seller (and the logistics partner, if used) within 48 hours. Transit damage claims are settled under the transporter’s or insurer’s terms.' },
    { heading: 'Delivery area', body: 'Sellers on ZorinMart deliver across India. Availability for a particular pin code depends on the seller and the transporter. We do not currently support international shipping through the Platform.' },
    { heading: 'Help', body: `For help with a shipment, email ${MAIL} with your enquiry or transport request reference.` },
  ]),
];
