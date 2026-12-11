// ZorinMart marketplace taxonomy (admin-editable after seeding). Images live in frontend/public/images.
export const CATEGORIES = [
  {
    name: 'Mobiles', slug: 'mobiles', icon: 'Smartphone', sortOrder: 1,
    description: 'Smartphones, feature phones, tablets and mobile accessories from trusted sellers.',
    attributes: [
      { key: 'ram', label: 'RAM', type: 'select', options: ['4 GB', '6 GB', '8 GB', '12 GB'], filterable: true },
      { key: 'storage', label: 'Storage', type: 'select', options: ['64 GB', '128 GB', '256 GB', '512 GB'], filterable: true },
    ],
    children: [['Smartphones', 'smartphones'], ['Feature Phones', 'feature-phones'], ['Tablets', 'tablets'], ['Mobile Accessories', 'mobile-accessories'], ['Power Banks', 'power-banks']],
  },
  {
    name: 'Fashion', slug: 'fashion', icon: 'Shirt', sortOrder: 2,
    description: 'Clothing, footwear, bags and accessories for men, women and kids.',
    attributes: [{ key: 'size', label: 'Size', type: 'select', options: ['S', 'M', 'L', 'XL', 'XXL'], filterable: true }],
    children: [["Men's Clothing", 'mens-clothing'], ["Women's Clothing", 'womens-clothing'], ['Footwear', 'footwear'], ['Bags & Luggage', 'bags-luggage'], ['Watches & Eyewear', 'watches-eyewear']],
  },
  {
    name: 'Electronics', slug: 'electronics', icon: 'Headphones', sortOrder: 3,
    description: 'Audio, wearables, laptops, cameras and smart gadgets.',
    children: [['Headphones & Earbuds', 'headphones-earbuds'], ['Speakers', 'speakers'], ['Smart Watches', 'smart-watches'], ['Laptops', 'laptops'], ['Computer Accessories', 'computer-accessories']],
  },
  {
    name: 'Home & Kitchen', slug: 'home-kitchen', icon: 'House', sortOrder: 4,
    description: 'Cookware, kitchen tools, home décor, furnishing and storage.',
    children: [['Cookware', 'cookware'], ['Kitchen Tools', 'kitchen-tools'], ['Home Décor', 'home-decor'], ['Bed & Bath', 'bed-bath'], ['Storage', 'storage']],
  },
  {
    name: 'Appliances', slug: 'appliances', icon: 'Microwave', sortOrder: 5,
    description: 'Kitchen and home appliances — mixers, air fryers, fans, irons and more.',
    children: [['Kitchen Appliances', 'kitchen-appliances'], ['Fans & Coolers', 'fans-coolers'], ['Irons & Garment Care', 'irons'], ['Water Purifiers', 'water-purifiers']],
  },
  {
    name: 'Beauty & Personal Care', slug: 'beauty-personal-care', icon: 'Sparkles', sortOrder: 6,
    description: 'Skincare, makeup, fragrances, grooming and personal-care devices.',
    children: [['Skincare', 'skincare'], ['Makeup', 'makeup'], ['Fragrances', 'fragrances'], ["Men's Grooming", 'mens-grooming']],
  },
  {
    name: 'Sports & Fitness', slug: 'sports-fitness', icon: 'Dumbbell', sortOrder: 7,
    description: 'Fitness equipment, sportswear, cricket, cycling and outdoor gear.',
    children: [['Fitness Equipment', 'fitness-equipment'], ['Cricket', 'cricket'], ['Yoga', 'yoga'], ['Outdoor & Cycling', 'outdoor-cycling']],
  },
  {
    name: 'Toys & Baby', slug: 'toys-baby', icon: 'Baby', sortOrder: 8,
    description: 'Toys, games, baby care and school essentials.',
    children: [['Soft Toys', 'soft-toys'], ['Remote Control Toys', 'rc-toys'], ['Learning & Games', 'learning-games'], ['Baby Care', 'baby-care']],
  },
];

export const REGIONS = [
  ['Delhi NCR', 'delhi', 'Sellers from the capital region'], ['Uttar Pradesh', 'uttar-pradesh', 'Handicrafts, textiles & more'],
  ['Maharashtra', 'maharashtra', 'Fashion, electronics & home'], ['Karnataka', 'karnataka', 'Gadgets, silk & coffee'],
  ['Tamil Nadu', 'tamil-nadu', 'Textiles, appliances & kitchenware'], ['Gujarat', 'gujarat', 'Textiles, kitchenware & snacks'],
  ['Telangana', 'telangana', 'Pearls, electronics & handloom'], ['Rajasthan', 'rajasthan', 'Handicrafts, jewellery & décor'],
  ['West Bengal', 'west-bengal', 'Handloom, sweets & crafts'], ['Punjab', 'punjab', 'Sports goods & phulkari'],
  ['Haryana', 'haryana', 'Home & lifestyle sellers'], ['Kerala', 'kerala', 'Spices, coir & ayurveda'],
  ['Madhya Pradesh', 'madhya-pradesh', 'Chanderi, crafts & more'], ['Bihar', 'bihar', 'Madhubani art & local products'],
];

export const INDIA_STATE_NAME = Object.fromEntries(REGIONS.map(([n, s]) => [s, n]));
