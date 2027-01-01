import { DICTIONARIES } from '@/lib/storefrontDictionaries';
import { localizedMetadata } from '@/lib/seo';

export function publicSeoCopy(locale, seoKey) {
  const dictionary = (DICTIONARIES[locale] || DICTIONARIES.de).common;
  return dictionary.seo?.[seoKey] || {};
}

export function publicPageMetadata(locale, seoKey, path, index = true) {
  const seo = publicSeoCopy(locale, seoKey);

  return localizedMetadata({
    locale,
    path,
    title: seo.title,
    description: seo.description,
    index,
  });
}
