import { Entry } from '../entry'

export const metadata = {
  title: 'Sign in | Zenvego',
}

export default async function CustomerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>
}) {
  const { mode } = await searchParams
  return <Entry portal="customer" isAuthPage initialSignup={mode === 'signup'} />
}
