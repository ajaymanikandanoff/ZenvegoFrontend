'use client'

import { useEffect, useState } from 'react'
import { approximate } from '@/lib/local-market'
import type { CustomerAccount, MarketItem, MarketLocation, ShoppingLine } from '@/lib/local-market'
import { adjustBasket, allProduce } from '@/lib/market-search'
import type { Basket, MarketQuery } from '@/lib/market-search'
import { detectScript } from '@/lib/india-languages'
import { Cart, OrderTracking } from './basket'
import {
  AddressPicker,
  CustomerSettings,
  useVoiceAssistant,
  voiceQuery,
} from './customer-tools'
import { MarketBrowser } from './market-browser'
import { Icon, Modal, RoleSwitcher, fieldStyle, linkStyle, solid } from './market-ui'
import type { Order, OrderState, PortalAccess } from './market-ui'
import { WeeklyBasket } from './weekly-basket'
import { ShoppingList, useMarketList } from './shopping-list'
import { ShoppingPreferences } from './shopping-preferences'
import type { Preferences } from './shopping-preferences'
import { MarketGuide, ShopFooter, ShopHeader, Storefront } from './storefront'
import type { ShopActions, ShopPage } from './storefront'

type Panel = 'location' | 'voice' | 'guide' | 'list' | 'account' | 'add'

function useCustomer(signedIn: boolean) {
  const [account, setAccount] = useState<CustomerAccount | null>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (!signedIn) return
    const controller = new AbortController()
    setError('')
    fetch('/account', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        if (!controller.signal.aborted) setAccount(data)
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message || 'Couldn’t load your account.')
      })
    return () => controller.abort()
  }, [signedIn, retry])
  return { account, setAccount, error, reload: () => setRetry((value) => value + 1) }
}

function useLocalStock(signedIn: boolean, area: MarketLocation | null) {
  const [items, setItems] = useState<MarketItem[]>([])
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    if (!signedIn || !area) return
    const controller = new AbortController()
    setItems([])
    setError('')
    setLoading(true)
    fetch('/market', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        postcode: area.postcode,
        point: area.point ? approximate(area.point) : undefined,
      }),
    })
      .then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        if (!controller.signal.aborted) setItems(data.items)
      })
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message || 'Couldn’t load the market.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [area, signedIn, refresh])
  function retry() {
    if (!signedIn || !area) return
    setLoading(true)
    setRefresh((value) => value + 1)
  }
  return { items, loading, error, retry }
}

