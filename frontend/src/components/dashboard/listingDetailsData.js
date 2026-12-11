import { BATTERY_PRICE_LABEL, CATEGORY_BY_KEY, WARRANTY_CHOICES } from '@/pages/vendor/vendorConfig';
import { FORM_FIELDS, isRequired, visibleExtras } from './listingFormFields';

export const emptyListing = () => ({ category: '', products: [], items: [], details: {}, notes: '' });

const blank = (x) => x === '' || x == null || (Array.isArray(x) && !x.length);
const priceRow = (p, label) => (p.pricing || []).find((r) => r.label === label)?.price ?? '';

/**
 * A vehicle model's two base prices (without / with 1-year warranty). Listings saved by older
 * forms keep them as price rows or as one "vehicle price" with a warranty choice.
 */
export function basePrices(p) {
  const legacyNo = p.warrantyOption === WARRANTY_CHOICES[0] ? p.vehiclePrice : undefined;
  const legacyYes = p.warrantyOption && p.warrantyOption !== WARRANTY_CHOICES[0] ? p.vehiclePrice : undefined;
  return {
    no: p.priceNoWarranty ?? legacyNo ?? priceRow(p, WARRANTY_CHOICES[0]),
    yes: p.priceWarranty ?? legacyYes ?? priceRow(p, WARRANTY_CHOICES[1]),
  };
}

const COMMON_SPECS = ['motorPower', 'motorCompany', 'controller', 'controllerCurrent', 'topSpeed', 'frontBrake', 'rearBrake', 'frontSuspension', 'rearSuspension', 'frontTyre', 'rearTyre', 'chassisWeight', 'loadCapacity', 'bodyMaterial'];
export const CHARGER_REQUIRED = ['madeIn', 'chargerType', 'chargerCategory', 'outputVoltage', 'batteryCapacitySupport', 'cutOff', 'warrantyYears'];

/** Spec keys marked * on the client's forms. */
export function REQUIRED_SPECS(categoryKey, p = {}) {
  if (categoryKey === 'chargers-solar') return CHARGER_REQUIRED;
  const keys = [...COMMON_SPECS];
  if (categoryKey === 'e-rickshaw') {
    keys.push('vehicleCategory', 'modelType', 'usageType', 'roofType', 'bodyType');
    if (p.specs?.modelType !== 'Cargo') keys.push('seats', 'seatingCapacity');
  }
  return keys;
}

const SPEC_NAMES = {
  motorPower: 'Motor power', motorCompany: 'Motor company', controller: 'Controller voltage', controllerCurrent: 'Controller current', topSpeed: 'Top speed',
  frontBrake: 'Front brake', rearBrake: 'Rear brake', frontSuspension: 'Front suspension', rearSuspension: 'Rear suspension', frontTyre: 'Front tyre size', rearTyre: 'Rear tyre size',
  chassisWeight: 'Chassis weight', loadCapacity: 'Load capacity', bodyMaterial: 'Body material', vehicleCategory: 'Vehicle category', modelType: 'Model type', usageType: 'Usage type',
  roofType: 'Roof type', bodyType: 'Body type', seats: 'No. of seats', seatingCapacity: 'Seating capacity',
  madeIn: 'Made in', chargerType: 'Charger type', chargerCategory: 'Charger category', compatibleVehicle: 'Compatible vehicle', compatibleBattery: 'Compatible battery', connectorType: 'Connector type',
  inputVoltage: 'Input voltage', outputVoltage: 'Output voltage', outputCurrent: 'Output current', batteryCapacitySupport: 'Battery capacity support', chargingMode: 'Charging mode', coolingType: 'Cooling type', warrantyYears: 'Warranty',
};
const CKD_REQUIRED = { modelType: 'Model type', modelName: 'Model name', containerType: 'Container type', qtyPerContainer: 'Quantity per container', oemBrand: 'OEM brand', singleQty: 'Single light qty', singleNoWarranty: 'Single light price without warranty', singleWarranty: 'Single light price with warranty', chassisWeight: 'Chassis weight', bodyMaterial: 'Body material', motor: 'Motor', motorBrand: 'Motor brand', controller: 'Controller', controllerCurrent: 'Controller current', modelPhotos: 'Model photos' };
const CKD_DOUBLE = { doubleQty: 'Double light qty', doubleNoWarranty: 'Double light price without warranty', doubleWarranty: 'Double light price with warranty' };

