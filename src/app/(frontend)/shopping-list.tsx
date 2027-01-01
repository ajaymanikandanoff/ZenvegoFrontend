'use client'

import Image from 'next/image'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { listLimit, readShoppingList } from '@/lib/local-market'
import type { CustomerAccount, ShoppingLine } from '@/lib/local-market'
import { accountRequest } from './customer-tools'
import { DishDiscovery } from './dish-discovery'
import { Icon, fieldStyle, light, linkStyle, shell, solid } from './market-ui'

// Each preset is a calculator for fresh ingredients, not an item for sale.
const meals = [
  {
    name: 'Garden sambar',
    photo: '/sambar.webp',
    gramsPerPerson: { Tomato: 60, Drumstick: 50, Brinjal: 50, Carrot: 40, Shallots: 25 },
    pantry: 'Toor dal, tamarind, sambar powder, mustard seeds and curry leaves.',
    note: 'Start the drumstick and carrot first. Add the brinjal and tomato later so they keep their shape.',
  },
  {
    name: 'Tomato rice',
    photo: '/tomato-rice.webp',
    gramsPerPerson: { Tomato: 150, Onion: 50, Ginger: 5, 'Green chilli': 3, Coriander: 5 },
    pantry: 'Cooked rice, oil, mustard seeds, turmeric and cashews.',
    note: 'Cook the tomatoes down to a thick paste before folding in cooled rice. The grains will stay separate.',
  },
  {
    name: 'Kosambari',
    photo: '/kosambari.webp',
    gramsPerPerson: { Cucumber: 100, Carrot: 50, Lemon: 15, Coconut: 15, Coriander: 5 },
    pantry: 'Soaked and drained split moong dal, mustard seeds and salt.',
    note: 'Dice the cucumber finely. Add salt and lemon right before serving so the salad stays crisp.',
  },
] as const

export function MealPlanner({
  onAdd,
  openList,
  initialServings = 4,
}: {
  onAdd: (items: ShoppingLine[]) => void
  openList: () => void
  initialServings?: number
}) {
  const [selected, setSelected] = useState(0)
  const [servingsOverride, setServingsOverride] = useState<number | null>(null)
  const servings = servingsOverride ?? initialServings
  const meal = meals[selected]
  const lines = Object.entries(meal.gramsPerPerson).map(([name, grams]) => ({
    name,
    amount: `${servings * grams} g`,
    done: false,
  }))
  return (
    <section
      id="meal-planner"
      aria-labelledby="planner-heading"
      className="scroll-mt-20 bg-forest text-cream"
    >
      <div className={`${shell} grid items-center gap-7 py-10 sm:py-16 md:grid-cols-2 lg:gap-[7%]`}>
        <div className="relative aspect-[1.65] overflow-hidden rounded-[24px] bg-teal md:aspect-square md:rounded-[36px] lg:aspect-[1.1]">
          <Image
            key={meal.photo}
            src={meal.photo}
            alt={meal.name}
            fill
            sizes="(max-width: 768px) 100vw, 43vw"
            className="object-cover motion-safe:animate-reveal"
          />
          <div className="absolute right-4 bottom-4 flex items-center gap-1.5 rounded-full bg-cream p-1 font-bold text-forest sm:right-6 sm:bottom-6">
            <button
              aria-label="Previous meal"
              className="grid size-11 place-items-center rounded-full hover:bg-teal/10"
              onClick={() => setSelected((selected + meals.length - 1) % meals.length)}
            >
              <Icon name="arrow" className="rotate-180" />
            </button>
            <span className="text-xs tabular-nums">
              {selected + 1} / {meals.length}
            </span>
            <button
              aria-label="Next meal"
              className="grid size-11 place-items-center rounded-full hover:bg-teal/10"
              onClick={() => setSelected((selected + 1) % meals.length)}
            >
              <Icon name="arrow" />
            </button>
          </div>
        </div>
        <div>
          <div className="flex items-center gap-2 text-xs font-extrabold tracking-[.15em] uppercase">
            <Icon name="bowl" size={22} className="text-leaf" />
            Meal planner
          </div>
          <h2
            id="planner-heading"
            className="mt-3 font-editorial text-[clamp(36px,4vw,62px)] leading-none font-semibold tracking-[-.055em]"
          >
            What’s cooking?
          </h2>
          <div
            className="mt-4 flex flex-wrap gap-x-4 border-b border-cream/25 text-sm font-bold sm:gap-x-6"
            role="group"
            aria-label="Choose a meal"
          >
            {meals.map((option, index) => (
              <button
                key={option.name}
                aria-pressed={selected === index}
                onClick={() => setSelected(index)}
                className={`min-h-12 border-b-2 text-left max-sm:text-[13px] ${index === selected ? 'border-harvest' : 'border-transparent text-cream/70 hover:text-white'}`}
              >
                {option.name}
              </button>
            ))}
          </div>
          <div className="mt-4 flex items-center justify-between gap-4">
            <h3 className="font-bold">Fresh ingredients</h3>
            <div className="flex items-center gap-1.5 rounded-full border border-cream/30">
              <button
                aria-label="Fewer servings"
                className="grid size-11 place-items-center disabled:opacity-40"
                disabled={servings <= 1}
                onClick={() => setServingsOverride(servings - 1)}
              >
                <Icon name="minus" size={17} />
              </button>
              <span className="text-sm font-bold tabular-nums">Serves {servings}</span>
              <button
                aria-label="More servings"
                className="grid size-11 place-items-center disabled:opacity-40"
                disabled={servings >= 12}
                onClick={() => setServingsOverride(servings + 1)}
              >
                <Icon name="plus" size={17} />
              </button>
            </div>
          </div>
          <ul className="my-3 grid gap-y-2 text-sm" aria-live="polite">
            {lines.map((item) => (
              <li key={item.name} className="flex items-baseline gap-3">
                {item.name}
                <span className="grow border-b border-dotted border-cream/25" />
                <strong className="tabular-nums">{item.amount}</strong>
              </li>
            ))}
          </ul>
          <details key={meal.name} className="group text-sm">
            <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-bold underline underline-offset-4">
              Pantry staples &amp; prep tip
              <Icon name="chevron" size={15} className="group-open:rotate-180" />
            </summary>
            <p className="leading-relaxed">{meal.pantry}</p>
            <p className="mt-2 leading-relaxed text-cream/80">{meal.note}</p>
          </details>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
            <button
              className="inline-flex min-h-[52px] items-center gap-3 rounded-full bg-cream px-6 text-sm font-extrabold text-forest hover:bg-white"
              onClick={() => onAdd(lines)}
            >
              <Icon name="plus" size={18} />
              Add to my list
            </button>
            <button
              onClick={openList}
              className="inline-flex min-h-11 items-center gap-2 text-sm font-bold hover:underline"
            >
              View list
              <Icon name="arrow" size={17} />
            </button>
          </div>
        </div>
        <div className="md:col-span-2"><DishDiscovery add={onAdd}/></div>
      </div>
    </section>
  )
}

