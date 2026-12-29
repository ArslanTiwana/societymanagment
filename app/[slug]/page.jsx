import Portal from '../portal'
export default async function Tenant({ params }) {
  return <Portal name={(await params).slug} />
}
