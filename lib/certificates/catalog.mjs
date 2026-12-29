export const names = {
  NDC: 'No Dues Certificate',
  NOC: 'No Objection Certificate',
  ownership: 'Ownership certificate',
  residence: 'Residence certificate',
  possession: 'Possession certificate',
}
export const descriptions = {
  NDC: 'Checks unpaid property charges and installments due on a file.',
  NOC: 'Records the intended use and required permissions.',
  ownership: 'Confirms the owners and shares on the property register.',
  residence: 'Confirms the registered address of an owner, family member or renter.',
  possession: 'Refers to a completed handover and its possession letter.',
}
export const builtIns = Object.entries(names).map(([id, name]) => ({
  id,
  name,
  fee: 0,
  days: id === 'NDC' ? 30 : 90,
  documents: [],
  departments: [],
  steps: [],
  active: true,
}))
export const expired = (expiry, day) => !!expiry && expiry < day
export const money = (n) => 'Rs ' + n.toLocaleString('en-PK')

export function checkedDocuments(item) {
  const { verified } = item.data
  return (
    Array.isArray(verified) &&
    verified.length === item.documents.length &&
    item.documents.every((d) => verified.includes(d.id))
  )
}
