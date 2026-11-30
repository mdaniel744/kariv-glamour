// Each fingerprint covers one dealer's source copy, the single watch's
// identifying facts and the saved translation for that language. A later
// edit to a German translation, for example, only retires the German review.
const reviewed = {
  '00d80d17-a831-4c41-89c8-fcd115b06ae4': ['0b8c2e5c78d5c74c', '4be099a7fa3a5f06', '8a632c6a53125671'],
  '015a3aea-51dc-4a74-bfb4-56f3aaf7d7ae': ['98d26b2445ea3d3d', '2aaaf3a3a4bbb4f8', '3c7c148a3f2dbbe2'],
  '01691401-e282-4256-9a65-d357a8b296b8': ['137210ce80fdb00c', '9685bdc67a71cc43', '455e9ef65c06b575'],
  '01a404ce-62f0-4075-af3a-435a57b36396': ['6decd2c8200aee0c', 'f8c40118c919765e', '8fc31d52fa99bc89'],
  '056df18b-8f83-484f-b1d2-58d8207f36c2': ['24561b0fe55554fc', '92c93789e1d8fa76', 'ceff7b4b2c58f285'],
  '08c23f5d-de45-4b81-98ea-cd0babb813c6': ['de9a96189d580644', '15d4de3469abb589', 'e0773540d32d831a'],
  '09b76f43-b3d3-4d53-88d1-967c2aa2eec2': ['d3274d80ae8d0e47', '8b088b7edf65b6b5', '1f09c04484b98ccc'],
  '0b6df024-04d3-4aad-9121-a731e8032dfa': ['1f6f4b8765729f7c', '988c1136f60e220d', '61b2096189a386c5'],
  '0da51d2f-bc09-4da7-87d0-ef1b208edf05': ['a91ac062299df239', '032b8c90b60d6b49', '71e0c9ad9717b043'],
  '0f361a3e-9dfd-4b8f-8877-7821418b3540': ['4bed532ab0e0b2b9', 'e3ec4108e64aea00', 'a359f706d9f0c25a'],
  '1124d072-004e-45a8-a18c-da484ca14730': ['47dd56817605ac3c', '9752b6eba729cac4', 'be74b3f76c03440a'],
  '131dfe34-e3eb-471f-8e82-4eac4be321a1': ['c64fb2961bdcfd88', 'a18af6610d45b2dc', '53ad4028a88c631c'],
  '1679d221-3a91-430c-9bfc-e3f3be810563': ['e416c07e661981bd', '105047bb29ff3051', 'ae50ddf8521620b0'],
  '17596743-def2-4fbc-a0e0-8dcb1ecc4f48': ['9fd8e3918f14f18d', '35576b3ba6a3851c', '7698621cde160877'],
  '1841298d-9340-473e-8c35-152f16e5f7b2': ['bead17db7f69a9ac', '3a7bc86d8a61eecc', '77bfcce8c4f43aca'],
  '19e39e3b-38bc-4653-bc7d-f2fed05786a4': ['e0cf9a9749dd8f41', 'd8005190fb0c0a25', 'e86cd905d841f4dc'],
  '19ec77d7-847e-40d2-b0cf-7e3a15c16aa9': ['55f688be5cd9dc5c', 'dc34896fe224db98', 'e3ebfe27a6a60d7f'],
  '1cfa5f36-3c27-4326-a89b-dca02ed401ee': ['b95c891e8f2469d9', '398d9bc29e8b1e6e', '78d6bb8ce801ab59'],
  '21183441-a310-44b0-a535-be8f725aaecd': ['b9efbf772b3d64ea', 'e59cbc45a70a0909', 'c1be7a6209363b4c'],
  '23af4469-a55b-4bdd-b8a0-7c90a35e6dd4': ['69b05772cd02b5d2', 'f95fdfae8d1af9be', '5c8bb816be137bae'],
  '24eedfc1-f07a-43f9-abf0-3de1f8ca8a2b': ['8750899905243970', '4e9d349d6b77a834', '979637535f168c95'],
  '26487d34-a109-4288-a381-4fc6eefa9749': ['60121dd628d60d99', 'bcc160adbedfb602', '61e3398a61ad8188'],
  '2ad34710-9e61-498f-9ec7-8505b566cd3f': ['2737f1d981f76ae5', '4d113d9a5bf11ed3', '60d4b597e25adef4'],
  '2dab716a-4136-4d9e-be3e-fa874e4946bb': ['cf01f104c5f5bc0e', 'ccea0f57f018b8ec', '67ddb93cd5b94a30'],
  '2f00efbf-076b-4f11-a145-583c5c8e3310': ['da201e57f707ae74', '4fa872009ed91048', 'e261baeb5c38c081'],
  '307c6c76-688a-4dca-8d30-dbc35a467c96': ['4994fd4754010fb4', 'd54d1d028ef58f25', 'a91736f873e1c118'],
  '308feb07-6704-4c58-b710-dbe58fde57c3': ['bfd8109c6f7cf753', 'fbd6dda64aa4c11d', 'c7410a5275e75e99'],
  '3237e138-dd5e-472f-86dd-5a75f5049d68': ['77bea2355fd23b69', '8f69c052ff996487', 'b55ad430a61471e6'],
  '343ff185-65ae-4511-9ffb-310c2295ca03': ['f7697b590099b193', '3386000b0583eacd', '8b1168f4dd1fe048'],
  '37381b58-6754-41e4-8f41-aeea77622777': ['71f2dd87e6c44147', '505a32ef4cdf7647', '901e4d238803fc10'],
  '37da194a-7890-49d0-b6d1-f71851e98aa9': ['be93ac55dda108b6', '33ed707fa62c8e31', 'd8d13135cbdd56b1'],
  '4631a163-c4d3-4222-94cc-ec140303ad7c': ['9596a72fa81e8484', '55b3e69d86a1e78b', '5289d0849d79e343'],
  '4706100c-4f92-40b8-bc7c-2b53da071207': ['5f3b62ef34b480f2', 'b5dd33183bab2ba1', 'ee18cc2dfe53d567'],
  '4b0ff3ca-ff09-4e2c-b44c-75184c53ca72': ['91c909887395c0bf', 'ee1701457ac27c66', '553eb236cc9951db'],
  '4de0b4f2-ba81-433b-aafb-7e06fd04edc2': ['60d70a4fe23e5f60', '212cbb3c23376fbc', 'b7273a067301a349'],
  '52f55edf-6354-4826-bbfc-dffd29977f4c': ['5e787dddf504f7fc', '263655a57b7a4918', 'ed7ffdcbfbbfb775'],
  '530e0505-7c11-4e14-a128-72cbba7f9b6f': ['3a1b30723162c05d', '681333a88efdd3f3', 'f3d2c65ab77ba914'],
  '5568b159-e957-4ef1-a828-7dbd5e6cac74': ['0d9f3b4fe3178eb0', '43de1e6e330e7f4c', 'fb6f4b7c191b2202'],
  '58526a14-9583-476b-acd0-fbad238c3b63': ['578e404d267f53f2', 'e8e4c8ec17c6f497', '61737a5db095f824'],
  '5d1f745d-8a6f-4a55-9292-3861f1c3a41b': ['5e6d6c2942c88dcb', '676a8fe8c4e12600', 'a874f11e6550d448'],
  '5d7da7a9-a4ce-466e-8291-0c32f1f7cd6f': ['32b75edc03e19997', '4f14334f9369b358', '851a10465e52ee7c'],
  '5dfa246f-25a3-4adc-b813-46bd31beeb09': ['1dd32ffae9fe7030', '9f52c6c79984ad8d', '8f02d478d645592e'],
  '60568c6e-a772-4f27-a83d-8faf979d9586': ['1bd271b66f04f515', '8f289858e9f8eb0f', '9c06ec0bc8d059a5'],
  '61f7b509-99c4-4683-9645-c94308bd7d4c': ['395463e49ee0c3a2', 'c934a25dede24396', '7e07e670b9b77692'],
  '62ea5cc7-b7bc-47c6-9e41-e80b2be7022f': ['319efac23b60c2cf', '8a43802e9763c9e8', '0760337440e13c12'],
  '66cac1a7-0a8c-4de5-8e7f-e2e09d67f3fa': ['845fbe91cffd91f4', '1a7185b7e9ed956c', 'd80dc5d53879a9f9'],
  '691cd17f-2a17-45e7-860c-f5048a5101b8': ['64decd10223798a8', 'cd7b21997e9af747', 'a3a1660c580f080c'],
  '6bd4744b-bbee-4e73-b94c-f4b503ba8061': ['ef08e46a8e3e2bde', 'f24d4250afd2169f', '392e23bf7bfef13e'],
  '6d7c364e-910c-477a-a42d-07fe3c615fea': ['2017def79c27db32', 'd2db4a9a203daf9e', '5a898aae60994ba4'],
  '760bd060-a7f4-4ff7-8b1e-7630f29df1b3': ['1e676cebd5aaddd3', '98e136108811c1f9', '4942f327ce7ac781'],
  '77e5fb5a-7248-46f8-9ca1-623d2a8e7435': ['54eb3e21e63e7ff4', 'b05018b6ad0a18c8', 'fa138dbe0203a880'],
  '7a1e4ae7-e165-4843-8732-5cdc297ad74d': ['b11349b82317d50c', '3b7ff38f75b0690f', '4517ffcaba1c186e', '851a65f44d0c6c56'],
  '7de969c4-8a12-4105-8c20-e5cb4876abe8': ['0c46d9288173cd76', 'd9d5cff33cd96ea0', '4f009b443f488580'],
  '7e0df9bc-531b-4688-9a85-4f260b0cbf07': ['05161208c9fe922c', '551c28ea15680079', '3cc4be58f5fbd206'],
  '7fb94e49-6b1d-4b2b-ba64-337de2752114': ['b482ee67d1fdbf50', '347df6b48052e5a3', '213f53d6eca2046c'],
  '867039ef-2248-43c9-9bd8-aab4b1d21c27': ['b415d2978715f1b9', 'cfb0b914f8e7fcab', '54137e888e20bd9b'],
  '8bed5021-b5b5-4f03-800c-7bd8ab35383a': ['b4da4b369e2cbbe7', '40f4c410abf0ce90', '8445efe08022b4a2'],
  '93c8208f-e637-48f5-89e9-c8f90f3e8fd3': ['82df90e7f224957f', '98ad171c430de17f', 'ff70f500b4b4b98a'],
  '972f67b1-e653-4344-85a9-530af23a192e': ['7e1d7c347468bbbe', '26d2cbde6f94be5a', '4ab9a354cbb89434'],
  '9ea9d27d-faa5-420a-90c6-14163fa65685': ['1efbf974e5ff184a', '84654f17cd44927b', '1e8f7e1fb3667c84'],
  'a1791ff5-042c-4c02-810a-4cca7b91663c': ['7df08f0c3d94e4e9', '50efbb7bbec4d12b', 'bcc507891f2f1019'],
  'a82b4add-a26e-4537-afea-bde6f84e6783': ['d833531bc0ce5cb6', '92c657bc4370919f', 'cf8e423abc790148'],
  'a83a2230-cccf-4468-a18d-53dd026ca393': ['dd133d9d08c3bcca', 'c5217e7ed6db418d', '22a97f68a3ca3523'],
  'a895e286-e7a0-4e4f-adea-e4b2faf6316a': ['9c3529121ebc030f', '2c4b779eddf2a908', 'bddaee5d78ff808c'],
  'a9b75094-4c8a-446f-a87d-19fdd35afd48': ['3e5f1902ec80934f', '970c7e720b03d08c', 'e046aa17ca960947'],
  'aa394e3e-05f8-4373-8122-daa150595d74': ['fb4c2ec255ed096e', '9043acbfc56276c8', 'ed67bbf1d6ad181e'],
  'ac421fa8-00ea-43d8-9137-c22bb1b6c6cb': ['58258f1909e494af', '2a4a46a00980760d', 'b62aebb6b75b78a8'],
  'b299e8b0-73f4-44f1-b2f6-3cf5e7fffa8f': ['956900aa479620b0', 'ea018c10f148595a', 'df09dc9a4205eaba', '240f2ad7dc46c876'],
  'b91e3dfb-9451-4f85-92ff-dd05946bb695': ['1bec00925d78b3ce', 'cfe94cc91563e5fa', 'cdaa09a6c1515bb4'],
  'b971b4a8-2e50-4314-bab9-f6655546c9e8': ['f28870a3f9cfe3e0', '53f01e3ebe409eca', '45e4918359f2d4ef'],
  'bc1471bd-aee7-4434-9f1f-196081f43e16': ['7ecaa0e12cd75902', 'bbb56f83fde1ade4', 'ef05c2c18dfe1b54'],
  'bce7c44e-6ad5-4bb1-a106-63d2a3b306c6': ['823307be7e6b170f', 'e0d92bbf6f1ccb1e', 'b517c23926c4135e'],
  'bd2b38fe-acce-4bf0-8d4f-1eb3d4b177dd': ['6547c6eb85f6cbef', '323184dda68ec192', 'c7cc2b3e2416e2df'],
  'c186cd1a-4008-49ac-bb15-0b44f75c3946': ['390d928c68b9944b', 'e2ef3c38da0c5346', 'f8ab5a58ba1d21f5'],
  'cb04165a-ebb5-4578-9d36-cfb6bad60817': ['74d988153933e7ef', '262d344948d54ca9', '8ce381ab303d0e0b'],
  'cb644f7b-bace-44cb-a701-6bad6f52e51c': ['1bf5de90af174e97', '59d1db1efbfffcde', 'ca83ad4442063959'],
  'cbb84437-105b-4eb0-a7f6-2baef6b95f73': ['bae01076024fe96c', '92225db8d838b3d9', 'fe9c02df14dcf080'],
  'cf42f5d1-8ab0-4bc9-8b9a-c768e5d19c89': ['ffe34a2fa323a79c', '6d1abb625119aa70', 'b957e8fe03683a4e', '64c0d9111d66c5bf'],
  'd10ce849-f963-4e64-92b4-fba949ecdf9c': ['9f0d516edc6ef244', 'b8e2aa0a9183da23', '61e094fb680aa955'],
  'd434410f-6d2c-451b-9c44-dc8073ad018e': ['9487598bdfd5f52d', '148b86661494a918', 'a29abff60b4ff0b7'],
  'd436ee49-8556-48aa-a7e8-b705ea055ff3': ['a13910b9cd447a5e', '6e2922dad1b0b24d', 'b038ddf4b90b609b', 'cc84f4500899cf84'],
  'd4440ed7-1e0e-4cd7-b61a-2a76cdc26f61': ['7b58f5a320956068', '5adc4305d013495d', 'fe63593dce425662'],
  'd5b21d60-b2b7-4833-92f1-215790a8d0a5': ['cb82919bf229b50c', 'de011c5ea2466061', '008d88427c410f6b'],
  'db760bc1-725d-4396-b51e-201cf3398b3d': ['f636bc852eb8cfcc', '17779e1c1827e342', '6fdd1649a1de4adb'],
  'de5e6a69-0006-4465-af53-0467da6a4178': ['eccef7374884cd33', 'b27ddeb620c7e8e3', 'f05108f58933ff88'],
  'e176556b-cf1d-4013-8331-e34e277d085e': ['7af5d290e99ee240', 'eae29080d09e1035', 'd857dfb0072fa19b'],
  'e1f799a3-f879-4ebb-b863-4aac576d9cb8': ['67ab5e5275df51d1', '320fa2bbd3adaed7', '7a463986d6c2104d'],
  'e2169b1b-3285-40c5-a417-f0beeceacca9': ['99eafbac09e5a4a2', '897e5e784ed66a14', 'c6624facc208b186'],
  'e453e503-6315-4caa-aefb-49700bdf883e': ['bd263c33c0b84729', '43bd7f24fb872a99', '762a639affd47e28'],
  'e5a25d16-23e0-4dcb-9113-4ba50a5b47a1': ['8a2cdaf931d1e086', 'dc4fc6f51ce743d2', '7fa2c8399d59fcec'],
  'eaa32608-3c30-47b3-898f-a36bff0f2bd8': ['fb3e32a004e58a10', 'a7196cec46afe401', '5e097f4f65e11c16'],
  'eb09c75e-c0e7-409c-a0a3-12a66adb6940': ['755d915346e79043', 'c87c9c48f4c48d45', '9cd6f11cfd5dcff5'],
  'efc0468b-b58b-4338-b669-efd1cc804d36': ['567a3c01b41255ef', '536451288d585542', 'b90c735ee1ca46a0'],
  'f1c0d714-e664-45f7-a8b5-61eaabb6348e': ['f3616a2036d9b457', 'e8ac1b120f7e1338', '866e52acaa8ce247'],
  'f3ab0ac8-e749-48b7-8bdc-4366cecd9df5': ['eddbb5b61454ffee', '4f46aea486da8ac4', 'eef96ca950988f73'],
  'f41e7d31-370f-4584-8d0b-b5ca9f5469c2': ['b37450b8711bf0a1', '4f0468a2943c0d9b', '8d5486fd54a55604'],
  'f570d4ea-a3c3-4aa9-89c6-440021bc022e': ['80f12645869ccfd1', '2e3514791492e841', '821d42fbb224650c'],
  'f5c9889a-7a09-4b72-985c-fe1f3cdf3348': ['14e1571b48c112ca', '73999f6b8eff088d', '62e0c4f271619b92'],
  'f8393273-53ae-4d33-8bd6-054d6c9bbb0e': ['e8dc5471ad695660', '5438677f07eca6c8', 'f3ac03e44656223c'],
  'f969d5bd-434d-40fb-a782-23ae6564cdf8': ['5b67da5c946c0dc8', 'd0741678efada447', 'ee2ea51ce4294dd3'],
  'fa1c5671-ab17-4f88-9c2b-9f2a6544a033': ['f2ac5b0b5b8ec562', '5655bbf950792d3c', '675971c7d1c10ce0'],
  'fe14837d-0b7e-463f-99e4-02c3f9792d7b': ['0adbd1ab0a826e1f', '7ff7c19fc7a3b741', '42d671f52c954e63'],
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
export function sourceFingerprint(product, locale) {
  return fingerprint([
    ...watchFields.map(field => product[field] ?? ''),
    product.attributes?.['Box Included'] ?? '',
    product.attributes?.['Papers Included'] ?? '',
    ...sourceFields.map(field => product[field] || ''),
    ...sourceFields.map(field => product[`${field}_${locale}`] || ''),
  ]);
}

function fingerprint(values) {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(JSON.stringify(values))) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, '0');
}

// When a review describes the seller's photograph, match the actual asset
// and its saved caption fields. Other photos can be added or reordered.
export function photoFingerprint(product, index) {
  return fingerprint([
    product.productImages[index], product.imageAlts?.[index] || '',
    product.imageTitles?.[index] || '', product.imageDescriptions?.[index] || '',
  ]);
}

export function reviewedPhotoFingerprint(id) {
  return reviewed[id]?.[3];
}

export function matchesReviewedLocale(product, locale) {
  const review = reviewed[product?.id];
  if (!review || !languages.includes(locale)) return false;
  if (review[languages.indexOf(locale)] !== sourceFingerprint(product, locale)) return false;
  const photo = reviewedPhotoFingerprint(product.id);
  return !photo || Boolean(product.productImages?.some((_, index) => photoFingerprint(product, index) === photo));
}
