// Public, server-rendered brand and collection headings.
export const browseCopy = {
  de: { home: 'Startseite', brands: 'Marken', guides: 'Uhren-Guides', shop: 'Uhren entdecken', models: 'Modellreihen', available: 'Verfügbare Uhren', none: 'Derzeit keine Angebote.', other: 'Weitere Modelle', watches: '% Uhren', buy: '% Uhren kaufen', guide: '% – Modellführer', intro: 'Vergleichen Sie Zustand, Preis und Lieferumfang von % Uhren.' },
  en: { home: 'Home', brands: 'Brands', guides: 'Watch guides', shop: 'Browse watches', models: 'Collections', available: 'Available watches', none: 'No watches are currently available in this selection.', other: 'Explore other models', watches: '% watches', buy: 'Buy % watches', guide: '% model guide', intro: 'Compare % watches from independent dealers. Check the reference, condition, price and included accessories for each watch.' },
  cs: { home: 'Úvod', brands: 'Značky', guides: 'Průvodce hodinkami', shop: 'Prohlédnout hodinky', models: 'Modelové řady', available: 'Dostupné hodinky', none: 'V tomto výběru nejsou momentálně žádné hodinky.', other: 'Další modely', watches: 'Hodinky %', buy: 'Koupit hodinky %', guide: 'Průvodce modely %', intro: 'Porovnejte hodinky % od nezávislých prodejců. U každých hodinek ověřte referenci, stav, cenu a příslušenství.' },
  fr: { home: 'Accueil', brands: 'Marques', guides: 'Guides horlogers', shop: 'Voir les montres', models: 'Collections', available: 'Montres disponibles', none: 'Aucune montre de cette sélection n’est disponible pour le moment.', other: 'Découvrir d’autres modèles', watches: 'Montres %', buy: 'Acheter une montre %', guide: 'Guide des modèles %', intro: 'Comparez les montres % proposées par des vendeurs indépendants. Vérifiez la référence, l’état, le prix et les accessoires de chaque exemplaire.' },
  es: { home: 'Inicio', brands: 'Marcas', guides: 'Guías de relojes', shop: 'Ver relojes', models: 'Colecciones', available: 'Relojes disponibles', none: 'De momento no hay relojes disponibles en esta selección.', other: 'Explorar otros modelos', watches: 'Relojes %', buy: 'Comprar relojes %', guide: 'Guía de modelos %', intro: 'Compara relojes % de vendedores independientes. Consulta la referencia, el estado, el precio y los accesorios de cada ejemplar.' },
};

export function browseMetadata(locale, name, empty, detail) {
  const text = browseCopy[locale];
  const title = (empty ? text.guide : text.buy).replace('%', name);
  const description = detail || text.intro.replace('%', name);
  return { title, description: empty ? text.none + ' ' + description : description };
}
