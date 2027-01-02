'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { categories } from '@/lib/local-market'
import type { Category, MarketLocation } from '@/lib/local-market'
import { Brand, Icon, Modal, light, linkStyle, shell, solid } from './market-ui'
import type { IconName, PortalAccess } from './market-ui'

export type ShopPage = 'home' | 'market' | 'cart' | 'tracking'
export type ShopActions = {
  home: () => void
  market: (category?: Category) => void
  nearby: () => void
  location: () => void
  account: () => void
  list: () => void
  planner: () => void
  cart: () => void
  tracking: () => void
  voice: () => void
  guide: () => void
}

function PartnerLinks() {
  return (
    <div className="space-y-1">
      <Link
        href="/grower"
        className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-bold hover:bg-leaf/10"
      >
        <Icon name="sprout" className="text-teal" />
        Home Grower
        <Icon className="ml-auto" name="upRight" size={16} />
      </Link>
      <Link
        href="/delivery"
        className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-bold hover:bg-leaf/10"
      >
        <Icon name="scooter" className="text-teal" />
        Delivery Partner
        <Icon className="ml-auto" name="upRight" size={16} />
      </Link>
      <Link
        href="/admin-console"
        className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-bold hover:bg-leaf/10"
      >
        <Icon name="lock" className="text-teal" />
        Admin Panel
        <Icon className="ml-auto" name="upRight" size={16} />
      </Link>
    </div>
  )
}

