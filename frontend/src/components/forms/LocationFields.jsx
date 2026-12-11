import { useId, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { Field, Input, Select } from '@/components/ui/Field';
import { STATE_NAMES } from '@/lib/constants';
import { lookupPincode, useCities } from '@/services/geo';

/**
 * State → city (type any town, suggestions from the India Post directory) → optional PIN code that
 * fills state and city by itself. Works with react-hook-form; field names are configurable.
 */
export function LocationFields({ control, register, setValue, errors, names = {}, labels = ['State', 'City', 'PIN code'], pincode = true, pincodeRequired = false }) {
  const n = { state: 'state', city: 'city', pincode: 'pincode', ...names };
  const listId = useId();
  const state = useWatch({ control, name: n.state });
  const cities = useCities(state);
  const [pinInfo, setPinInfo] = useState(null);

  const onPin = async (e) => {
    const pin = e.target.value.replace(/\D/g, '').slice(0, 6);
    if (pin !== e.target.value) setValue(n.pincode, pin);
    if (pin.length !== 6) return setPinInfo(null);
    try {
      const hit = await lookupPincode(pin);
      setValue(n.state, hit.state, { shouldValidate: true, shouldDirty: true });
      setValue(n.city, hit.city, { shouldValidate: true, shouldDirty: true });
      setPinInfo({ ok: true, text: `${hit.areas.slice(0, 3).join(', ')}${hit.areas.length > 3 ? ` +${hit.areas.length - 3} more` : ''} — ${hit.city}, ${hit.state}` });
    } catch {
      setPinInfo({ ok: false, text: 'PIN code not found — choose the state and type the city instead.' });
    }
  };

  return (
    <div className={pincode ? 'grid gap-4 sm:grid-cols-3' : 'grid gap-4 sm:grid-cols-2'}>
      {pincode && (
        <Field label={labels[2] || 'PIN code'} required={pincodeRequired} error={errors[n.pincode]?.message || (pinInfo && !pinInfo.ok ? pinInfo.text : undefined)} hint={pinInfo?.ok ? pinInfo.text : (pincodeRequired ? 'Fills state and city' : 'Optional — fills state and city')}>
          {(a) => <Input {...a} inputMode="numeric" maxLength={6} autoComplete="postal-code" placeholder="e.g. 110020" {...register(n.pincode, { onChange: onPin })} />}
        </Field>
      )}
      <Field label={labels[0]} required error={errors[n.state]?.message}>
        {(a) => (
          <Select {...a} {...register(n.state, { onChange: () => { setValue(n.city, ''); if (pincode) { setValue(n.pincode, ''); setPinInfo(null); } } })}>
            <option value="">Select state</option>
            {STATE_NAMES.map((s) => <option key={s}>{s}</option>)}
          </Select>
        )}
      </Field>
      <Field label={labels[1]} required error={errors[n.city]?.message} hint={state ? `${cities.length} cities & districts — or type your town` : 'Select the state first'}>
        {(a) => (
          <>
            <Input {...a} list={listId} autoComplete="address-level2" placeholder={state ? 'Type or pick a city' : 'Select state first'} {...register(n.city)} />
            <datalist id={listId}>{cities.map((c) => <option key={c} value={c} />)}</datalist>
          </>
        )}
      </Field>
    </div>
  );
}
