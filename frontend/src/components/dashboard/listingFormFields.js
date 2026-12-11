import { useQuery } from '@tanstack/react-query';
import { get } from '@/lib/apiClient';

/**
 * Built-in fields of each seller product form, for Admin → Product form fields (hide / required)
 * and for the form itself. [key, label, requiredByDefault]
 */
const VEHICLE_COMMON = [
  ['motorPower', 'Motor power', true], ['motorCompany', 'Motor company (OEM)', true], ['controller', 'Controller voltage', true], ['controllerCurrent', 'Controller current', true],
  ['topSpeed', 'Top speed', true], ['frontBrake', 'Front brake', true], ['rearBrake', 'Rear brake', true], ['frontSuspension', 'Front suspension', true], ['rearSuspension', 'Rear suspension', true],
  ['frontTyre', 'Front tyre size', true], ['rearTyre', 'Rear tyre size', true], ['chassisWeight', 'Chassis weight', true], ['loadCapacity', 'Load capacity', true], ['bodyMaterial', 'Body material', true],
  ['batteryType', 'Battery type', false], ['batteryCondition', 'Battery condition', false], ['batteryChemistry', 'Battery chemistry', false], ['batteryVoltage', 'Battery voltage', false],
  ['batteryCapacity', 'Battery capacity', false], ['chargingTime', 'Charging time', false], ['range', 'Range', false],
];
export const FORM_FIELDS = {
  'ev-2w': [['vehicleType', 'Vehicle type', false], ...VEHICLE_COMMON],
  'e-rickshaw': [['vehicleCategory', 'Vehicle category', true], ['modelType', 'Model type (passenger / cargo)', true], ['seats', 'No. of seats', true], ['usageType', 'Usage type', true], ['roofType', 'Roof type', true], ['seatingCapacity', 'Seating capacity', true], ['bodyType', 'Body type', true], ...VEHICLE_COMMON],
  'chargers-solar': [
    ['madeIn', 'Made in', true], ['chargerType', 'Charger type', true], ['chargerCategory', 'Charger category', true],
    ['outputVoltage', 'Volt (output voltage)', true], ['batteryCapacitySupport', 'Ah (battery capacity)', true], ['cutOff', 'Cut-off voltage', true],
    ['autoCutOff', 'Auto cut-off', false], ['overVoltageProtection', 'Over voltage protection', false], ['overCurrentProtection', 'Over current protection', false], ['shortCircuitProtection', 'Short circuit protection', false], ['reversePolarityProtection', 'Reverse polarity protection', false], ['bmsCommunication', 'BMS communication', false],
    ['warrantyYears', 'Warranty', true], ['plusWarrantyYears', 'Plus warranty', false], ['stockQty', 'Product quantity', false],
  ],
  'ckd-container': [
    ['modelType', 'Model type', true], ['modelName', 'Model name', true], ['containerType', 'Container type', true], ['qtyPerContainer', 'Quantity per container', true], ['oemBrand', 'OEM brand', true],
    ['chassisWeight', 'Chassis weight', true], ['bodyMaterial', 'Body material', true], ['motor', 'Motor', true], ['motorBrand', 'Motor brand', true], ['controller', 'Controller', true], ['controllerCurrent', 'Controller current', true], ['modelPhotos', 'Model photos', true],
  ],
};
export const FORM_TITLES = { 'ev-2w': 'EV 2-Wheeler', 'e-rickshaw': 'E-Rickshaw & L5', 'chargers-solar': 'EV Charger', 'ckd-container': 'CKD / SKD container' };

export const useListingForms = () => useQuery({ queryKey: ['listing-form-config'], queryFn: () => get('/listing-form-config'), staleTime: 60_000 });
const EMPTY = { hidden: [], required: {}, extra: [] };
export const formFor = (config, key) => ({ ...EMPTY, ...(config?.forms?.[key] || {}) });
export const isHidden = (form, k) => !!form?.hidden?.includes(k);
/** Required unless hidden; the admin can switch a built-in field's requirement on or off. */
export const isRequired = (form, k, byDefault) => !isHidden(form, k) && (form?.required?.[k] ?? byDefault);
export const visibleExtras = (form) => (form?.extra || []).filter((f) => !f.hidden);
