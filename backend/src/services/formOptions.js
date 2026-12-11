import { Setting } from '../models/Content.js';

/**
 * Dropdown options for the EV loan and truck booking forms. Editable from Admin → Form options
 * (Setting key "formOptions"); website and app read them from GET /form-options.
 * `link` (optional) is shown under the dropdown when that option is chosen, e.g. a partner page.
 */
export const DEFAULT_FORM_OPTIONS = {
  // Client list, Oct 2026.
  loanPurposes: [
    { key: 'business-loan', label: 'Business Loan' },
    { key: 'personal-loan', label: 'Personal Loan' },
    { key: 'od-limit', label: 'OD Limit' },
    { key: 'ev-2-wheeler-loan', label: 'EV 2-Wheeler Loan Support' },
    { key: 'e-rickshaw-l5', label: 'E-Rickshaw & L5' },
    { key: 'other', label: 'Other' },
  ],
  loadTypes: [
    { key: 'scooters', label: 'Electric scooters' },
    { key: 'e-rickshaws', label: 'E-rickshaws' },
    { key: 'l5-cargo', label: 'L5 cargo vehicles' },
    { key: 'ckd-container', label: 'CKD container' },
    { key: 'batteries-parts', label: 'Batteries / spare parts' },
    { key: 'parcel', label: 'Parcel / courier pickup' },
    { key: 'other', label: 'Other' },
  ],
};

/** Labels for keys that older enquiries were saved with. */
const LEGACY_LABELS = {
  dealership: 'Dealership / showroom finance', fleet: 'Fleet purchase', 'customer-finance': 'Retail customer finance',
  manufacturing: 'Manufacturing expansion', 'working-capital': 'Working capital', parcel: 'Parcel / courier pickup',
};

export async function getFormOptions() {
  const saved = (await Setting.findOne({ key: 'formOptions' }).lean())?.value || {};
  return {
    loanPurposes: saved.loanPurposes?.length ? saved.loanPurposes : DEFAULT_FORM_OPTIONS.loanPurposes,
    loadTypes: saved.loadTypes?.length ? saved.loadTypes : DEFAULT_FORM_OPTIONS.loadTypes,
  };
}

/** Human label for a stored key, including keys that were later removed from the list. */
export function optionLabel(options, list, key) {
  return options[list]?.find((o) => o.key === key)?.label || LEGACY_LABELS[key] || key;
}
