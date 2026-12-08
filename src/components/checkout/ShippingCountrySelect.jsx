import React from 'react';
import { useTranslation } from 'react-i18next';
import { SHIPPING_COUNTRIES } from '@/lib/shipping';

export default function ShippingCountrySelect({ id = 'shipping-country', value, onChange, locale = 'de' }) {
  const { t } = useTranslation();
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return (
    <label htmlFor={id} className="block text-sm font-medium">
      {t('pages.checkout.deliveryCountry')}
      <select id={id} autoComplete="shipping country" required value={value}
        onChange={event => onChange(event.target.value)}
        className="mt-2 block w-full border border-border bg-card px-4 py-3 text-sm text-foreground focus:border-primary">
        {SHIPPING_COUNTRIES.map(code => <option key={code} value={code}>{names.of(code)}</option>)}
      </select>
    </label>
  );
}
