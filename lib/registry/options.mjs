export const unitTypes = ['Flat', 'Office', 'Shop', 'Portion', 'Apartment']
export const classesFor = (rules) => [...new Set(['Plot', 'House', ...unitTypes, ...rules.classes])]
export const columns = (levels, identity = false) => [
  'Reference',
  'Class',
  'Category',
  'Size',
  'Owner membership',
  'Building reference',
  'Floor',
  ...levels.map((l) => 'Address / ' + l),
  ...(identity ? ['Owner ID type', 'Owner ID number'] : []),
]
export const importLimit = 3000
export const normalize = (s) =>
  String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s.,·_\/-]+/g, '')
    .replace(/(^|\D)0+(?=\d)/g, '$1')
export const labelOf = (p) => p.unit_label || p.location.Property
export const recordClass = (p) =>
  p.registry_class ||
  p.location.Property?.match(/^(Plot|House|Shop|Office|Portion|Flat|Apartment)\b/i)?.[1] ||
  'Property'
export const changeNames = ['Subdivision', 'Amalgamation']
export const amount = (n) => 'Rs ' + n.toLocaleString('en-PK')
export const shortDate = (at) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'Asia/Karachi' }).format(new Date(at))