function Partners() {
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function close(event: PointerEvent) {
      if (!menu.current?.contains(event.target as Node)) setOpen(false)
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape' && menu.current?.contains(document.activeElement)) {
        setOpen(false)
        toggle.current?.focus()
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  return (
    <div
      ref={menu}
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={toggle}
        className="flex min-h-11 items-center gap-1.5 hover:text-teal"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Partners <Icon name="chevron" size={15} className={open ? 'rotate-180' : ''} />
      </button>
      {open && (
        <div className="absolute top-full left-1/2 mt-2 w-60 -translate-x-1/2 rounded-2xl border border-forest/10 bg-white p-2 shadow-xl shadow-forest/10 motion-safe:animate-reveal">
          <p className="px-3 pt-2 pb-1 text-xs font-bold text-forest/65">Partner sign in</p>
          <PartnerLinks />
        </div>
      )}
    </div>
  )
}

function BasketIcon({ count }: { count: number }) {
  return (
    <span className="relative">
      <Icon name="basket" size={22} />
      {count > 0 && (
        <span className="absolute -top-2 -right-3 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-leaf px-1 text-[10px] font-extrabold text-forest lg:hidden">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </span>
  )
}

type HeaderProps = {
  page: ShopPage
  actions: ShopActions
  access: PortalAccess
  area: MarketLocation | null
  cartCount: number
  listCount: number
  name?: string
}

export function ShopHeader({
  page,
  actions,
  access,
  area,
  cartCount,
  listCount,
  name,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const signedIn = access.allowed.includes(0)
  const links = [
    { label: 'Home', onClick: actions.home, current: page === 'home', icon: 'home' },
    {
      label: 'Market',
      onClick: () => actions.market(),
      current: page === 'market',
      icon: 'storefront',
    },
    { label: 'Weekly basket', onClick: actions.planner, current: false, icon: 'basket' },
    { label: 'My list', onClick: actions.list, current: false, icon: 'list' },
  ] as const
  const tabs: { label: string; icon: IconName; onClick: () => void; current?: boolean }[] = [
    {
      label: 'Market',
      icon: 'storefront',
      onClick: () => actions.market(),
      current: page === 'market' || page === 'home',
    },
    { label: 'My list', icon: 'list', onClick: actions.list },
    { label: 'Voice', icon: 'mic', onClick: actions.voice },
    { label: 'Cart', icon: 'basket', onClick: actions.cart, current: page === 'cart' },
    { label: signedIn ? 'Account' : 'Sign in', icon: 'user', onClick: actions.account },
  ]
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-forest/10 bg-cream">
        <div
          className={`${shell} flex min-h-[66px] items-center justify-between gap-2 md:min-h-20 lg:gap-5 xl:min-h-[84px]`}
        >
          <button
            aria-label="Zenvego home"
            onClick={actions.home}
            className="flex min-h-11 shrink-0 items-center"
          >
            <Brand />
          </button>
          <nav
            className="hidden items-center gap-5 text-[14px] font-bold lg:flex xl:gap-[2.1vw] xl:text-[15px]"
            aria-label="Main"
          >
            {links.map((link) => (
              <button
                key={link.label}
                className={`relative min-h-11 whitespace-nowrap hover:text-teal ${link.current ? 'text-teal' : ''} ${link.icon === 'basket' ? 'max-xl:hidden' : ''}`}
                aria-current={link.current ? 'page' : undefined}
                onClick={link.onClick}
              >
                {link.label}
                {link.icon === 'list' && listCount > 0 && (
                  <span className="absolute top-2 -right-1.5 size-1.5 rounded-full bg-harvest" />
                )}
                {link.current && (
                  <svg
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0.5 w-full text-harvest"
                    viewBox="0 0 46 6"
                    fill="currentColor"
                  >
                    <path d="M1 5C-2 2 17-.2 29 .6c14 .4 18 3.2 16 3.3-6 0-12-1-21-.8C12 3.2 3 6 1 5Z" />
                  </svg>
                )}
              </button>
            ))}
            <Partners />
          </nav>
          <div className="flex min-w-0 items-center gap-1.5 text-sm font-bold sm:gap-5">
            <button
              aria-label={
                area ? `Change shopping location: ${area.label}` : 'Set shopping location'
              }
              onClick={actions.location}
              className="flex min-h-11 min-w-0 items-center gap-1.5 text-teal hover:text-forest max-sm:text-xs"
            >
              <Icon name="pin" size={19} />
              <span className="max-w-28 truncate max-[355px]:hidden">
                {area?.label || 'Set location'}
              </span>
              <Icon name="chevron" size={14} />
            </button>
            <span className="hidden h-5 w-px shrink-0 bg-forest/15 lg:block" />
            <button
              className="hidden min-h-11 shrink-0 items-center gap-2 hover:text-teal lg:flex"
              onClick={actions.account}
              aria-label={signedIn ? 'Profile and settings' : 'Sign in'}
            >
              <Icon name="user" size={20} />
              <span className="max-w-24 truncate">
                {signedIn ? name?.trim().split(/\s+/)[0] || 'Account' : 'Sign in'}
              </span>
            </button>
            <button
              className="hidden min-h-11 items-center gap-2 rounded-full bg-teal px-5 text-white transition-colors hover:bg-forest focus-visible:outline-teal lg:flex"
              aria-label={`Cart, ${cartCount} items`}
              onClick={actions.cart}
            >
              <BasketIcon count={cartCount} />
              Cart
              {cartCount > 0 && (
                <span className="rounded-full bg-cream px-1.5 text-xs text-teal">{cartCount}</span>
              )}
            </button>
            <button
              className="-mr-2 grid size-11 shrink-0 place-items-center lg:hidden"
              aria-label="Open menu"
              aria-haspopup="dialog"
              onClick={() => setMenuOpen(true)}
            >
              <Icon name="menu" size={23} />
            </button>
          </div>
        </div>
      </header>
      <nav
        aria-label="Customer navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-forest/15 bg-cream px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {tabs.map((tab) => (
          <button
            key={tab.icon}
            aria-current={tab.current ? 'page' : undefined}
            aria-label={
              tab.icon === 'mic'
                ? 'Voice search'
                : tab.icon === 'basket'
                  ? `Cart, ${cartCount} items`
                  : tab.label
            }
            className={`relative flex min-h-[64px] min-w-0 flex-col items-center justify-center gap-1 text-xs font-bold ${tab.current || tab.icon === 'mic' ? 'text-teal' : 'text-forest/75'}`}
            onClick={tab.onClick}
          >
            {tab.icon === 'mic' ? (
              <span className="-mt-5 grid size-[52px] place-items-center rounded-full bg-teal text-white ring-[5px] ring-cream">
                <Icon name="mic" size={23} />
              </span>
            ) : tab.icon === 'basket' ? (
              <BasketIcon count={cartCount} />
            ) : (
              <Icon name={tab.icon} size={21} />
            )}
            {tab.label}
            {tab.current && <span className="absolute inset-x-[28%] top-0 h-0.5 bg-teal" />}
          </button>
        ))}
      </nav>
      {menuOpen && (
        <Modal title="Menu" sheet onClose={() => setMenuOpen(false)}>
          <div className="mb-4 grid gap-1 border-b border-forest/20 pb-5">
            {[
              ...links,
              { label: 'How it works', icon: 'leaf', onClick: actions.guide } as const,
              ...(signedIn
                ? [{ label: 'Order tracking', icon: 'box' as const, onClick: actions.tracking }]
                : []),
            ].map((link) => (
              <button
                key={link.label}
                className="flex min-h-12 items-center gap-3 px-3 text-left font-bold"
                onClick={() => {
                  setMenuOpen(false)
                  link.onClick()
                }}
              >
                <Icon name={link.icon} />
                {link.label}
              </button>
            ))}
          </div>
          <p className="mb-1 px-3 text-sm font-semibold text-teal">Partner sign in</p>
          <PartnerLinks />
          <button
            className={`${solid} mt-6 w-full`}
            onClick={() => {
              setMenuOpen(false)
              actions.account()
            }}
          >
            {signedIn ? 'My account' : 'Sign in'}
            <Icon name="arrow" />
          </button>
        </Modal>
      )}
    </>
  )
}

