import { redirect } from 'next/navigation'
export default async function Page({ params }) {
  redirect('/' + (await params).slug + '#accounts/owners')
}