function combine(previous: ShoppingLine[], additions: ShoppingLine[]) {
  const entries = [...previous]
  for (const line of additions) {
    const existing = entries.findIndex(
      (item) => item.name.toLowerCase() === line.name.toLowerCase() && item.amount === line.amount,
    )
    if (existing < 0) entries.push(line)
    else if (entries[existing].done) entries[existing] = { ...entries[existing], done: false }
  }
  return entries
}

export function useMarketList(
  account: CustomerAccount | null,
  saved: (items: ShoppingLine[]) => void,
) {
  // A visitor's draft stays in memory and merges with their own list after login.
  const [guest, setGuest] = useState<ShoppingLine[]>([])
  const [draft, setDraft] = useState<ShoppingLine[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const items = account ? (draft ?? combine(account.shoppingList, guest)) : guest
  const dirty = draft !== null || guest.length > 0
  const remaining = items.filter((line) => !line.done)
  function change(next: ShoppingLine[]) {
    if (busy) return
    setMessage('')
    if (account) setDraft(next)
    else setGuest(next)
  }
  function add(lines: ShoppingLine[]) {
    if (busy) {
      setMessage('Please wait for your list to finish saving.')
      return false
    }
    const next = combine(items, lines)
    if (next.length > listLimit) {
      setMessage(`Make room first. A list can hold ${listLimit} items.`)
      return false
    }
    change(next)
    setMessage(
      next.length === items.length
        ? 'Already on your list.'
        : `${next.length - items.length} added to your list.`,
    )
    return true
  }
  async function save() {
    if (busy || !account) return
    const cleaned = readShoppingList(items)
    if (!cleaned) {
      setMessage(`Check each name and keep the list to ${listLimit} items.`)
      return
    }
    setBusy(true)
    setMessage('')
    try {
      const result = await accountRequest<{ shoppingList: ShoppingLine[] }>({
        action: 'save-list',
        items: cleaned,
      })
      saved(result.shoppingList)
      setDraft(null)
      setGuest([])
      setMessage('List saved to your account.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Couldn’t save the list. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return { items, remaining, add, change, dirty, busy, save, message, setMessage }
}

export function ShoppingList({
  list,
  signedIn,
  canSave,
  login,
  find,
  plan,
}: {
  list: ReturnType<typeof useMarketList>
  signedIn: boolean
  canSave: boolean
  login: () => void
  find: (line?: ShoppingLine) => void
  plan: () => void
}) {
  const [copy, setCopy] = useState(false)
  const { items, remaining, change, busy, setMessage } = list
  const shareText = remaining
    .map((line) => [line.name, line.amount].filter(Boolean).join(' — '))
    .join('\n')
  function edit(index: number, data: Partial<ShoppingLine>) {
    change(items.map((line, i) => (i === index ? { ...line, ...data } : line)))
  }
  function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const data = new FormData(form)
    const name = String(data.get('name')).trim()
    if (!name) {
      setMessage('Enter an item name.')
      return
    }
    if (list.add([{ name, amount: String(data.get('amount')).trim(), done: false }])) form.reset()
  }
  async function copyItems() {
    try {
      await navigator.clipboard.writeText(shareText)
      setCopy(false)
      setMessage('Remaining items copied.')
    } catch {
      setCopy(true)
      setMessage('Select and copy your list below.')
    }
  }
  return (
    <div>
      <p className="text-sm leading-relaxed text-forest/80">
        {signedIn
          ? 'Check off what you have. Save changes to pick up your list on another device.'
          : 'Build a list here, then sign in to save it. Unsaved items stay until you leave or reload.'}
      </p>
      <form onSubmit={add} className="mt-5 flex items-end gap-2">
        <label className="min-w-0 flex-[1.7] text-sm font-bold">
          Item
          <input
            name="name"
            className={`${fieldStyle} mt-1.5`}
            placeholder="Tomato"
            required
            maxLength={90}
          />
        </label>
        <label className="min-w-0 flex-1 text-sm font-bold">
          Quantity
          <input
            name="amount"
            className={`${fieldStyle} mt-1.5`}
            placeholder="1 kg"
            maxLength={30}
          />
        </label>
        <button
          aria-label="Add to shopping list"
          disabled={busy}
          className="grid size-12 shrink-0 place-items-center rounded-xl bg-teal text-white hover:bg-forest disabled:opacity-50"
        >
          <Icon name="plus" />
        </button>
      </form>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-2 border-b border-forest/15 text-sm">
        <strong>{remaining.length} left to find</strong>
        {items.length > remaining.length ? (
          <button className={linkStyle} disabled={busy} onClick={() => change(remaining)}>
            Clear checked
          </button>
        ) : (
          <button className={linkStyle} onClick={plan}>
            <Icon name="bowl" size={18} />
            Plan a meal
          </button>
        )}
      </div>
      {items.length === 0 && (
        <div className="py-8 text-center">
          <Image
            src="/vegetables.webp"
            alt=""
            className="mx-auto h-24 w-28 object-contain"
            width={140}
            height={130}
          />
          <p className="mt-4 font-extrabold">What do you need?</p>
          <button className={linkStyle} onClick={plan}>
            Start from a meal
            <Icon name="arrow" size={16} />
          </button>
        </div>
      )}
      <ul className="divide-y divide-forest/15">
        {items.map((item, index) => (
          <li key={index} className="flex items-center gap-1 py-1.5">
            <label className="flex min-h-11 w-8 shrink-0 cursor-pointer items-center">
              <input
                aria-label={`Check off ${item.name}`}
                type="checkbox"
                className="size-5 accent-teal"
                disabled={busy}
                checked={item.done}
                onChange={(e) => edit(index, { done: e.target.checked })}
              />
            </label>
            <div className="min-w-0 flex-1">
              <input
                aria-label={`Item ${index + 1} name`}
                maxLength={90}
                disabled={busy}
                value={item.name}
                onChange={(e) => edit(index, { name: e.target.value })}
                className={`block min-h-8 w-full rounded px-1 text-base font-bold focus:bg-white ${item.done ? 'text-forest/55 line-through' : ''}`}
              />
              <input
                aria-label={`Quantity for ${item.name}`}
                maxLength={30}
                placeholder="Add quantity"
                disabled={busy}
                value={item.amount}
                onChange={(e) => edit(index, { amount: e.target.value })}
                className="block min-h-7 w-full rounded px-1 text-sm text-forest/75 focus:bg-white"
              />
            </div>
            <button
              className="grid size-11 shrink-0 place-items-center rounded-full text-teal hover:bg-teal/10 disabled:opacity-40"
              disabled={!item.name.trim()}
              aria-label={`Find ${item.name} nearby`}
              onClick={() => find(item)}
            >
              <Icon name="search" size={19} />
            </button>
            <button
              className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-harvest/10"
              disabled={busy}
              aria-label={`Remove ${item.name}`}
              onClick={() => change(items.filter((_, i) => i !== index))}
            >
              <Icon name="trash" size={18} />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 border-t border-forest/15 pt-4">
        {remaining.length > 0 && (
          <button className={`${solid} w-full`} onClick={() => find()}>
            Find my items nearby
            <Icon name="arrow" size={18} />
          </button>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          {signedIn ? (
            <button
              className={light}
              disabled={!canSave || !list.dirty || busy || items.length > listLimit}
              onClick={list.save}
            >
              {busy
                ? 'Saving…'
                : !canSave
                  ? 'Save to account'
                  : list.dirty
                    ? 'Save changes'
                    : 'Saved'}
            </button>
          ) : (
            <button className={light} onClick={login}>
              Sign in to save
            </button>
          )}
          {remaining.length > 0 && (
            <button onClick={copyItems} className={linkStyle}>
              <Icon name="copy" size={16} />
              Copy list
            </button>
          )}
        </div>
        <p role="status" className="mt-3 text-sm font-bold text-teal">
          {items.length > listLimit
            ? `Remove ${items.length - listLimit} items to save this merged list.`
            : list.message}
        </p>
        {copy && (
          <textarea
            aria-label="Copy shopping list"
            readOnly
            onFocus={(e) => e.target.select()}
            className={`${fieldStyle} mt-3 h-32 py-2`}
            value={shareText}
          />
        )}
      </div>
    </div>
  )
}
