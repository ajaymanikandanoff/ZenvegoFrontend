'use client'
import { useState } from 'react'
import { fieldStyle, solid, light, Icon } from './market-ui'
import { card, heading, label } from './operations'
import { useDeviceLocation } from './customer-tools'
import type { Point } from '@/lib/local-market'
export function SellingPoint() {
  const [point, setPoint] = useState<Point>(),
    [summary, setSummary] = useState(''),
    [error, setError] = useState('')
  const { locate, geoNotice, locating } = useDeviceLocation()
  return (
    <form
      className={`${card} space-y-4`}
      onChange={() => setSummary('')}
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        if (String(f.get('open')) >= String(f.get('close')) || !f.getAll('day').length) {
          setError('Choose at least one day and a closing time after opening.')
          return
        }
        setError('')
        setSummary(
          `${f.get('name')} · ${f.get('pin')} · ${f.getAll('day').join(', ')} · ${f.get('open')}–${f.get('close')} IST`,
        )
      }}
    >
      <h2 className={heading}>Selling point</h2>
      <p className="text-sm">
        Set your pickup location and hours for this visit. Published listings keep their own pickup
        details.
      </p>
      <label className={label}>
        Garden or shop name
        <input required maxLength={80} name="name" className={fieldStyle} />
      </label>
      <label className={label}>
        Street, locality, city & state
        <input required minLength={8} name="address" className={fieldStyle} />
      </label>
      <label className={label}>
        Pickup PIN
        <input
          required
          pattern="[1-9][0-9]{5}"
          name="pin"
          inputMode="numeric"
          className={fieldStyle}
        />
      </label>
      <button type="button" className={light} disabled={locating} onClick={() => locate(setPoint)}>
        <Icon name="pin" size={16} />
        Use pickup GPS
      </button>
      <p className="text-sm">{geoNotice || (point && `${point.lat}, ${point.lng}`)}</p>
      <fieldset>
        <legend className="text-sm font-bold">Open days</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <label key={d} className="cursor-pointer">
              <input
                type="checkbox"
                name="day"
                defaultChecked={d !== 'Sun'}
                className="peer sr-only"
                value={d}
              />
              <span className="grid size-11 place-items-center rounded-full border border-teal/20 text-xs font-bold peer-checked:bg-teal peer-checked:text-white peer-focus-visible:ring-2">
                {d}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <label className={label}>
          Opens (IST)
          <input required name="open" type="time" defaultValue="07:00" className={fieldStyle} />
        </label>
        <label className={label}>
          Closes (IST)
          <input required name="close" type="time" defaultValue="18:00" className={fieldStyle} />
        </label>
      </div>
      <button className={solid}>Apply for this visit</button>
      <p role="status" className="text-sm font-bold wrap-anywhere text-teal">
        {error || (summary && `Applied: ${summary}`)}
      </p>
    </form>
  )
}
