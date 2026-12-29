import AccessPortal from '../../access/portal'
export default async function Page({ params }) {
  return <AccessPortal slug={(await params).slug} surface="resident" />
}
