'use client'
import { useEffect } from 'react'
import { useParams } from 'next/navigation'

export default function AccountsRedirect() {
  const { slug } = useParams()
  useEffect(() => {
    const hash = location.hash && location.hash !== '#' ? location.hash : '#owners'
    location.replace('/' + slug + hash)
  }, [slug])
  return null
}
