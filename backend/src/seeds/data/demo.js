// FICTIONAL demo stores and products for previewing the ZorinMart marketplace. Every record is flagged
// isDemo and shown with a "Demo listing" label in the UI. None of these sellers are verified.

export const SELLERS = [
  { key: 'soundwave', publicName: 'SoundWave Electronics (Demo)', businessType: 'distributor', city: 'New Delhi', stateSlug: 'delhi', year: 2018, employees: '11–25', response: 94, cats: ['electronics', 'mobiles'],
    about: 'Demo store: earbuds, headphones, speakers and mobile accessories with GST invoice and 7-day replacement.' },
  { key: 'urbanstep', publicName: 'UrbanStep Footwear (Demo)', businessType: 'manufacturer', city: 'Agra', stateSlug: 'uttar-pradesh', year: 2012, employees: '51–100', response: 90, cats: ['fashion', 'sports-fitness'],
    about: 'Demo store: sports shoes, sneakers and casual footwear made in Agra and shipped across India.' },
  { key: 'trendora', publicName: 'Trendora Fashion House (Demo)', businessType: 'manufacturer', city: 'Surat', stateSlug: 'gujarat', year: 2016, employees: '26–50', response: 88, cats: ['fashion'],
    about: 'Demo store: everyday clothing for men and women — kurtis, shirts, t-shirts and denim.' },
  { key: 'mobizone', publicName: 'MobiZone Store (Demo)', businessType: 'dealer', city: 'Mumbai', stateSlug: 'maharashtra', year: 2015, employees: '11–25', response: 92, cats: ['mobiles', 'electronics'],
    about: 'Demo store: smartphones, tablets, chargers and power banks with brand warranty.' },
  { key: 'gharghar', publicName: 'GharGhar Kitchenware (Demo)', businessType: 'manufacturer', city: 'Coimbatore', stateSlug: 'tamil-nadu', year: 2010, employees: '101–250', response: 86, cats: ['home-kitchen', 'appliances'],
    about: 'Demo store: cookware, pressure cookers, mixer grinders and kitchen appliances.' },
  { key: 'glowup', publicName: 'GlowUp Beauty (Demo)', businessType: 'trader', city: 'Bengaluru', stateSlug: 'karnataka', year: 2020, employees: '11–25', response: 89, cats: ['beauty-personal-care'],
    about: 'Demo store: skincare, makeup, fragrances and grooming essentials.' },
  { key: 'fitnation', publicName: 'FitNation Sports (Demo)', businessType: 'manufacturer', city: 'Jalandhar', stateSlug: 'punjab', year: 2011, employees: '51–100', response: 84, cats: ['sports-fitness'],
    about: 'Demo store: cricket bats, yoga mats, dumbbells and fitness accessories from Jalandhar.' },
  { key: 'khilona', publicName: 'Khilona World (Demo)', businessType: 'distributor', city: 'Kolkata', stateSlug: 'west-bengal', year: 2017, employees: '11–25', response: 81, cats: ['toys-baby'],
    about: 'Demo store: soft toys, remote-control cars and learning games for kids.' },
];

export const BRANDS = [
  { name: 'Zoundz', seller: 'soundwave', accent: '#073A98', segments: ['Earbuds', 'Headphones', 'Speakers'], featured: true },
  { name: 'StrideX', seller: 'urbanstep', accent: '#FF7A00', segments: ['Sports shoes', 'Sneakers'], featured: true },
  { name: 'Trendora', seller: 'trendora', accent: '#DB2777', segments: ['Kurtis', 'T-shirts', 'Denim'], featured: true },
  { name: 'Novaphone', seller: 'mobizone', accent: '#0F172A', segments: ['Smartphones', 'Tablets'], featured: true },
  { name: 'GharGhar', seller: 'gharghar', accent: '#16A34A', segments: ['Cookware', 'Appliances'], featured: true },
  { name: 'GlowUp', seller: 'glowup', accent: '#9333EA', segments: ['Skincare', 'Makeup'], featured: true },
  { name: 'FitNation', seller: 'fitnation', accent: '#EA580C', segments: ['Cricket', 'Fitness'] },
];

const spec = (o) => Object.entries(o).map(([label, value]) => ({ label, value }));