export function CustomerShop({
  access,
  orders,
  placeOrder,
  updateOrder,
  refreshOrders,
  orderBusy,
  orderError,
}: {
  access: PortalAccess
  orders: Order[]
  placeOrder: (items: { id: string; qty: number }[], area: MarketLocation | null) => Promise<boolean>
  updateOrder: (orderId: number, status: OrderState) => void
  refreshOrders: () => void
  orderBusy: boolean
  orderError: string
}) {
  const signedIn = access.allowed.includes(0)
  const [area, setArea] = useState<MarketLocation | null>(null)
  const [page, setPage] = useState<ShopPage>('home')
  const [panel, setPanel] = useState<Panel | null>(null)
  const [query, setQuery] = useState<MarketQuery>(allProduce)
  const [basket, setBasket] = useState<Basket>({})
  const [budget, setBudget] = useState('')
  const [voiceDraft, setVoiceDraft] = useState('')
  const [jumpToBasket, setJumpToBasket] = useState(false)
  const [preferences, setPreferences] = useState<Preferences>({ language: '', household: 4, interests: [] })
  const { voice, listen, cancel, listening } = useVoiceAssistant(preferences.language)
  const voiceScript = detectScript(voiceDraft)
  const customer = useCustomer(signedIn)
  const stock = useLocalStock(signedIn, area)
  const list = useMarketList(customer.account, (shoppingList) => {
    customer.setAccount((previous) => previous && { ...previous, shoppingList })
  })
  const cartCount = Object.values(basket).reduce((count, entry) => count + entry.qty, 0)

  useEffect(() => {
    if (jumpToBasket) {
      document
        .getElementById('weekly-basket')
        ?.scrollIntoView({
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        })
      setJumpToBasket(false)
    }
  }, [jumpToBasket])

  function closePanel() {
    if (panel === 'voice') cancel()
    setPanel(null)
  }
  function navigate(next: ShopPage) {
    closePanel()
    setPage(next)
    window.scrollTo(0, 0)
  }
  function browse(filters: Partial<MarketQuery>) {
    setQuery({ ...allProduce, ...filters })
    navigate('market')
  }
  function selectArea(next: MarketLocation) {
    setArea(next)
    setQuery((previous) => ({ ...previous, radius: 10 }))
    navigate('market')
    if (!signedIn) access.openLogin()
  }
  function addToList(lines: ShoppingLine[]) {
    list.add(lines)
    setPanel('list')
  }
  function adjust(item: MarketItem, amount: number) {
    setBasket((previous) => adjustBasket(previous, item, amount))
  }
  async function checkout(items: { id: string; qty: number }[]) {
    const ok = await placeOrder(items, area)
    if (ok) {
      setBasket({})
      stock.retry()
      navigate('tracking')
    }
  }
  const actions: ShopActions = {
    home: () => navigate('home'),
    market: (category) => browse({ category: category ?? 'all' }),
    nearby: () => {
      setQuery(allProduce)
      if (area) navigate('market')
      else setPanel('location')
    },
    location: () => setPanel('location'),
    account: () => (signedIn ? setPanel('account') : access.openLogin()),
    list: () => {
      list.setMessage('')
      setPanel('list')
    },
    planner: () => {
      closePanel()
      setPage('home')
      setJumpToBasket(true)
    },
    cart: () => {
      if (cartCount) stock.retry()
      navigate('cart')
    },
    tracking: () => navigate('tracking'),
    voice: () => {
      setVoiceDraft('')
      setPanel('voice')
    },
    guide: () => setPanel('guide'),
  }

  return (
    <div className="min-h-svh pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
      <ShopHeader
        page={page}
        actions={actions}
        access={access}
        area={area}
        cartCount={cartCount}
        listCount={list.remaining.length}
        name={customer.account?.name}
      />
      <main>
        {page === 'home' && (
          <>
            <Storefront actions={actions} area={area} />
            <WeeklyBasket onAdd={addToList} openList={actions.list} household={preferences.household} />
          </>
        )}
        {page === 'market' && (
          <MarketBrowser
            actions={actions}
            area={area}
            signedIn={signedIn}
            {...stock}
            query={query}
            setQuery={setQuery}
            list={list.remaining}
            addLine={(line) => addToList([line])}
            basket={basket}
            adjust={adjust}
          />
        )}
        {page === 'cart' && (
          <Cart
            basket={basket}
            area={area}
            actions={actions}
            {...stock}
            adjust={adjust}
            checkout={checkout}
            placing={orderBusy}
            orderError={orderError}
            budget={budget}
            setBudget={setBudget}
            list={list.remaining}
            interests={preferences.interests}
            find={(name) => browse({ term: name })}
          />
        )}
        {page === 'tracking' && (
          <OrderTracking
            actions={actions}
            orders={orders}
            updateOrder={updateOrder}
            refreshOrders={refreshOrders}
            busy={orderBusy}
          />
        )}
      </main>
      <ShopFooter actions={actions} />

      {panel === 'guide' && (
        <Modal title="How it works" onClose={closePanel}>
          <MarketGuide start={actions.nearby} />
        </Modal>
      )}
      {panel === 'location' && (
        <Modal title="Where are you shopping?" onClose={closePanel}>
          <AddressPicker
            addresses={customer.account?.addresses ?? []}
            onUse={selectArea}
            onAdd={() => (signedIn ? setPanel('add') : access.openLogin())}
            signedIn={signedIn}
          />
        </Modal>
      )}
      {panel === 'list' && (
        <Modal title="My shopping list" sheet onClose={closePanel}>
          <ShoppingList
            list={list}
            signedIn={signedIn}
            canSave={!!customer.account}
            login={() => access.openLogin()}
            find={(line) => browse(line ? { term: line.name.trim() } : { listOnly: true })}
            plan={actions.planner}
          />
          {customer.error && (
            <button className={linkStyle} onClick={customer.reload}>
              Reload your saved list
            </button>
          )}
        </Modal>
      )}
      {(panel === 'account' || panel === 'add') && (
        <Modal
          title={panel === 'add' ? 'Delivery address' : 'Your account'}
          sheet
          onClose={closePanel}
        >
          {panel === 'account' && (
            <div className="mb-3 flex flex-wrap gap-x-5 border-b border-forest/15 pb-2">
              <button onClick={actions.tracking} className={linkStyle}>
                <Icon name="box" size={18} />
                Order tracking
              </button>
              <button onClick={actions.list} className={linkStyle}>
                <Icon name="list" size={18} />
                Shopping list
              </button>
            </div>
          )}
          {customer.account ? (
            <CustomerSettings
              account={customer.account}
              startAt={panel === 'add' ? 'add' : 'profile'}
              onUse={selectArea}
              update={(next) =>
                customer.setAccount(
                  (previous) => previous && { ...next, shoppingList: previous.shoppingList },
                )
              }
            />
          ) : (
            <p role="status" className="text-sm">
              {customer.error || 'Loading your account…'}
              {customer.error && (
                <button onClick={customer.reload} className={`${linkStyle} ml-2`}>
                  Try again
                </button>
              )}
            </p>
          )}
          {panel === 'account' && customer.account && <ShoppingPreferences value={preferences} save={setPreferences}/>}
          <RoleSwitcher access={access} />
          <button onClick={access.signOut} className={`${linkStyle} mt-5`}>
            <Icon name="logout" size={17} />
            Sign out
          </button>
        </Modal>
      )}
      {panel === 'voice' && (
        <Modal title="Search by voice" onClose={closePanel}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (voiceDraft.trim()) browse(voiceQuery(voiceDraft))
            }}
          >
            <p className="text-sm leading-relaxed">
              Say a product or category, like “mango” or “காய்கறிகள்”, to search automatically. Speech support depends on your browser and device language. You can refine the search on the results page or type below.
            </p>
            <button
              type="button"
              aria-pressed={listening}
              onClick={() => listen((text) => browse(voiceQuery(text.slice(0, 90))))}
              className="mx-auto flex min-h-24 flex-col items-center justify-center gap-2 py-1 text-sm font-bold text-teal"
            >
              <span
                className={`grid size-16 place-items-center rounded-full bg-teal text-white ${listening ? 'motion-safe:animate-[mic-pulse_1.3s_ease-out_infinite]' : ''}`}
              >
                <Icon name="mic" size={29} />
              </span>
              {listening ? 'Stop listening' : 'Start microphone'}
            </button>
            {voice && (
              <p role="status" className="rounded-xl bg-white p-3 text-sm wrap-anywhere">
                {voice}
              </p>
            )}
            <label className="block text-sm font-bold">
              Search phrase
              <input
                value={voiceDraft}
                maxLength={90}
                onChange={(e) => setVoiceDraft(e.target.value)}
                placeholder="Say or type what you’re looking for"
                className={`${fieldStyle} mt-2`}
              />
            </label>
            {voiceScript && <p className="text-sm font-bold text-teal">Script detected: {voiceScript.name}</p>}
            <button className={`${solid} w-full`} disabled={!voiceDraft.trim()}>
              Search market
              <Icon name="arrow" size={17} />
            </button>
          </form>
        </Modal>
      )}
    </div>
  )
}