/** Required-field check for the vehicle, charger and CKD forms. Returns { errors: { path: message }, missing: [labels] }. */
export function listingErrors(listing, form = {}) {
  const errors = {};
  const missing = [];
  const cat = CATEGORY_BY_KEY[listing?.category];
  if (!cat) return { errors, missing };
  const fields = FORM_FIELDS[cat.key] || [];
  const label = (k) => fields.find(([x]) => x === k)?.[1] || SPEC_NAMES[k] || k;
  const models = listing?.products?.length ? listing.products : [{}];
  const each = (fn) => models.forEach((p, i) => fn(p, i, (path, text) => { errors[`${i}.${path}`] = 'Required'; missing.push((models.length > 1 ? `Model ${i + 1}: ` : '') + text); }));
  const specChecks = (p, need, base) => {
    for (const [k] of fields) if (isRequired(form, k, base.includes(k)) && blank(p.specs?.[k])) need(k, label(k));
    for (const x of visibleExtras(form)) if (x.required && blank(p.specs?.[x.key])) need(x.key, x.label);
  };
  if (cat.kind === 'vehicle') {
    each((p, i, need) => {
      const base = basePrices(p);
      const colourPrice = (p.colorways || []).some((c) => !blank(c.price) || !blank(c.warrantyPrice));
      if (blank(base.no) && blank(base.yes) && !colourPrice) need('price', 'Price (without or with warranty)');
      (p.colorways || []).forEach((c, ci) => { if (blank(c.name)) need(`colour.${ci}`, `Colour ${ci + 1} name`); });
      (p.batteryVariants || []).forEach((v, vi) => { if (blank(v.price)) need(`variant.${vi}.price`, `Battery variant ${vi + 1} price`); });
      specChecks(p, need, REQUIRED_SPECS(cat.key, p));
    });
  }
  if (cat.kind === 'charger') {
    each((p, i, need) => {
      if (blank(p.price)) need('price', 'Price');
      specChecks(p, need, CHARGER_REQUIRED);
    });
  }
  if (cat.kind === 'ckd') {
    const d = listing.details || {};
    const need = (k, text) => { errors[`ckd.${k}`] = 'Required'; missing.push(text); };
    for (const [k, text] of fields) if (isRequired(form, k, k in CKD_REQUIRED) && blank(d[k])) need(k, text);
    if (d.modelType === 'Mix model') for (const [k, text] of Object.entries(CKD_DOUBLE)) if (blank(d[k])) need(k, text);
    for (const [k, text] of Object.entries(CKD_REQUIRED)) if (!fields.some(([x]) => x === k) && blank(d[k])) need(k, text); // price rows are always required
    for (const x of visibleExtras(form)) if (x.required && blank(d[x.key])) need(x.key, x.label);
  }
  return { errors, missing };
}

/** Moves older price fields into the two base prices and drops rows the new form replaces. */
function normaliseModel(p) {
  const touched = p.priceNoWarranty !== undefined || p.priceWarranty !== undefined || p.colorways !== undefined || p.batteries !== undefined || p.batteryVariants !== undefined;
  if (!touched) return p;
  const base = basePrices(p);
  const { vehiclePrice: _v, warrantyOption: _w, batteryPrice: _b, ...rest } = p;
  const specs = { ...(p.specs || {}) };
  delete specs.batteryIncluded;
  // The first battery variant also fills the spec table on the product page.
  const first = (p.batteryVariants || [])[0];
  if (first) for (const [k, key] of Object.entries({ type: 'batteryType', condition: 'batteryCondition', chemistry: 'batteryChemistry', voltage: 'batteryVoltage', capacity: 'batteryCapacity', chargingTime: 'chargingTime', range: 'range' })) if (first[k] !== '' && first[k] != null) specs[key] = first[k];
  return {
    ...rest, specs,
    priceNoWarranty: base.no, priceWarranty: base.yes,
    pricing: (p.pricing || []).filter((r) => !WARRANTY_CHOICES.includes(r.label) && !String(r.label).startsWith(BATTERY_PRICE_LABEL)),
    colorways: (p.colorways || []).filter((c) => c.name).map((c) => clean({ ...c, images: (c.images || []).slice(0, 8) })),
    batteries: [],
    batteryVariants: (p.batteryVariants || []).filter((v) => Object.values(v).some((x) => x !== '' && x != null)).map(clean).slice(0, 10),
    summaryRemarks: Object.fromEntries(Object.entries(p.summaryRemarks || {}).filter(([, x]) => String(x).trim())),
  };
}
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== '' && x != null && !(Array.isArray(x) && !x.length)));

export function cleanListing(v) {
  return {
    ...v,
    products: v.products.map((raw) => {
      const p = normaliseModel(raw);
      return clean({ ...p, specs: clean(p.specs || {}), pricing: (p.pricing || []).filter((r) => r.price !== '' && r.price != null) });
    }),
    items: v.items.filter((i) => i.name).map(clean),
    details: Object.fromEntries(Object.entries(v.details || {}).filter(([, x]) => x !== '' && x != null).map(([k, x]) => [k, Array.isArray(x) && x.length && typeof x[0] === 'object' ? x.filter((r) => Object.values(r).some((y) => y !== '' && y != null)).map(clean) : x])),
  };
}

/** Lowest buyable price of the first model, for the main "Price" field when the seller left it empty. */
export function listingMainPrice(v) {
  const p = v?.products?.[0];
  if (!p) return '';
  const b = basePrices(p);
  const prices = [b.no, b.yes, p.price, ...(p.colorways || []).flatMap((c) => [c.price, c.warrantyPrice])].map(Number).filter((n) => n > 0);
  return prices.length ? Math.min(...prices) : '';
}
