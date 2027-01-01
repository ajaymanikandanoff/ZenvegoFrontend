'use client'

import Image from 'next/image'
import { useState } from 'react'
import type { ShoppingLine } from '@/lib/local-market'
import { Icon, light, linkStyle, shell } from './market-ui'

// Each photo is one tile in a 4 × 2 sheet. Weights are suggestions, not stock.
const picks = [
  { name: 'Tomato', step: 250, grams: 250, position: 'top-0 left-0' },
  { name: 'Spinach', step: 100, grams: 100, position: 'top-0 -left-full' },
  { name: 'Carrot', step: 250, grams: 125, position: 'top-0 -left-[200%]' },
  { name: 'Onion', step: 250, grams: 250, position: 'top-0 right-0' },
  { name: 'Brinjal', step: 250, grams: 125, position: 'bottom-0 left-0' },
  { name: 'Okra', step: 250, grams: 125, position: 'bottom-0 -left-full' },
  { name: 'Potato', step: 250, grams: 250, position: 'bottom-0 -left-[200%]' },
  { name: 'Coriander', step: 50, grams: 25, position: 'bottom-0 right-0' },
]

const weight = (grams: number) => (grams < 1000 ? `${grams} g` : `${grams / 1000} kg`)

export function WeeklyBasket({
  household,
  onAdd,
  openList,
}: {
  household: number
  onAdd: (lines: ShoppingLine[]) => void
  openList: () => void
}) {
  const [people, setPeople] = useState<number>()
  const count = people ?? household
  const [amounts, setAmounts] = useState<Record<string, number>>({})
  const selected = picks.filter(({ name }) => amounts[name] > 0)
  const total = selected.reduce((sum, { name }) => sum + amounts[name], 0)

  function suggest() {
    setAmounts(
      Object.fromEntries(
        picks.map(({ name, step, grams }) => [name, Math.ceil((count * grams) / step) * step]),
      ),
    )
  }

  function adjust(name: string, delta: number) {
    setAmounts((previous) => ({ ...previous, [name]: Math.max(0, (previous[name] ?? 0) + delta) }))
  }

  return (
    <section
      id="weekly-basket"
      aria-labelledby="weekly-heading"
      className="scroll-mt-20 bg-cream text-forest"
    >
      <div className={`${shell} py-10 sm:py-14`}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-5">
          <div>
            <h2
              id="weekly-heading"
              className="font-editorial text-[clamp(34px,3.8vw,56px)] leading-tight font-semibold tracking-[-.05em]"
            >
              Build your <em className="text-teal">weekly basket</em>
            </h2>
            <p className="mt-2 text-sm text-forest/80 sm:text-base">
              Pick your own vegetables or start with a suggested list for your household.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Household size"
              className="min-h-11 rounded-full border border-forest/25 bg-white px-3 text-sm font-bold"
              value={count}
              onChange={(e) => setPeople(Number(e.target.value))}
            >
              {Array.from({ length: 12 }, (_, index) => index + 1).map((n) => (
                <option value={n} key={n}>
                  {n} {n === 1 ? 'person' : 'people'}
                </option>
              ))}
            </select>
            <button className={light} onClick={suggest}>
              <Icon name="leaf" size={17} />
              Suggest quantities
            </button>
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">
          {picks.map(({ name, position, step }) => {
            const amount = amounts[name] ?? 0
            return (
              <li
                key={name}
                className={`min-w-0 overflow-hidden rounded-2xl bg-white ring-1 ${amount ? 'ring-teal' : 'ring-forest/10'}`}
              >
                <div className="relative aspect-[1.6] overflow-hidden bg-leaf/10">
                  <div className="absolute inset-0 scale-105 overflow-hidden">
                    <Image
                      src="/weekly-produce.webp"
                      alt=""
                      width={1536}
                      height={864}
                      className={`absolute h-auto w-[400%] max-w-none ${position.startsWith('bottom') ? 'translate-y-[11%]' : '-translate-y-[11%]'} ${position}`}
                    />
                  </div>
                  {amount > 0 && (
                    <span className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-teal text-white ring-2 ring-white">
                      <Icon name="check" size={16} />
                    </span>
                  )}
                </div>
                <div className="flex flex-col items-start gap-1 p-2.5 sm:p-4">
                  <h3 className="font-editorial text-xl font-semibold tracking-tight lg:text-2xl">
                    {name}
                  </h3>
                  {!amount ? (
                    <button
                      className={`${linkStyle} gap-1`}
                      aria-label={`Add ${weight(step)} of ${name}`}
                      onClick={() => adjust(name, step)}
                    >
                      <Icon name="plus" size={16} /> {weight(step)}
                    </button>
                  ) : (
                    <div className="flex w-full items-center justify-between rounded-full bg-teal text-white">
                      <button
                        className="grid size-11 place-items-center"
                        aria-label={`Decrease ${name}`}
                        onClick={() => adjust(name, -step)}
                      >
                        <Icon name="minus" size={15} />
                      </button>
                      <span className="text-xs font-bold whitespace-nowrap tabular-nums">
                        {weight(amount)}
                      </span>
                      <button
                        className="grid size-11 place-items-center"
                        aria-label={`Increase ${name}`}
                        onClick={() => adjust(name, step)}
                      >
                        <Icon name="plus" size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-forest p-4 text-cream sm:px-6">
          <div className="flex items-center gap-3">
            <Icon name="basket" size={26} />
            <div>
              <p aria-live="polite" className="font-bold">
                {selected.length
                  ? `${selected.length} ${selected.length === 1 ? 'item' : 'items'} · ${weight(total)}`
                  : 'Your weekly list'}
              </p>
              <p className="text-sm text-cream/80">Check nearby availability from your list.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {selected.length > 0 && (
              <button
                className="min-h-11 text-sm font-bold hover:underline"
                onClick={() => setAmounts({})}
              >
                Clear picks
              </button>
            )}
            <button
              className="inline-flex min-h-12 items-center gap-2 rounded-full bg-cream px-5 text-sm font-bold text-forest hover:bg-white"
              onClick={() =>
                selected.length
                  ? onAdd(
                      selected.map(({ name }) => ({
                        name,
                        amount: weight(amounts[name]),
                        done: false,
                      })),
                    )
                  : openList()
              }
            >
              {selected.length ? 'Add to my list' : 'View my list'} <Icon name="arrow" size={18} />
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}
