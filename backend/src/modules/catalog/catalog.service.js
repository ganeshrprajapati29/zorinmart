import { Category } from '../../models/Category.js';
import { Product } from '../../models/Product.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { Brand } from '../../models/Brand.js';
import { Region } from '../../models/Content.js';
import { ApiError } from '../../utils/ApiError.js';
import { escapeRegex, pageMeta } from '../../utils/http.js';
import { publicStorefront, subscriptionStatus } from '../../services/storefront.js';
import { WARRANTY_LABELS, buyOptions, modelConfig, modelName, specList } from '../../services/orders.js';
import { extraFieldLabels } from '../../services/listingForms.js';

const PACKING_GROUP = 'Packing list';

const SELLER_CARD_FIELDS = 'publicName slug verificationStatus city state logo businessType';

/** Shape a populated product document into the public card contract. */
export function toProductCard(p) {
  const seller = p.sellerId && typeof p.sellerId === 'object' ? p.sellerId : null;
  const category = p.categoryId && typeof p.categoryId === 'object' ? p.categoryId : null;
  return {
    id: p._id,
    title: p.title,
    slug: p.slug,
    image: p.images?.[0] || null,
    priceMinor: p.priceMinor ?? null,
    mrpMinor: p.mrpMinor ?? null,
    inStock: p.stockQty == null ? true : p.stockQty > 0,
    currency: p.currency,
    priceUnit: p.priceUnit,
    moq: p.moq,
    moqUnit: p.moqUnit,
    location: p.location,
    category: category ? { name: category.name, slug: category.slug } : null,
    seller: seller
      ? {
          name: seller.publicName,
          slug: seller.slug,
          verified: seller.verificationStatus === 'verified',
        }
      : null,
  };
}

// ---------- Categories ----------

export async function getCategoryTree({ withCounts = true } = {}) {
  const categories = await Category.find({ isActive: true }).sort({ level: 1, sortOrder: 1, name: 1 }).lean();
  let counts = new Map();
  if (withCounts) {
    const [byCat, bySub] = await Promise.all([
      Product.aggregate([{ $match: { status: 'published' } }, { $group: { _id: '$categoryId', n: { $sum: 1 } } }]),
      Product.aggregate([{ $match: { status: 'published', subcategoryId: { $ne: null } } }, { $group: { _id: '$subcategoryId', n: { $sum: 1 } } }]),
      Product.aggregate([{ $match: { status: 'published', childCategoryId: { $ne: null } } }, { $group: { _id: '$childCategoryId', n: { $sum: 1 } } }]),
    ]).then(([a, b, c]) => [a, [...b, ...c]]);
    counts = new Map([...byCat, ...bySub].map((r) => [String(r._id), r.n]));
  }
  const byId = new Map(categories.map((c) => [String(c._id), { ...c, id: c._id, productCount: counts.get(String(c._id)) || 0, children: [] }]));
  const roots = [];
  for (const node of byId.values()) {
    if (node.parentId && byId.has(String(node.parentId))) byId.get(String(node.parentId)).children.push(node);
    else if (!node.parentId) roots.push(node);
  }
  return roots;
}