export function CategoryArt({ category }: { category: Category }) {
  const [failed, setFailed] = useState<Category>()
  return failed === category ? (
    <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-teal">
      <Icon name={category === 'plants' || category === 'trees' ? 'sprout' : 'basket'} size={28}/>
    </span>
  ) : (
    <Image
      src={`/${category}.webp`}
      fill
      sizes="(max-width: 640px) 32vw, 220px"
      alt=""
      unoptimized
      onError={() => setFailed(category)}
      className="object-contain object-bottom motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-105"
    />
  )
}

export const tileColors = {
  vegetables: 'bg-leaf/15',
  fruits: 'bg-harvest/15',
  plants: 'bg-teal/10',
  trees: 'bg-linear-to-r from-leaf/10 to-leaf/20',
}

export function Storefront({
  actions,
  area,
}: {
  actions: ShopActions
  area: MarketLocation | null
}) {
  return (
    <>
      <section className="relative isolate overflow-hidden bg-cream">
        <div
          className={`${shell} relative z-10 flex flex-col justify-center pt-7 text-center max-md:items-center md:min-h-[max(410px,min(39vw,650px))] md:py-9 md:text-left`}
        >
          <div className="mb-3 flex items-center gap-2 text-[10px] font-extrabold tracking-[.16em] text-teal uppercase sm:text-xs lg:mb-5">
            <svg aria-hidden="true" viewBox="0 0 34 26" fill="currentColor" className="h-6 w-8">
              <path
                d="M2 24C11 17 17 14 28 11M12 18 8 9m10 6 4-10"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <path d="M12 17C10 6 6 5 2 4c0 6 2 12 10 13ZM18 15C17 6 22 2 27 1c0 8-4 12-9 14ZM15 16c9-5 15-2 18 1-4 4-11 5-18-1Z" />
            </svg>
            Your neighbourhood market
          </div>
          <h1 className="font-editorial text-[min(16.2vw,88px)] leading-[.96] font-semibold tracking-[-0.058em] md:text-[min(7.7vw,120px)]">
            Fresh from
            <br />
            <em className="relative pr-1 text-teal">
              next door<span className="text-harvest">.</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 260 18"
                fill="currentColor"
                className="absolute -bottom-[.035em] left-[44%] w-[57%] text-harvest"
              >
                <path d="M0 13Q16 7 68 4C129-1 201-2 251 8l8 3-26-2 12 3C158 3 56 10 8 17l7-3Z" />
              </svg>
            </em>
          </h1>
          <p className="mt-6 max-w-[390px] text-[15px] leading-[1.6] font-medium text-forest/85 md:max-w-[34vw] lg:mt-7 lg:text-[17px] xl:max-w-[min(34vw,470px)] xl:text-lg">
            Fresh produce, plants and trees, straight from home growers in your neighbourhood.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 md:justify-start lg:mt-8 lg:gap-x-8">
            <button
              onClick={actions.nearby}
              className={`${solid} group min-h-[52px] gap-3 max-[365px]:px-4 lg:min-h-14 lg:px-7 lg:text-base`}
            >
              {area ? 'Explore market' : 'Shop nearby'}
              <Icon
                name="arrow"
                size={21}
                className="motion-safe:transition-transform group-hover:translate-x-1"
              />
            </button>
            <button
              onClick={actions.guide}
              className="group inline-flex min-h-12 items-center gap-2.5 text-sm font-bold hover:text-teal"
            >
              <span className="grid size-8 place-items-center rounded-full border-[1.5px] border-current transition-colors group-hover:bg-teal group-hover:text-white">
                <Icon name="play" size={15} />
              </span>
              How it works
            </button>
          </div>
        </div>
        <div className="pointer-events-none relative mt-3 aspect-[1.52] w-full max-sm:-mt-0.5 sm:max-md:aspect-[2] md:absolute md:inset-y-0 md:right-0 md:mt-0 md:aspect-auto md:w-[91%] md:max-w-[1510px] md:max-lg:mask-l-from-48% md:max-lg:mask-l-to-58%">
          <Image
            src="/market-garden.webp"
            alt="A home grower with a basket of carrots, brinjals and tomatoes in her hillside garden"
            fill
            sizes="100vw"
            preload
            className="object-cover object-right max-md:mask-t-from-95% md:mask-l-from-90% md:object-[46%_top]"
          />
        </div>
        <svg
          className="absolute inset-x-0 -bottom-px z-10 h-4 w-full text-white sm:h-5"
          viewBox="0 0 1450 24"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            d="M0 6q98 13 195 5t245 2q116 11 248 1T946 9q120 14 251 1t253-3v17H0Z"
          />
        </svg>
      </section>
      <section className="bg-white" id="categories" aria-labelledby="category-title">
        <div className={`${shell} pt-6 pb-10 sm:pt-8 sm:pb-14`}>
          <div className="mb-4 flex items-center justify-between gap-3 sm:mb-6">
            <h2
              id="category-title"
              className="font-editorial text-[clamp(26px,2.75vw,42px)] leading-tight font-semibold tracking-[-.05em]"
            >
              Shop by category
            </h2>
            <button
              className={`${linkStyle} group shrink-0 max-sm:text-xs`}
              onClick={() => actions.market()}
            >
              View all
              <Icon
                name="arrow"
                size={18}
                className="motion-safe:transition-transform group-hover:translate-x-1"
              />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {categories.map((cat) => (
              <button
                key={cat.value}
                onClick={() => actions.market(cat.value)}
                aria-label={cat.label}
                className={`group relative isolate flex min-h-[125px] flex-col items-start justify-between overflow-hidden rounded-2xl p-4 text-left sm:min-h-40 sm:rounded-[22px] sm:p-6 lg:min-h-[clamp(145px,11.7vw,185px)] lg:p-5 xl:p-6 ${tileColors[cat.value]}`}
              >
                <h3 className="font-editorial text-xl leading-none font-semibold tracking-[-.04em] sm:text-[27px] lg:text-[clamp(22px,1.9vw,30px)]">
                  {cat.label}
                </h3>
                <span
                  className={`absolute -z-10 ${cat.value === 'trees' ? '-right-[2%] -bottom-[13%] h-[103%] w-[65%]' : '-right-[6%] -bottom-[9%] h-[95%] w-[68%]'} max-sm:top-[30%] max-sm:h-[77%] max-sm:w-[71%]`}
                >
                  <CategoryArt category={cat.value} />
                </span>
                <span className="grid size-8 place-items-center rounded-full border border-forest/30 transition-colors group-hover:border-teal group-hover:bg-teal group-hover:text-white sm:size-10">
                  <Icon name="arrow" size={19} />
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </>
  )
}

const steps = [
  {
    title: 'Start with your area',
    description:
      'Use your current location, a six-digit PIN code or a saved address. With location enabled, you’ll see growers within about 10 km.',
    art: 'trees',
  },
  {
    title: 'Shop what’s growing',
    description:
      'Sign in for live listings. Search by voice, compare prices or plan your weekly basket even if there’s no stock nearby.',
    art: 'vegetables',
  },
  {
    title: 'Build your basket',
    description:
      'Set a spending target, choose quantities and try tracking a demo order. No payment is taken and no delivery is booked.',
    art: 'fruits',
  },
] as const

export function MarketGuide({ start }: { start: () => void }) {
  const [step, setStep] = useState(0)
  return (
    <div>
      <div aria-live="polite" key={step} className="motion-safe:animate-reveal">
        <div className="relative mx-auto mb-5 h-36 w-44">
          <CategoryArt category={steps[step].art} />
        </div>
        <span className="text-sm font-bold text-teal">
          Step {step + 1} of {steps.length}
        </span>
        <h3 className="mt-1 text-xl font-extrabold tracking-tight">{steps[step].title}</h3>
        <p className="mt-2 min-h-20 text-sm leading-relaxed">{steps[step].description}</p>
      </div>
      <div className="mt-5 flex items-center justify-end gap-3">
        {step > 0 && (
          <button className={light} onClick={() => setStep(step - 1)}>
            Back
          </button>
        )}
        <button
          className={solid}
          onClick={step < steps.length - 1 ? () => setStep(step + 1) : start}
        >
          {step < steps.length - 1 ? 'Next' : 'Shop nearby'}
          <Icon name="arrow" size={18} />
        </button>
      </div>
    </div>
  )
}

export function ShopFooter({ actions }: { actions: ShopActions }) {
  return (
    <footer className="border-t border-forest/15 bg-cream">
      <div
        className={`${shell} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-8 text-sm font-bold`}
      >
        <button onClick={actions.home} aria-label="Back to Zenvego home">
          <Brand />
        </button>
        <div className="flex flex-wrap gap-x-5 sm:gap-x-8">
          <button className={linkStyle} onClick={actions.guide}>
            How it works
          </button>
          <button className={linkStyle} onClick={actions.list}>
            Shopping list
          </button>
          <Link className={linkStyle} href="/grower">
            Home Grower
            <Icon name="upRight" size={14} />
          </Link>
          <Link className={linkStyle} href="/delivery">
            Delivery Partner
            <Icon name="upRight" size={14} />
          </Link>
          <Link className={linkStyle} href="/admin-console">
            Admin Panel
            <Icon name="upRight" size={14} />
          </Link>
        </div>
      </div>
    </footer>
  )
}
