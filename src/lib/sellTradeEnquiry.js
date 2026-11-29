const watchFields = {
  brand: 'placeholderBrand', model: 'placeholderModel', reference: 'placeholderReference',
  year: 'placeholderYear', condition: 'placeholderCondition', description: 'placeholderDetails',
};

export function buildSellTradeEnquiry(formData, copy, locale) {
  const message = Object.entries(watchFields).flatMap(([field, label]) => {
    const value = String(formData.get(field) || '').trim();
    return value ? [`${copy[label]}: ${value}`] : [];
  }).join('\n');
  return {
    name: formData.get('name'), email: formData.get('email'), companyWebsite: formData.get('companyWebsite'),
    subject: copy.formTitle, message, locale,
  };
}
