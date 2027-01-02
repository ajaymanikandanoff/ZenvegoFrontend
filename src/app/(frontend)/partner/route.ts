import config from '@payload-config'
import { appAuth } from '@/lib/app-auth'
import { ensureSeeded } from '@/lib/db/bootstrap'
import { getPartnerState, upsertPartnerLocation } from '@/lib/db/delivery-db'
import {
  addressProofTypes,
  approximate,
  calculateAge,
  getDlExpiryStatus,
  isFutureDate,
  maskAadhaar,
  readPoint,
  textValue,
  validAadhaar,
  validDrivingLicence,
  validPostcode,
  vehicleRequiresLicence,
  vehicleTypes,
  type AddressProofType,
  type VehicleType,
} from '@/lib/local-market'
import type { User } from '@/payload-types'
import { getPayload, type Payload } from 'payload'

const response = (data: object, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

function serializePartner(user: User, deliveryState: Awaited<ReturnType<typeof getPartnerState>> | null) {
  const age = user.dateOfBirth ? calculateAge(user.dateOfBirth) : null
  const isDelivery = user.roles.includes('delivery')
  const needsDl = isDelivery && vehicleRequiresLicence(user.vehicleType ?? deliveryState?.vehicleType)
  const kycComplete = Boolean(
    user.dateOfBirth &&
      age !== null &&
      age >= 18 &&
      user.aadhaarNumber &&
      user.aadhaarPhone &&
      user.locationAddress &&
      user.addressProofType &&
      (!needsDl || (user.drivingLicenceNumber && user.drivingLicenceExpiry)),
  )

  return {
    id: String(user.id),
    name: user.name ?? '',
    email: user.email,
    phone: user.phone ?? '',
    businessName: user.businessName ?? '',
    vehicleType: user.vehicleType ?? deliveryState?.vehicleType ?? 'E_BIKE',
    vehicleNumber: user.vehicleNumber ?? '',
    locationAddress: user.locationAddress ?? deliveryState?.locationLabel ?? '',
    postcode: user.postcode ?? '',
    point: readPoint({ lat: user.latitude, lng: user.longitude }) ?? deliveryState?.point,
    locationEnabled: Boolean(user.locationEnabled || deliveryState?.locationEnabled),
    online: deliveryState?.online ?? true,
    operatingHours: user.operatingHours ?? '6:00 AM – 8:00 PM',
    harvestNotes: user.harvestNotes ?? '',
    dateOfBirth: user.dateOfBirth ?? '',
    age,
    aadhaarMasked: user.aadhaarNumber ? maskAadhaar(user.aadhaarNumber) : '',
    aadhaarPhone: user.aadhaarPhone ?? '',
    addressProofType: user.addressProofType ?? '',
    drivingLicenceNumber: user.drivingLicenceNumber ?? '',
    drivingLicenceExpiry: user.drivingLicenceExpiry ?? '',
    dlExpiryStatus: getDlExpiryStatus(user.drivingLicenceExpiry),
    aadhaarDocUrl: user.aadhaarDocUrl ?? '',
    addressProofDocUrl: user.addressProofDocUrl ?? '',
    drivingLicenceDocUrl: user.drivingLicenceDocUrl ?? '',
    kycStatus: user.kycStatus ?? 'pending',
    kycNotes: user.kycNotes ?? '',
    kycComplete,
  }
}

async function uploadKycDocument(
  payload: Payload,
  user: User,
  file: FormDataEntryValue | null,
  label: string,
): Promise<string | undefined> {
  if (!(file instanceof File) || file.size === 0) return undefined
  if (file.size > 5_000_000) {
    throw new Error(`${label} file must be under 5 MB.`)
  }
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
  if (!allowedTypes.includes(file.type)) {
    throw new Error(`${label} must be JPEG, PNG, WebP, or PDF.`)
  }
  const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }[file.type]
  const buffer = Buffer.from(await file.arrayBuffer())
  const uploaded = await payload.create({
    collection: 'media',
    data: { alt: `${user.email} - ${label}` },
    user,
    overrideAccess: false,
    context: { kycDoc: true },
    file: {
      data: buffer,
      mimetype: file.type,
      name: `kyc-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomUUID()}.${ext}`,
      size: buffer.length,
    },
  })
  return uploaded.url ?? ''
}

