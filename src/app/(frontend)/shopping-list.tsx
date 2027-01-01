'use client'

import Image from 'next/image'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { listLimit, readShoppingList } from '@/lib/local-market'
import type { CustomerAccount, ShoppingLine } from '@/lib/local-market'
import { accountRequest } from './customer-tools'
import { Icon, fieldStyle, light, linkStyle, solid } from './market-ui'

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
            <Icon name="basket" size={18} />
            Weekly basket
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
            Build a weekly basket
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