export async function getCategoryBySlug(slug, subslug) {
  const parent = await Category.findOne({ slug, parentId: null, isActive: true }).lean();
  if (!parent) {
    // A bare sub-category slug (/category/electric-cycle, app deep links, admin "open" links):
    // resolve it under its parent so the same data comes back as /category/parent/sub.
    if (!subslug) {
      const sub = await Category.findOne({ slug, parentId: { $ne: null }, isActive: true }).populate({ path: 'parentId', select: 'slug isActive' }).lean();
      if (sub?.parentId?.isActive) return getCategoryBySlug(sub.parentId.slug, sub.slug);
    }
    throw ApiError.notFound('Category not found');
  }
  const children = await Category.find({ parentId: parent._id, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();

  let current = parent;
  if (subslug) {
    current = children.find((c) => c.slug === subslug);
    if (!current) throw ApiError.notFound('Subcategory not found');
  }

  const counts = await Product.aggregate([
    { $match: { status: 'published', subcategoryId: { $in: children.map((c) => c._id) } } },
    { $group: { _id: '$subcategoryId', n: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.n]));
  const grandkids = await Category.find({ parentId: { $in: children.map((c) => c._id) }, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
  const grandCounts = new Map((grandkids.length ? await Product.aggregate([{ $match: { status: 'published', childCategoryId: { $in: grandkids.map((g) => g._id) } } }, { $group: { _id: '$childCategoryId', n: { $sum: 1 } } }]) : []).map((c) => [String(c._id), c.n]));

  const breadcrumbs = [{ name: 'Categories', href: '/categories' }, { name: parent.name, href: `/category/${parent.slug}` }];
  if (subslug) breadcrumbs.push({ name: current.name, href: `/category/${parent.slug}/${current.slug}` });

  // Third level: child categories of the open sub-category (main → sub → child).
  let childCategories = [];
  if (subslug) {
    const kids = await Category.find({ parentId: current._id, isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
    const kidCounts = new Map((await Product.aggregate([{ $match: { status: 'published', childCategoryId: { $in: kids.map((k) => k._id) } } }, { $group: { _id: '$childCategoryId', n: { $sum: 1 } } }])).map((c) => [String(c._id), c.n]));
    childCategories = kids.map((c) => ({ id: c._id, name: c.name, slug: c.slug, image: c.image, productCount: kidCounts.get(String(c._id)) || 0 }));
  }

  return {
    childCategories,
    category: { ...current, id: current._id },
    parent: subslug ? { id: parent._id, name: parent.name, slug: parent.slug } : null,
    children: children.map((c) => ({
      id: c._id, name: c.name, slug: c.slug, image: c.image, icon: c.icon, productCount: countMap.get(String(c._id)) || 0,
      children: grandkids.filter((g) => String(g.parentId) === String(c._id)).map((g) => ({ id: g._id, name: g.name, slug: g.slug, image: g.image, productCount: grandCounts.get(String(g._id)) || 0 })),
    })),
    breadcrumbs,
  };
}

// ---------- Products ----------

const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { priceMinor: 1, createdAt: -1 },
  price_desc: { priceMinor: -1, createdAt: -1 },
  popular: { views: -1, createdAt: -1 },
  relevance: { isFeatured: -1, views: -1, createdAt: -1 },
};

export async function buildProductFilter(q) {
  const filter = { status: 'published' };
  const and = [];

  if (q.category) {
    const parent = await Category.findOne({ slug: q.category, parentId: null }).select('_id').lean();
    if (!parent) return null;
    filter.categoryId = parent._id;
    if (q.sub) {
      const sub = await Category.findOne({ slug: q.sub, parentId: parent._id }).select('_id').lean();
      if (!sub) return null;
      filter.subcategoryId = sub._id;
      if (q.child) {
        const child = await Category.findOne({ slug: q.child, parentId: sub._id }).select('_id').lean();
        if (!child) return null;
        filter.childCategoryId = child._id;
      }
    }
  }

  if (q.state) filter['location.stateSlug'] = q.state;

  if (q.minPrice != null || q.maxPrice != null) {
    filter.priceMinor = {};
    if (q.minPrice != null) filter.priceMinor.$gte = Math.round(q.minPrice * 100);
    if (q.maxPrice != null) filter.priceMinor.$lte = Math.round(q.maxPrice * 100);
  }
  if (q.moqMax != null) filter.moq = { $lte: q.moqMax };

  if (q.seller || q.verified) {
    const sellerFilter = { status: 'active' };
    if (q.seller) sellerFilter.slug = q.seller;
    if (q.verified) sellerFilter.verificationStatus = 'verified';
    const sellers = await SellerProfile.find(sellerFilter).select('_id').lean();
    filter.sellerId = { $in: sellers.map((s) => s._id) };
  }

  if (q.brand) {
    const brand = await Brand.findOne({ slug: q.brand }).select('_id').lean();
    if (!brand) return null;
    filter.brandId = brand._id;
  }

  if (q.featured) filter.isFeatured = true;
  if (q.type) filter.productType = new RegExp(`^${escapeRegex(q.type)}$`, 'i');

  if (q.q) {
    const tokens = q.q.trim().split(/\s+/).filter((t) => t.length > 1).slice(0, 6);
    for (const token of tokens) {
      const rx = new RegExp(escapeRegex(token), 'i');
      const cats = await Category.find({ name: rx }).select('_id').lean();
      const catIds = cats.map((c) => c._id);
      and.push({
        $or: [
          { title: rx },
          { tags: rx },
          { shortDescription: rx },
          ...(catIds.length ? [{ categoryId: { $in: catIds } }, { subcategoryId: { $in: catIds } }] : []),
        ],
      });
    }
  }

  if (and.length) filter.$and = and;
  return filter;
}

/** Brands and product types available inside the current listing (category / sub / child / search), with counts. */
export async function productFacets(query) {
  const filter = await buildProductFilter({ ...query, brand: undefined, type: undefined });
  if (!filter) return { brands: [], productTypes: [] };
  const [brands, types] = await Promise.all([
    Product.aggregate([{ $match: { ...filter, brandId: { $ne: null } } }, { $group: { _id: '$brandId', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 40 }]),
    Product.aggregate([{ $match: { ...filter, productType: { $nin: [null, ''] } } }, { $group: { _id: { $toLower: '$productType' }, label: { $first: '$productType' }, n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 30 }]),
  ]);
  const docs = await Brand.find({ _id: { $in: brands.map((b) => b._id) }, status: 'active' }).select('name slug').lean();
  const byId = new Map(docs.map((d) => [String(d._id), d]));
  return {
    brands: brands.map((b) => byId.get(String(b._id)) && { name: byId.get(String(b._id)).name, slug: byId.get(String(b._id)).slug, count: b.n }).filter(Boolean),
    productTypes: types.map((t) => ({ name: t.label, count: t.n })),
  };
}

export async function listProducts(query, pagination) {
  const filter = await buildProductFilter(query);
  if (!filter) return { items: [], meta: pageMeta(pagination, 0) };

  const sort = SORTS[query.sort] || SORTS.relevance;
  const [docs, total] = await Promise.all([
    Product.find(filter)
      .sort(sort)
      .skip(pagination.skip)
      .limit(pagination.limit)
      .populate('sellerId', SELLER_CARD_FIELDS)
      .populate('categoryId', 'name slug')
      .lean(),
    Product.countDocuments(filter),
  ]);
  return { items: docs.map(toProductCard), meta: pageMeta(pagination, total) };
}

/** Seller-entered listing details shown to buyers: each model with specs, colours and price options, plus item rows. */
const CKD_LABELS = [
  ['modelType', 'Model type'], ['modelName', 'Model name'], ['containerType', 'Container type'], ['qtyPerContainer', 'Quantity per container'], ['oemBrand', 'OEM brand'],
  ['chassisWeight', 'Chassis weight', 'kg'], ['bodyMaterial', 'Body material'], ['motor', 'Motor'], ['motorBrand', 'Motor brand'], ['controller', 'Controller'], ['controllerCurrent', 'Controller current'],
];
const CKD_PRICES = [
  ['singleQty', 'singleNoWarranty', 'singleWarranty', 'Single light model'],
  ['doubleQty', 'doubleNoWarranty', 'doubleWarranty', 'Double light model'],
];
const safeUpload = (u) => typeof u === 'string' && /^\/uploads\/[\w\-/.]+\.(webp|png|jpe?g)$/i.test(u);

/** CKD / SKD container listing shown on the product page. */
function ckdDetails(d, extra = {}) {
  if (!d || typeof d !== 'object') return null;
  const specs = [
    ...CKD_LABELS.filter(([k]) => d[k] !== '' && d[k] != null).map(([k, label, unit]) => ({ label, value: unit && /^\d+(\.\d+)?$/.test(String(d[k])) ? `${d[k]} ${unit}` : String(d[k]) })),
    ...specList(Object.fromEntries(Object.entries(d).filter(([k, v]) => k.startsWith('x_') && (typeof v === 'string' || typeof v === 'number'))), extra),
  ];
  const mix = d.modelType === 'Mix model';
  const rows = CKD_PRICES.filter((_, i) => i === 0 || mix).map(([q, no, w, label]) => ({ label, quantity: Number(d[q]) || 0, noWarrantyMinor: Number(d[no]) > 0 ? Math.round(d[no] * 100) : null, warrantyMinor: Number(d[w]) > 0 ? Math.round(d[w] * 100) : null })).filter((r) => r.quantity || r.noWarrantyMinor || r.warrantyMinor);
  const total = (key) => rows.reduce((sum, r) => sum + r.quantity * (r[key] || 0), 0);
  const photos = (Array.isArray(d.modelPhotos) ? d.modelPhotos : []).filter(safeUpload).slice(0, 5);
  const colours = (Array.isArray(d.colourQty) ? d.colourQty : []).filter((c) => c && c.color).map((c) => ({ color: String(c.color).slice(0, 40), qty: Number(c.qty) || 0 })).slice(0, 30);
  if (!specs.length && !rows.length && !photos.length && !colours.length) return null;
  return { specs, rows, totalNoWarrantyMinor: total('noWarrantyMinor'), totalWarrantyMinor: total('warrantyMinor'), photos, colours };
}

const minor = (v) => (Number(v) > 0 ? Math.round(Number(v) * 100) : null);

/** Colour × battery price table of a vehicle model (the seller's "Summary" with remarks). */
function priceSummary(m, cfg) {
  if (!cfg.configurable) return [];
  const remarks = m.summaryRemarks && typeof m.summaryRemarks === 'object' ? m.summaryRemarks : {};
  const colours = cfg.colours.length ? cfg.colours.map((c, ci) => ({ ...c, ci })) : [{ ci: -1 }];
  const rows = [];
  for (const c of colours) {
    for (const [bi, b] of [[-1, null], ...cfg.batteries.map((x, i) => [i, x])]) {
      const vehicleNo = minor(c.price) || cfg.base.no;
      const vehicleYes = minor(c.warrantyPrice) || cfg.base.yes;
      const add = b ? minor(b.price) || 0 : 0;
      rows.push({
        colour: c.ci >= 0 ? String(c.name) : '', battery: b ? String(b.label) : 'Without battery', warranty: b?.variant?.warranty || '',
        priceMinor: vehicleNo ? vehicleNo + add : null, warrantyPriceMinor: vehicleYes ? vehicleYes + add : null,
        remarks: String(remarks[`${c.ci}|${bi}`] || '').slice(0, 200),
      });
    }
  }
  return rows.slice(0, 60);
}

function publicListing(ld, currency = 'INR', extra = {}) {
  if (!ld || typeof ld !== 'object') return null;
  const all = Array.isArray(ld.products) ? ld.products : [];
  const models = all.map((m, index) => {
    const cfg = modelConfig(m);
    return {
      index, // matches buyOptions().modelIndex
      name: modelName(m, index, all.length),
      colors: m.colors || '', launchYear: m.launchYear || null,
      mrpMinor: minor(m.mrp), dealerPriceMinor: minor(m.dealerPrice), priceMinor: minor(m.price),
      priceNoWarrantyMinor: cfg.base.no, priceWarrantyMinor: cfg.base.yes,
      colorways: cfg.colours.map((c) => ({ name: String(c.name), hex: /^#[0-9a-f]{6}$/i.test(c.hex || '') ? c.hex : null, images: (Array.isArray(c.images) ? c.images : []).filter(safeUpload).slice(0, 8), priceMinor: minor(c.price), warrantyPriceMinor: minor(c.warrantyPrice) })),
      batteries: cfg.batteries.map((b) => ({ label: String(b.label), priceMinor: minor(b.price), warrantyPriceMinor: minor(b.warrantyPrice) })),
      batteryVariants: (Array.isArray(m.batteryVariants) ? m.batteryVariants : []).filter((v) => v && typeof v === 'object').slice(0, 10).map((v) => ({
        type: v.type || '', condition: v.condition || '', chemistry: v.chemistry || '', voltage: v.voltage ?? '', capacity: v.capacity ?? '', chargingTime: v.chargingTime || '', range: v.range ?? '',
        warranty: v.warranty || '', priceMinor: minor(v.price), remarks: v.remarks || '',
      })),
      summary: priceSummary(m, cfg),
      specs: specList(m.specs, extra),
      pricing: (Array.isArray(m.pricing) ? m.pricing : []).filter((r) => Number(r.price) > 0 && !(cfg.configurable && WARRANTY_LABELS.includes(r.label))).map((r) => ({ label: r.label, priceMinor: Math.round(r.price * 100) })),
    };
  }).filter((m) => m.name || m.specs.length || m.pricing.length || m.colorways.length || m.priceNoWarrantyMinor || m.priceWarrantyMinor || m.priceMinor);
  const rows = Array.isArray(ld.items) ? ld.items : [];
  const items = rows.filter((i) => i.group !== PACKING_GROUP).map((i) => ({ group: i.group || '', name: i.name, moq: i.moq || null, priceMinor: minor(i.price), unit: i.unit || '' }));
  const packingList = rows.filter((i) => i.group === PACKING_GROUP).map((i) => ({ sn: i.sn || '', name: i.name, cn: i.cn || '', boxes: i.boxes ?? null, perBox: i.perBox ?? null, qty: i.qty ?? null, unit: i.unit || '' }));
  const ckd = ld.category === 'ckd-container' ? ckdDetails(ld.details, extra) : null;
  if (!models.length && !items.length && !packingList.length && !ld.notes && !ckd) return null;
  return { currency, models, items, packingList, notes: ld.notes || '', ...(ckd ? { ckd } : {}) };
}

export async function getProductBySlug(slug) {
  const extraLabels = await extraFieldLabels();
  const product = await Product.findOneAndUpdate({ slug, status: 'published' }, { $inc: { views: 1 } }, { returnDocument: 'after' })
    .populate('sellerId', `${SELLER_CARD_FIELDS} about yearEstablished employeeRange responseRate coverImage`)
    .populate('categoryId', 'name slug')
    .populate('subcategoryId', 'name slug')
    .populate('childCategoryId', 'name slug')
    .populate('brandId', 'name slug logo accent')
    .lean();
  if (!product) throw ApiError.notFound('Product not found');

  const seller = product.sellerId;
  const [related, sellerProductCount] = await Promise.all([
    Product.find({ status: 'published', _id: { $ne: product._id }, categoryId: product.categoryId._id })
      .sort({ isFeatured: -1, views: -1 })
      .limit(10)
      .populate('sellerId', SELLER_CARD_FIELDS)
      .populate('categoryId', 'name slug')
      .lean(),
    Product.countDocuments({ status: 'published', sellerId: seller._id }),
  ]);

  const breadcrumbs = [{ name: 'Home', href: '/' }, { name: product.categoryId.name, href: `/category/${product.categoryId.slug}` }];
  if (product.subcategoryId) {
    breadcrumbs.push({ name: product.subcategoryId.name, href: `/category/${product.categoryId.slug}/${product.subcategoryId.slug}` });
    if (product.childCategoryId) breadcrumbs.push({ name: product.childCategoryId.name, href: `/category/${product.categoryId.slug}/${product.subcategoryId.slug}?child=${product.childCategoryId.slug}` });
  }

  return {
    product: {
      id: product._id,
      title: product.title,
      slug: product.slug,
      shortDescription: product.shortDescription,
      description: product.description,
      specifications: product.specifications,
      listing: publicListing(product.listingDetails, product.currency || 'INR', extraLabels),
      buyOptions: buyOptions(product).map(({ modelIndex, ...o }) => ({ ...o, modelIndex, specs: modelIndex != null ? specList(product.listingDetails?.products?.[modelIndex]?.specs, extraLabels) : [] })),
      images: product.images,
      representativeImages: !!product.representativeImages,
      priceMinor: product.priceMinor ?? null,
      mrpMinor: product.mrpMinor ?? null,
      stockQty: product.stockQty ?? null,
      currency: product.currency,
      priceUnit: product.priceUnit,
      moq: product.moq,
      moqUnit: product.moqUnit,
      location: product.location,
      tags: product.tags,
      updatedAt: product.updatedAt,
      category: { name: product.categoryId.name, slug: product.categoryId.slug },
      subcategory: product.subcategoryId ? { name: product.subcategoryId.name, slug: product.subcategoryId.slug } : null,
      childCategory: product.childCategoryId ? { name: product.childCategoryId.name, slug: product.childCategoryId.slug } : null,
      productType: product.productType || '',
      variants: (product.variants || []).map((v) => ({ name: v.name, sku: v.sku || '', priceMinor: v.priceMinor, moq: v.moq || product.moq })),
      brand: product.brandId ? { name: product.brandId.name, slug: product.brandId.slug, accent: product.brandId.accent } : null,
      seo: product.seo,
    },
    seller: {
      id: seller._id,
      name: seller.publicName,
      slug: seller.slug,
      verified: seller.verificationStatus === 'verified',
      city: seller.city,
      state: seller.state,
      businessType: seller.businessType,
      yearEstablished: seller.yearEstablished,
      employeeRange: seller.employeeRange,
      responseRate: seller.responseRate,
      productCount: sellerProductCount,
    },
    related: related.map(toProductCard),
    breadcrumbs,
  };
}

// ---------- Suppliers ----------

export async function listSuppliers(q, pagination) {
  const filter = { status: 'active' };
  if (q.state) filter.stateSlug = q.state;
  if (q.verified) filter.verificationStatus = 'verified';
  if (q.type) filter.businessType = q.type;
  if (q.category) {
    const cat = await Category.findOne({ slug: q.category, parentId: null }).select('_id').lean();
    if (!cat) return { items: [], meta: pageMeta(pagination, 0) };
    filter.categoryIds = cat._id;
  }
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q.trim()), 'i');
    filter.$or = [{ publicName: rx }, { city: rx }, { about: rx }];
  }

  const [docs, total] = await Promise.all([
    SellerProfile.find(filter).sort({ verificationStatus: -1, publicName: 1 }).skip(pagination.skip).limit(pagination.limit).populate('categoryIds', 'name slug').lean(),
    SellerProfile.countDocuments(filter),
  ]);
  const counts = await Product.aggregate([
    { $match: { status: 'published', sellerId: { $in: docs.map((d) => d._id) } } },
    { $group: { _id: '$sellerId', n: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.n]));

  return {
    items: docs.map((s) => toSupplierCard(s, countMap.get(String(s._id)) || 0)),
    meta: pageMeta(pagination, total),
  };
}

function toSupplierCard(s, productCount) {
  return {
    id: s._id,
    name: s.publicName,
    slug: s.slug,
    logo: s.logo,
    businessType: s.businessType,
    city: s.city,
    state: s.state,
    verified: s.verificationStatus === 'verified',
    yearEstablished: s.yearEstablished,
    responseRate: s.responseRate,
    about: s.about,
    categories: (s.categoryIds || []).map((c) => ({ name: c.name, slug: c.slug })),
    productCount,
  };
}

export async function getSupplierBySlug(slug) {
  const s = await SellerProfile.findOne({ slug, status: 'active' }).select('+gstin').populate('categoryIds', 'name slug').populate('brandIds', 'name slug accent').lean();
  if (!s) throw ApiError.notFound('Supplier not found');
  const storefront = publicStorefront(s, await subscriptionStatus(s), s.gstin);
  delete s.gstin;
  const products = await Product.find({ status: 'published', sellerId: s._id })
    .sort({ isFeatured: -1, createdAt: -1 })
    .limit(500) // a storefront shows the whole catalogue of that supplier
    .populate('sellerId', SELLER_CARD_FIELDS)
    .populate('categoryId', 'name slug')
    .lean();
  const productCount = await Product.countDocuments({ status: 'published', sellerId: s._id });
  return {
    supplier: {
      ...toSupplierCard(s, productCount),
      coverImage: s.coverImage,
      brands: storefront.display.brands ? (s.brandIds || []).map((b) => ({ name: b.name, slug: b.slug, accent: b.accent })) : [],
      about: storefront.display.about ? s.about : '',
      yearEstablished: storefront.display.established ? s.yearEstablished : undefined,
      employeeRange: storefront.display.established ? s.employeeRange : undefined,
      memberSince: s.createdAt,
      storefront,
    },
    // "Products" switched off: the storefront hides the catalogue (products stay searchable on the site).
    products: storefront.display.products ? products.map(toProductCard) : [],
  };
}

// ---------- Brands & regions ----------

export async function listBrands() {
  const brands = await Brand.find({ status: 'active' }).sort({ isFeatured: -1, name: 1 }).lean();
  const counts = await Product.aggregate([{ $match: { status: 'published', brandId: { $ne: null } } }, { $group: { _id: '$brandId', n: { $sum: 1 } } }]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.n]));
  return brands.map((b) => ({
    id: b._id, name: b.name, slug: b.slug, logo: b.logo, description: b.description, segments: b.segments,
    accent: b.accent, isFeatured: b.isFeatured, productCount: countMap.get(String(b._id)) || 0,
  }));
}

export async function getBrandBySlug(slug) {
  const b = await Brand.findOne({ slug, status: 'active' }).populate('sellerId', 'publicName slug verificationStatus city state').lean();
  if (!b) throw ApiError.notFound('Brand not found');
  return {
    id: b._id, name: b.name, slug: b.slug, logo: b.logo, description: b.description, segments: b.segments, accent: b.accent,
    owner: b.sellerId ? { name: b.sellerId.publicName, slug: b.sellerId.slug, verified: b.sellerId.verificationStatus === 'verified', city: b.sellerId.city, state: b.sellerId.state } : null,
  };
}

export async function listRegions() {
  const regions = await Region.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
  const counts = await Product.aggregate([{ $match: { status: 'published' } }, { $group: { _id: '$location.stateSlug', n: { $sum: 1 } } }]);
  const countMap = new Map(counts.map((c) => [c._id, c.n]));
  return regions.map((r) => ({ id: r._id, name: r.name, slug: r.slug, image: r.image, tagline: r.tagline, productCount: countMap.get(r.slug) || 0 }));
}

export async function getRegionBySlug(slug) {
  const r = await Region.findOne({ slug, isActive: true }).lean();
  if (!r) throw ApiError.notFound('Region not found');
  const [productCount, supplierCount] = await Promise.all([
    Product.countDocuments({ status: 'published', 'location.stateSlug': slug }),
    SellerProfile.countDocuments({ status: 'active', stateSlug: slug }),
  ]);
  return { id: r._id, name: r.name, slug: r.slug, image: r.image, tagline: r.tagline, productCount, supplierCount };
}