export async function GET() {
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user || (!user.roles.includes('grower') && !user.roles.includes('delivery'))) {
      return response({ error: 'Partner sign-in required.' }, 401)
    }
    const deliveryState = user.roles.includes('delivery') ? await getPartnerState(String(user.id)) : null
    return response(serializePartner(user, deliveryState))
  } catch {
    return response({ error: 'Couldn’t load your partner profile.' }, 503)
  }
}

export async function POST(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if (source && source !== 'same-origin') {
    return response({ error: 'Invalid request.' }, 403)
  }
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    if (!user || (!user.roles.includes('grower') && !user.roles.includes('delivery'))) {
      return response({ error: 'Partner sign-in required.' }, 401)
    }
    const payload = await getPayload({ config })
    const contentType = request.headers.get('content-type') ?? ''

    if (contentType.startsWith('multipart/form-data')) {
      const form = await request.formData()
      const name = textValue(form.get('name')) || user.name || ''
      const dateOfBirth = textValue(form.get('dateOfBirth')) || user.dateOfBirth || ''
      const aadhaarInput = textValue(form.get('aadhaarNumber'))
      const aadhaarCandidate = aadhaarInput || user.aadhaarNumber || ''
      const aadhaarNumber = validAadhaar(aadhaarCandidate) ? maskAadhaar(aadhaarCandidate) : ''
      const aadhaarPhone =
        textValue(form.get('aadhaarPhone')).replace(/[\s()-]/g, '') || user.aadhaarPhone || user.phone || ''
      const locationAddress = textValue(form.get('locationAddress')) || user.locationAddress || ''
      const postcode = textValue(form.get('postcode')) || user.postcode || ''
      const addressProofType =
        (addressProofTypes.find((t) => t === form.get('addressProofType')) as AddressProofType | undefined) ??
        user.addressProofType
      const drivingLicenceNumber =
        textValue(form.get('drivingLicenceNumber')).toUpperCase() || user.drivingLicenceNumber || ''
      const drivingLicenceExpiry = textValue(form.get('drivingLicenceExpiry')) || user.drivingLicenceExpiry || ''

      const age = calculateAge(dateOfBirth)
      if (age === null || age < 18) {
        return response(
          { error: 'You must be at least 18 years old to submit partner KYC verification.' },
          400,
        )
      }
      if (!validAadhaar(aadhaarNumber)) {
        return response({ error: 'Enter a valid 12-digit Aadhaar number.' }, 400)
      }
      if (!/^\+?\d{10,15}$/.test(aadhaarPhone)) {
        return response({ error: 'Enter a valid Aadhaar-linked phone number.' }, 400)
      }
      if (!locationAddress || !addressProofType) {
        return response({ error: 'Enter your full address and select your Address Proof type.' }, 400)
      }
      if (postcode && !validPostcode(postcode)) {
        return response({ error: 'Enter a valid 6-digit PIN code.' }, 400)
      }
      if (user.roles.includes('delivery') && vehicleRequiresLicence(user.vehicleType)) {
        if (!validDrivingLicence(drivingLicenceNumber) || !isFutureDate(drivingLicenceExpiry)) {
          return response(
            { error: 'Delivery partners must provide a valid, non-expired Driving Licence.' },
            400,
          )
        }
      }

      let aadhaarDocUrl: string | undefined
      let addressProofDocUrl: string | undefined
      let drivingLicenceDocUrl: string | undefined
      try {
        aadhaarDocUrl = await uploadKycDocument(payload, user, form.get('aadhaarDoc'), 'Aadhaar Card')
        addressProofDocUrl = await uploadKycDocument(payload, user, form.get('addressProofDoc'), 'Address Proof')
        drivingLicenceDocUrl = await uploadKycDocument(payload, user, form.get('drivingLicenceDoc'), 'Driving Licence')
      } catch (err) {
        return response({ error: err instanceof Error ? err.message : 'Document upload failed.' }, 400)
      }

      const updated = await payload.update({
        collection: 'users',
        id: user.id,
        user,
        overrideAccess: false,
        context: { partnerForm: true },
        data: {
          name,
          dateOfBirth,
          aadhaarNumber,
          aadhaarPhone,
          locationAddress,
          ...(postcode ? { postcode } : {}),
          addressProofType,
          ...(drivingLicenceNumber ? { drivingLicenceNumber } : {}),
          ...(drivingLicenceExpiry ? { drivingLicenceExpiry } : {}),
          ...(aadhaarDocUrl ? { aadhaarDocUrl } : {}),
          ...(addressProofDocUrl ? { addressProofDocUrl } : {}),
          ...(drivingLicenceDocUrl ? { drivingLicenceDocUrl } : {}),
        },
      })
      const deliveryState = user.roles.includes('delivery') ? await getPartnerState(String(user.id)) : null
      return response(serializePartner(updated, deliveryState))
    }

    if (!contentType.startsWith('application/json')) {
      return response({ error: 'Invalid request.' }, 403)
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!body) return response({ error: 'Invalid request.' }, 400)

    const name = textValue(body.name) || user.name || ''
    const phone = textValue(body.phone).replace(/[\s()-]/g, '') || user.phone || ''
    const businessName = textValue(body.businessName) || user.businessName || ''
    const locationAddress = textValue(body.locationAddress) || user.locationAddress || ''
    const postcode = textValue(body.postcode) || user.postcode || ''
    const vehicleNumber = textValue(body.vehicleNumber) || user.vehicleNumber || ''
    const operatingHours = textValue(body.operatingHours) || user.operatingHours || '6:00 AM – 8:00 PM'
    const harvestNotes = body.harvestNotes !== undefined ? textValue(body.harvestNotes) : user.harvestNotes || ''
    const vehicleType = (vehicleTypes.find((v) => v.value === body.vehicleType)?.value ??
      user.vehicleType ??
      'E_BIKE') as VehicleType
    const point = readPoint(body.point) ?? readPoint({ lat: user.latitude, lng: user.longitude })

    if (postcode && !validPostcode(postcode)) {
      return response({ error: 'Enter a valid 6-digit PIN code.' }, 400)
    }
    if (phone && !/^\+?\d{10,15}$/.test(phone)) {
      return response({ error: 'Enter a valid phone number.' }, 400)
    }

    const approx = point ? approximate(point) : undefined
    const locationEnabled = body.locationEnabled !== undefined ? Boolean(body.locationEnabled) : Boolean(approx)

    const updated = await payload.update({
      collection: 'users',
      id: user.id,
      user,
      overrideAccess: false,
      context: { partnerForm: true },
      data: {
        name,
        phone,
        businessName,
        vehicleType,
        vehicleNumber,
        locationAddress,
        operatingHours,
        harvestNotes,
        ...(postcode ? { postcode } : {}),
        ...(approx ? { latitude: approx.lat, longitude: approx.lng } : {}),
        locationEnabled,
      },
    })

    if (user.roles.includes('delivery')) {
      await upsertPartnerLocation({
        partnerId: String(user.id),
        partnerName: name || user.email,
        vehicleType,
        locationEnabled: locationEnabled && Boolean(approx),
        latitude: approx?.lat ?? null,
        longitude: approx?.lng ?? null,
        locationLabel: locationAddress || (postcode ? `PIN ${postcode}` : ''),
      })
    }

    const deliveryState = user.roles.includes('delivery') ? await getPartnerState(String(user.id)) : null
    return response(serializePartner(updated, deliveryState))
  } catch {
    return response({ error: 'Couldn’t save partner profile.' }, 503)
  }
}
