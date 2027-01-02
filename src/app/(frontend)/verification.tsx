import { card, heading, eyebrow } from './operations'
import { Icon } from './market-ui'

export function Verification({ delivery }: { delivery: boolean }) {
  const requirements = [
    [
      'Age and identity',
      'Partners must be at least 18. A reviewer will need proof of date of birth, masked Aadhaar and confirmation of the linked mobile number.',
    ],
    [
      'Address proof',
      delivery
        ? 'Prepare a current document showing your residential address.'
        : 'Prepare proof of residence and a separate pickup address if your garden is elsewhere.',
    ],
    ...(delivery
      ? [
          [
            'Driving licence',
            'A valid, unexpired licence for your vehicle is required. The name must match your identity document.',
          ],
        ]
      : []),
  ]
  return (
    <section className={`${card} mx-auto max-w-3xl`}>
      <p className={eyebrow}>
        <Icon name="lock" size={18} />
        18+ partner requirements
      </p>
      <h2 className={`${heading} my-4`}>Identity & documents</h2>
      <p className="mb-5 rounded-2xl bg-cream p-4 text-sm leading-relaxed">
        Secure verification is unavailable. Do not send personal details or documents here. Preview
        actions do not verify your identity or change account access.
      </p>
      {requirements.map(([name, description]) => (
        <div key={name} className="border-t border-forest/10 py-5">
          <h3 className="font-bold">{name}</h3>
          <p className="mt-2 text-sm leading-relaxed text-forest/80">{description}</p>
        </div>
      ))}
    </section>
  )
}
