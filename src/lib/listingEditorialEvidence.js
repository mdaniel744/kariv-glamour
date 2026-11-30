// Each fingerprint covers one dealer's source copy, the single watch's
// identifying facts and the saved translation for that language. A later
// edit to a German translation, for example, only retires the German review.
const reviewed = {
  '00d80d17-a831-4c41-89c8-fcd115b06ae4': ['0b8c2e5c78d5c74c', '4be099a7fa3a5f06', '8a632c6a53125671'],
  '015a3aea-51dc-4a74-bfb4-56f3aaf7d7ae': ['98d26b2445ea3d3d', '2aaaf3a3a4bbb4f8', '3c7c148a3f2dbbe2'],
  '01a404ce-62f0-4075-af3a-435a57b36396': ['6decd2c8200aee0c', 'f8c40118c919765e', '8fc31d52fa99bc89'],
  '056df18b-8f83-484f-b1d2-58d8207f36c2': ['24561b0fe55554fc', '92c93789e1d8fa76', 'ceff7b4b2c58f285'],
  '09b76f43-b3d3-4d53-88d1-967c2aa2eec2': ['d3274d80ae8d0e47', '8b088b7edf65b6b5', '1f09c04484b98ccc'],
  '17596743-def2-4fbc-a0e0-8dcb1ecc4f48': ['9fd8e3918f14f18d', '35576b3ba6a3851c', '7698621cde160877'],
  '26487d34-a109-4288-a381-4fc6eefa9749': ['60121dd628d60d99', 'bcc160adbedfb602', '61e3398a61ad8188'],
  '2dab716a-4136-4d9e-be3e-fa874e4946bb': ['cf01f104c5f5bc0e', 'ccea0f57f018b8ec', '67ddb93cd5b94a30'],
  '2f00efbf-076b-4f11-a145-583c5c8e3310': ['da201e57f707ae74', '4fa872009ed91048', 'e261baeb5c38c081'],
  '308feb07-6704-4c58-b710-dbe58fde57c3': ['bfd8109c6f7cf753', 'fbd6dda64aa4c11d', 'c7410a5275e75e99'],
  '530e0505-7c11-4e14-a128-72cbba7f9b6f': ['3a1b30723162c05d', '681333a88efdd3f3', 'f3d2c65ab77ba914'],
  '5568b159-e957-4ef1-a828-7dbd5e6cac74': ['0d9f3b4fe3178eb0', '43de1e6e330e7f4c', 'fb6f4b7c191b2202'],
  '5d1f745d-8a6f-4a55-9292-3861f1c3a41b': ['5e6d6c2942c88dcb', '676a8fe8c4e12600', 'a874f11e6550d448'],
  '62ea5cc7-b7bc-47c6-9e41-e80b2be7022f': ['319efac23b60c2cf', '8a43802e9763c9e8', '0760337440e13c12'],
  '6bd4744b-bbee-4e73-b94c-f4b503ba8061': ['ef08e46a8e3e2bde', 'f24d4250afd2169f', '392e23bf7bfef13e'],
  '760bd060-a7f4-4ff7-8b1e-7630f29df1b3': ['1e676cebd5aaddd3', '98e136108811c1f9', '4942f327ce7ac781'],
  '7e0df9bc-531b-4688-9a85-4f260b0cbf07': ['05161208c9fe922c', '551c28ea15680079', '3cc4be58f5fbd206'],
  '9ea9d27d-faa5-420a-90c6-14163fa65685': ['1efbf974e5ff184a', '84654f17cd44927b', '1e8f7e1fb3667c84'],
  'a895e286-e7a0-4e4f-adea-e4b2faf6316a': ['9c3529121ebc030f', '2c4b779eddf2a908', 'bddaee5d78ff808c'],
  'a9b75094-4c8a-446f-a87d-19fdd35afd48': ['3e5f1902ec80934f', '970c7e720b03d08c', 'e046aa17ca960947'],
  'bce7c44e-6ad5-4bb1-a106-63d2a3b306c6': ['823307be7e6b170f', 'e0d92bbf6f1ccb1e', 'b517c23926c4135e'],
  'd10ce849-f963-4e64-92b4-fba949ecdf9c': ['9f0d516edc6ef244', 'b8e2aa0a9183da23', '61e094fb680aa955'],
  'd4440ed7-1e0e-4cd7-b61a-2a76cdc26f61': ['7b58f5a320956068', '5adc4305d013495d', 'fe63593dce425662'],
  'de5e6a69-0006-4465-af53-0467da6a4178': ['eccef7374884cd33', 'b27ddeb620c7e8e3', 'f05108f58933ff88'],
  'f41e7d31-370f-4584-8d0b-b5ca9f5469c2': ['b37450b8711bf0a1', '4f0468a2943c0d9b', '8d5486fd54a55604'],
};

const sourceFields = [
  'productTitle', 'shortDescription', 'productDescription', 'metaTitle', 'metaDescription',
];
const watchFields = [
  'slug', 'sku', 'dealerId', 'brandId', 'collectionId', 'referenceNumber', 'model',
  'condition', 'merchantCondition', 'yearOfProduction', 'dialColor', 'caseDiameter',
  'caseMaterial', 'braceletMaterial', 'movementType', 'watchShape', 'functions',
  'waterResistance', 'crystalType', 'powerReserve', 'scopeOfDelivery', 'serviceHistory',
  'polishedStatus', 'originalPartsStatus', 'warrantyType', 'warrantyDuration',
];
const languages = ['de', 'en', 'cs'];

// FNV-1a 64 over UTF-8. This compares editorial revisions, including HTML
// and accents. Commercial fields such as the live price and stock are
// independent of the review. No dealer copy is duplicated in this table.
function sourceFingerprint(product, locale) {
  const values = [
    ...watchFields.map(field => product[field] ?? ''),
    product.attributes?.['Box Included'] ?? '',
    product.attributes?.['Papers Included'] ?? '',
    ...sourceFields.map(field => product[field] || ''),
    ...sourceFields.map(field => product[`${field}_${locale}`] || ''),
  ];
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(JSON.stringify(values))) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, '0');
}

export function matchesReviewedLocale(product, locale) {
  const review = reviewed[product?.id];
  if (!review || !languages.includes(locale)) return false;
  return review[languages.indexOf(locale)] === sourceFingerprint(product, locale);
}
