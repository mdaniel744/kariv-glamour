import React from 'react';

export default function BilingualField({ label, name, form, setForm, type = 'text', locales = ['de', 'en'], fallbackLocale }) {
  const inputClass = 'w-full bg-[#0A0A0B] border border-white/10 text-xs text-[#E5E5E5] px-3 py-2 outline-none focus:border-[#C5A367]';

  return (
    <fieldset className="min-w-0">
      <legend className="text-[10px] tracking-[0.1em] uppercase text-[#8E8E93] mb-1.5">{label}</legend>
      <div className={`grid gap-2 ${locales.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {locales.map((locale) => {
          const key = `${name}_${locale}`;
          const control = {
            name: key,
            lang: locale,
            value: form[key] ?? (locale === fallbackLocale ? form[name] : '') ?? '',
            onChange: (event) => {
              const value = event.target.value;
              setForm((current) => ({ ...current, [key]: value }));
            },
          };
          return (
            <label key={key} className="block min-w-0">
              <span className="sr-only">{label} </span>
              <span className="text-[9px] tracking-[0.15em] uppercase text-[#C5A367] block mb-1">{locale.toUpperCase()}</span>
              {type === 'textarea'
                ? <textarea {...control} rows={3} className={inputClass} />
                : <input {...control} type="text" className={inputClass} />}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