// [title, category, subcategory, sellerKey, image, priceRupees, mrpRupees, stock, specs, brand?, featured?, tags?]
export const PRODUCTS = [
  // Electronics
  ['Zoundz Wireless Earbuds with Noise Cancellation', 'electronics', 'headphones-earbuds', 'soundwave', 'earbuds-white', 999, 1999, 120, { Bluetooth: '5.3', 'Battery life': 'Up to 30 h with case', 'Noise cancellation': 'Active (ANC)', 'Water resistance': 'IPX4', Warranty: '1 year' }, 'Zoundz', true, ['earbuds', 'tws', 'wireless']],
  ['Zoundz Over-Ear Bluetooth Headphones', 'electronics', 'headphones-earbuds', 'soundwave', 'headphones-blue', 1799, 3999, 60, { Bluetooth: '5.2', 'Battery life': '40 h', Drivers: '40 mm', Mic: 'Built-in' }, 'Zoundz', true, ['headphones']],
  ['Zoundz Portable Bluetooth Speaker 16W', 'electronics', 'speakers', 'soundwave', 'speaker-orange', 1499, 2999, 45, { Output: '16 W', 'Battery life': '12 h', 'Water resistance': 'IPX6' }, 'Zoundz', false, ['speaker']],
  ['Zoundz Smart Watch with Calling & SpO2', 'electronics', 'smart-watches', 'soundwave', 'watch-black', 1999, 4999, 80, { Display: '1.85" HD', Calling: 'Bluetooth', Sensors: 'Heart rate, SpO2', 'Battery life': '7 days' }, 'Zoundz', true, ['smartwatch']],
  ['Novaphone ProBook 14" Laptop (Intel i5, 16 GB)', 'electronics', 'laptops', 'mobizone', 'laptop-grey', 48990, 62990, 12, { Processor: 'Intel Core i5 (12th gen)', RAM: '16 GB', Storage: '512 GB SSD', Display: '14" FHD' }, 'Novaphone', false, ['laptop']],

  // Mobiles
  ['Novaphone N5 5G (8 GB RAM, 128 GB)', 'mobiles', 'smartphones', 'mobizone', 'phone-blue', 14999, 19999, 35, { RAM: '8 GB', Storage: '128 GB', Display: '6.7" AMOLED 120 Hz', Battery: '5000 mAh', Camera: '50 MP + 8 MP' }, 'Novaphone', true, ['5g', 'smartphone']],
  ['Novaphone N3 (6 GB RAM, 128 GB) Midnight Black', 'mobiles', 'smartphones', 'mobizone', 'phone-black', 10499, 13999, 50, { RAM: '6 GB', Storage: '128 GB', Display: '6.5" HD+', Battery: '6000 mAh' }, 'Novaphone', false, ['smartphone']],
  ['Novaphone Tab 10 (Wi-Fi, 64 GB)', 'mobiles', 'tablets', 'mobizone', 'tablet-grey', 12999, 17999, 20, { Display: '10.1" FHD', RAM: '4 GB', Storage: '64 GB', Battery: '7040 mAh' }, 'Novaphone', false, ['tablet']],
  ['MobiZone 20000 mAh Fast-Charging Power Bank', 'mobiles', 'power-banks', 'mobizone', 'powerbank-black', 1299, 2499, 150, { Capacity: '20000 mAh', Output: '22.5 W', Ports: 'USB-C + 2× USB-A' }, null, false, ['power bank']],

  // Fashion
  ['StrideX Running Sports Shoes for Men', 'fashion', 'footwear', 'urbanstep', 'shoes-navy', 1499, 2999, 90, { Upper: 'Breathable mesh', Sole: 'EVA cushioned', Sizes: 'UK 6–11', Closure: 'Lace-up' }, 'StrideX', true, ['shoes', 'sports shoes', 'running']],
  ['StrideX Casual White Sneakers', 'fashion', 'footwear', 'urbanstep', 'shoes-white', 1299, 2499, 70, { Upper: 'Synthetic leather', Sole: 'Rubber', Sizes: 'UK 6–11' }, 'StrideX', false, ['sneakers']],
  ['Trendora Printed Cotton Kurti', 'fashion', 'womens-clothing', 'trendora', 'kurti-pink', 549, 1299, 140, { Fabric: '100% cotton', Fit: 'Straight', Sizes: 'S–XXL', Care: 'Machine wash' }, 'Trendora', true, ['kurti', 'women']],
  ['Trendora Men\'s Solid Polo T-Shirt (Pack of 2)', 'fashion', 'mens-clothing', 'trendora', 'tshirt-blue', 699, 1499, 200, { Fabric: 'Cotton blend', Fit: 'Regular', Sizes: 'S–XXL' }, 'Trendora', false, ['t-shirt', 'men']],
  ['Trendora Slim-Fit Stretch Jeans', 'fashion', 'mens-clothing', 'trendora', 'jeans-blue', 899, 1999, 110, { Fabric: 'Denim with stretch', Fit: 'Slim', Sizes: '28–38' }, 'Trendora', false, ['jeans']],
  ['UrbanStep Laptop Backpack 30L', 'fashion', 'bags-luggage', 'urbanstep', 'backpack-orange', 899, 1799, 75, { Capacity: '30 L', Laptop: 'Up to 15.6"', Material: 'Water-resistant polyester' }, null, false, ['backpack', 'bag']],
  ['Trendora Polarised Sunglasses', 'fashion', 'watches-eyewear', 'trendora', 'sunglasses-black', 399, 999, 160, { Lens: 'Polarised, UV400', Frame: 'TR90' }, 'Trendora', false, ['sunglasses']],

  // Home & kitchen + appliances
  ['GharGhar 750W Mixer Grinder with 3 Jars', 'appliances', 'kitchen-appliances', 'gharghar', 'mixer-white', 2499, 4299, 40, { Power: '750 W', Jars: '3 stainless steel', Warranty: '2 years' }, 'GharGhar', true, ['mixer', 'grinder']],
  ['GharGhar 4.2L Digital Air Fryer', 'appliances', 'kitchen-appliances', 'gharghar', 'airfryer-black', 3999, 6999, 25, { Capacity: '4.2 L', Power: '1400 W', Presets: '8' }, 'GharGhar', false, ['air fryer']],
  ['GharGhar 5L Stainless Steel Pressure Cooker', 'home-kitchen', 'cookware', 'gharghar', 'cooker-steel', 1299, 2199, 60, { Capacity: '5 L', Material: 'Stainless steel', Base: 'Induction-ready' }, 'GharGhar', false, ['pressure cooker']],
  ['GharGhar Non-Stick Cookware Set (3 pcs)', 'home-kitchen', 'cookware', 'gharghar', 'cookware-red', 1599, 2999, 35, { Includes: 'Kadai, fry pan, tawa', Coating: 'PFOA-free non-stick' }, 'GharGhar', false, ['cookware']],
  ['GharGhar Insulated Steel Water Bottle 1L', 'home-kitchen', 'kitchen-tools', 'gharghar', 'bottle-blue', 449, 899, 220, { Capacity: '1 L', Insulation: 'Hot 12 h / Cold 24 h' }, 'GharGhar', false, ['bottle']],

  // Beauty
  ['GlowUp Vitamin C Face Serum 30 ml', 'beauty-personal-care', 'skincare', 'glowup', 'serum-orange', 349, 699, 180, { Volume: '30 ml', 'Skin type': 'All', Key: '10% Vitamin C' }, 'GlowUp', true, ['serum', 'skincare']],
  ['GlowUp Matte Liquid Lipstick (Set of 3)', 'beauty-personal-care', 'makeup', 'glowup', 'lipstick-red', 499, 999, 130, { Finish: 'Matte', Shades: '3', Wear: 'Up to 12 h' }, 'GlowUp', false, ['lipstick']],
  ['GlowUp Men\'s Cordless Beard Trimmer', 'beauty-personal-care', 'mens-grooming', 'glowup', 'trimmer-black', 899, 1799, 65, { Runtime: '90 min', Settings: '20 length settings', Charging: 'USB-C' }, 'GlowUp', false, ['trimmer']],

  // Sports + toys
  ['FitNation Anti-Slip Yoga Mat 6 mm', 'sports-fitness', 'yoga', 'fitnation', 'yogamat-purple', 499, 1199, 150, { Thickness: '6 mm', Material: 'TPE', Size: '183 × 61 cm' }, 'FitNation', false, ['yoga mat']],
  ['FitNation PVC Dumbbells 2 × 5 kg', 'sports-fitness', 'fitness-equipment', 'fitnation', 'dumbbell-black', 999, 1799, 55, { Weight: '2 × 5 kg', Material: 'PVC coated' }, 'FitNation', false, ['dumbbells']],
  ['FitNation Kashmir Willow Cricket Bat', 'sports-fitness', 'cricket', 'fitnation', 'bat-wood', 1199, 2299, 40, { Willow: 'Kashmir', Size: 'Full size (SH)', Weight: '1.1–1.2 kg' }, 'FitNation', false, ['cricket bat']],
  ['Khilona Soft Teddy Bear 60 cm', 'toys-baby', 'soft-toys', 'khilona', 'teddy-brown', 599, 1199, 90, { Height: '60 cm', Material: 'Plush, child-safe' }, null, false, ['teddy']],
  ['Khilona Remote Control Racing Car', 'toys-baby', 'rc-toys', 'khilona', 'rccar-red', 899, 1699, 45, { Scale: '1:18', Battery: 'Rechargeable', Range: '30 m' }, null, false, ['rc car', 'toy']],
];

export { spec };
