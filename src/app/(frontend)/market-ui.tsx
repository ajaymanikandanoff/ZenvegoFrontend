'use client'

import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

export const glyphs = {
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  list: (
    <>
      <path d="m3 6 1.5 1.5 3-3M11 6h10m-18 6 1.5 1.5 3-3M11 12h10m-18 6 1.5 1.5 3-3M11 18h10" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="13" height="13" rx="2" />
      <path d="M15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1" />
    </>
  ),
  edit: <path d="m15 5 4 4-11 11-5 1 1-5L17 3a2 2 0 0 1 3 0l1 1a2 2 0 0 1 0 3l-2 2" />,
  trash: (
    <>
      <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7" />
    </>
  ),
  filter: (
    <>
      <path d="M3 7h8m5 0h5M3 17h5m5 0h8" />
      <circle cx="13" cy="7" r="2.5" />
      <circle cx="10.5" cy="17" r="2.5" />
    </>
  ),
  refresh: (
    <>
      <path d="M4 11a8 8 0 0 1 14-5l2 3m0 4a8 8 0 0 1-14 5l-2-3" />
      <path d="M20 4v5h-5m-6 6H4v5" />
    </>
  ),
  bowl: (
    <>
      <path d="M3 11h18c-1 6-4 9-9 9s-8-3-9-9Zm5 10h8M8 7c1-2-2-2 0-5m4 5c1-2-2-2 0-5m4 5c1-2-2-2 0-5" />
    </>
  ),
  sprout: (
    <path d="M12 21v-6C5 15 3 12 3 7c5 0 9 2 9 8Zm0 0c0-9 4-12 10-12 0 6-3 10-10 10M7 21h10" />
  ),
  storefront: (
    <>
      <path d="M3 10 5 4h14l2 6a3 3 0 0 1-6 0 3 3 0 1 1-6 0 3 3 0 0 1-6 0ZM5 13v7h14v-7M9 20v-4h6v4" />
    </>
  ),
  upRight: <path d="M5 19 19 5M5 5h14v14" />,
  play: (
    <path
      fill="currentColor"
      stroke="none"
      d="M7 4.8c0-.9.9-1.4 1.7-.9l11 7.2c.7.5.7 1.3 0 1.8l-11 7.2c-.8.5-1.7 0-1.7-.9Z"
    />
  ),
  logout: <path d="m15 7 5 5-5 5m5-5H8m3-9H4v18h7" />,
  leaf: (
    <>
      <path d="M20 4c-9-1-15 3-15 9a5 5 0 0 0 5 5c6 0 10-5 10-14Z" />
      <path d="M3 21c3-5 6-8 12-12" />
    </>
  ),
  basket: (
    <>
      <path d="M3 10h18l-2 9H5l-2-9Zm4 0 4-6m6 6-4-6M9 13v3m6-3v3" />
    </>
  ),
  scooter: (
    <>
      <circle cx="6" cy="17" r="3" />
      <circle cx="18" cy="17" r="3" />
      <path d="M9 17h4l3-9-1-3h-3M4 14l2-4h5l2 3m3-5 3 4" />
    </>
  ),
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  check: <path d="m5 12 4 4L19 6" />,
  phone: (
    <>
      <rect x="7" y="3" width="10" height="18" rx="2" />
      <path d="M11 17h2" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  pin: (
    <>
      <path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  lock: (
    <>
      <rect x="5" y="10" width="14" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v2" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-3 0h6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4 4" />
    </>
  ),
  home: <path d="m3 10 9-7 9 7v10h-6v-6H9v6H3Z" />,
  box: (
    <>
      <path d="m3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10m-4-16 9 4" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" />
    </>
  ),
  spark: (
    <>
      <path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2Z" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  camera: (
    <>
      <path d="M3 7h5l2-3h4l2 3h5v13H3Z" />
      <circle cx="12" cy="13" r="3" />
    </>
  ),
  navigate: <path d="m3 11 18-8-8 18-2-8-8-2Z" />,
  chart: <path d="M4 4v16h16M8 15v-3m5 3V8m5 7V5" />,
  swap: <path d="M3 8h17m-4-4 4 4-4 4m5 4H4m4-4-4 4 4 4" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  star: <path d="m12 3 2.7 5.6 6.3.9-4.5 4.4 1 6.2-5.5-3-5.5 3 1-6.2L3 9.5l6.3-.9L12 3Z" />,
}
export type IconName = keyof typeof glyphs
export function Icon({
  name,
  size = 20,
  className = '',
}: {
  name: IconName
  size?: number
  className?: string
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {glyphs[name]}
    </svg>
  )
}

export const roles = [
  { name: 'Customer', icon: 'basket', action: 'I want to Buy' },
  { name: 'Home Grower', icon: 'leaf', action: 'I want to Sell' },
  { name: 'Delivery Partner', icon: 'scooter', action: 'I want to Deliver' },
] as const
export type PortalAccess = {
  role: number
  allowed: number[]
  changeRole: (role: number) => void
  signOut: () => void
  openLogin: (signup?: boolean) => void
}
export const shell = 'mx-auto w-full max-w-[1560px] px-5 sm:px-[5.5vw] 2xl:px-24'
export const solid =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-teal px-6 py-2 text-sm font-bold text-white transition-colors hover:bg-forest focus-visible:outline-teal disabled:cursor-not-allowed disabled:opacity-55'
export const light =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-forest/25 px-5 py-2 text-sm font-bold transition-colors hover:border-teal hover:bg-teal/5 disabled:opacity-50'
export const linkStyle =
  'inline-flex min-h-11 items-center justify-center gap-2 text-sm font-bold text-teal underline-offset-4 hover:underline disabled:opacity-55'
export const fieldStyle =
  'min-h-12 w-full min-w-0 rounded-xl border border-forest/25 bg-white px-3.5 text-base font-medium placeholder:font-normal placeholder:text-forest/55 focus:border-teal'
export function Brand() {
  const [logoFailed, setLogoFailed] = useState(false)
  return (
    <span className="inline-flex items-center gap-1.5 text-forest sm:gap-2" aria-label="Zenvego">
      {logoFailed ? (
        <span className="grid size-11 place-items-center rounded-full bg-cream text-teal">
          <Icon name="leaf" />
        </span>
      ) : (
        <Image
          src="/zenvego-logo.webp"
          alt=""
          loading="eager"
          width={52}
          height={52}
          className="size-9 rounded-full object-cover mix-blend-multiply sm:size-12"
          onError={() => setLogoFailed(true)}
        />
      )}
      <span className="pb-1 text-[24px] leading-none font-extrabold tracking-[-0.07em] sm:text-[31px]">
        zenvego
      </span>
    </span>
  )
}

export function Photo({
  src,
  alt = '',
  className = '',
}: {
  src: string
  alt?: string
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  return failed ? (
    <div
      className={`${className} grid place-items-center bg-teal/10 text-teal`}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
    >
      <Icon name="leaf" size={32} />
    </div>
  ) : (
    <Image
      src={src}
      alt={alt}
      width={src === '/harvest.webp' ? 1024 : 512}
      height={src === '/harvest.webp' ? 1280 : 512}
      sizes="(max-width: 767px) 50vw, 30vw"
      unoptimized={src.startsWith('data:')}
      className={className}
      onError={() => setFailed(true)}
    />
  )
}

export type OrderState =
  | 'New order'
  | 'Accepted'
  | 'Delayed'
  | 'Rejected'
  | 'Picked up'
  | 'Delivered'
export type Order = { id: number; items: string; total: number; status: OrderState; area?: string }

export function RouteMap({ moving }: { moving: boolean }) {
  const streets = [
    'M-20 65 230 56 441 75 721 58',
    'M-10 153 135 167 306 130 455 146 720 116',
    'M-10 226 186 208 323 222 490 199 720 224',
    'M-20 312 129 293 330 304 460 315 720 286',
    'M62 -20 83 100 58 220 75 360',
    'M175 -20 184 83 158 166 206 260 188 360',
    'M319 -20 283 72 302 135 307 240 327 360',
    'M449 -20 421 73 439 147 408 250 424 360',
    'M590 -20 561 74 568 140 530 235 563 360',
    'M662 -20 640 98 656 202 630 360',
    'M-20 118 148 223 267 346',
    'M385 -20 492 107 548 191 700 275',
  ]
  return (
    <div className="relative h-[310px] overflow-hidden bg-[#eef1e8] sm:h-[350px]">
      <svg
        aria-label="Illustrated example delivery route"
        role="img"
        viewBox="0 0 700 350"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
      >
        <defs>
          <pattern id="blocks" width="47" height="35" patternUnits="userSpaceOnUse">
            <path fill="#005F56" fillOpacity=".035" d="M4 4h32v21H4z" />
          </pattern>
        </defs>
        <rect width="700" height="350" fill="url(#blocks)" />
        <path
          d="m194 11 85-6-15 55-75-5Zm259 219 56-12 18 63-75 12ZM91 225l64-9 39 61-99 8Z"
          fill="#76B82A"
          opacity=".22"
        />
        {streets.map((d) => (
          <path key={d} d={d} stroke="white" strokeWidth="9" fill="none" />
        ))}
        <path
          d="M-20 269 115 244 227 254 367 185 495 167 720 183"
          stroke="white"
          strokeWidth="16"
          fill="none"
        />
        <text x="205" y="46" fill="#0A3631" fontSize="14" fontWeight="700">
          Pickup area
        </text>
        <text x="353" y="275" fill="#0A3631" fontSize="14" fontWeight="700">
          Drop-off area
        </text>
        <path
          d="M174 210 225 215 303 171 302 135 358 135 438 147 502 132"
          fill="none"
          stroke="white"
          strokeWidth="12"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M174 210 225 215 303 171 302 135 358 135 438 147 502 132"
          fill="none"
          stroke="#1F8A4C"
          strokeWidth="6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="174" cy="210" r="9" stroke="white" strokeWidth="3" fill="#005F56" />
        <circle cx="502" cy="132" r="9" stroke="white" strokeWidth="3" fill="#005F56" />
        <g
          className={`[transform:translate(358px,135px)] ${moving ? 'motion-safe:animate-[scoot_6s_linear_infinite_alternate]' : ''}`}
        >
          <circle r="19" fill="#005F56" stroke="white" strokeWidth="3" />
          <g
            transform="translate(-12 -12)"
            stroke="white"
            strokeWidth="1.7"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {glyphs.scooter}
          </g>
        </g>
      </svg>
      <span className="absolute top-4 left-4 flex items-center gap-2 rounded-full bg-white px-3 py-2 text-xs font-extrabold shadow">
        <span className="size-2 rounded-full bg-leaf" />
        {moving ? 'DEMO · IN TRANSIT' : 'DEMO ROUTE'}
      </span>
    </div>
  )
}

export function Modal({
  title,
  onClose,
  children,
  sheet = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  sheet?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className={`max-w-full overflow-y-auto overscroll-contain bg-cream p-0 text-forest shadow-2xl backdrop:bg-forest/45 backdrop:backdrop-blur-[3px] ${sheet ? 'my-0 ml-auto h-dvh max-h-dvh w-[500px] motion-safe:animate-drawer' : 'm-auto max-h-[92dvh] w-[min(92vw,480px)] rounded-[24px] motion-safe:animate-reveal'}`}
    >
      <div
        className={`p-5 sm:p-7 ${sheet ? 'min-h-full pb-[max(1.5rem,env(safe-area-inset-bottom))]' : ''}`}
      >
        <div className="mb-5 flex items-center justify-between gap-2">
          <h2 className="min-w-0 font-editorial text-[30px] leading-[1.08] font-semibold tracking-[-0.04em] wrap-anywhere sm:text-[34px]">
            {title}
          </h2>
          <button
            className="grid size-11 shrink-0 place-items-center rounded-full border border-forest/15 hover:bg-white"
            aria-label="Close"
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function RoleSwitcher({ access }: { access: PortalAccess }) {
  if (access.allowed.length < 2) return null
  return (
    <div className="my-4 border-y border-forest/15 py-3">
      <h3 className="mb-1 text-xs font-bold tracking-wider text-teal uppercase">Switch portal</h3>
      {roles.map(
        (role, index) =>
          access.allowed.includes(index) && (
            <button
              key={role.name}
              onClick={() => access.changeRole(index)}
              disabled={access.role === index}
              className="flex min-h-11 w-full items-center gap-3 text-sm font-bold enabled:hover:text-teal"
            >
              <Icon name={role.icon} size={18} />
              {role.name}
              <Icon
                name={access.role === index ? 'check' : 'arrow'}
                className="ml-auto"
                size={18}
              />
            </button>
          ),
      )}
    </div>
  )
}
