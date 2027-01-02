import config from '@payload-config'
import { appAuth } from '@/lib/app-auth'
import { ensureSeeded } from '@/lib/db/bootstrap'
import { upsertPartnerLocation } from '@/lib/db/delivery-db'
import {
  addressProofTypes,
  approximate,
  calculateAge,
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
import { getPayload, ValidationError } from 'payload'

const roleNames = ['customer', 'grower', 'delivery'] as const
const response = (body: object, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
const secureCookie = (request: Request) =>
  request.headers.get('x-forwarded-proto') === 'https' || request.url.startsWith('https://')

export async function GET() {
  try {
    await ensureSeeded()
    const user = await appAuth.currentUser()
    return response({
      roles: user ? roleNames.filter((role) => user.roles.includes(role)) : [],
      user: user
        ? {
            id: String(user.id),
            name: user.name ?? '',
            email: user.email,
            businessName: user.businessName ?? '',
            postcode: user.postcode ?? '',
            locationEnabled: Boolean(user.locationEnabled),
            kycStatus: user.kycStatus ?? 'pending',
          }
        : null,
    })
  } catch {
    return response({ error: 'Could not check your session.' }, 503)
  }
}

export async function POST(request: Request) {
  const source = request.headers.get('sec-fetch-site')
  if ((source && source !== 'same-origin') || !request.headers.get('content-type')?.startsWith('application/json')) {
    return response({ error: 'This request must come from Zenvego.' }, 403)
  }
  const body: unknown = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return response({ error: 'Invalid request.' }, 400)
  const data = body as Record<string, unknown>

  if (data.action === 'logout') {
    try {
      await appAuth.logout(secureCookie(request))
      return response({ roles: [], user: null })
    } catch {
      return response({ error: 'Could not sign out. Please try again.' }, 503)
    }
  }

  if (data.action !== 'login' && data.action !== 'signup') return response({ error: 'Invalid request.' }, 400)
  const role = roleNames.find((option) => option === data.role)
  if (!role) return response({ error: 'Choose a valid Zenvego portal.' }, 400)

  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : ''
  const password = typeof data.password === 'string' ? data.password : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || password.length > 128) {
    return response({ error: 'Enter a valid email address and password.' }, 400)
  }

  await ensureSeeded()

  if (data.action === 'signup') {
    if (password.length < 12) return response({ error: 'Choose a password with at least 12 characters.' }, 400)
    const name = textValue(data.name)
    const phone = textValue(data.phone).replace(/[\s()-]/g, '')
    const businessName = textValue(data.businessName)
    const locationAddress = textValue(data.locationAddress)
    const postcode = textValue(data.postcode)
    const point = readPoint(data.point)
    const vehicleType = vehicleTypes.find((v) => v.value === data.vehicleType)?.value as VehicleType | undefined
    const vehicleNumber = textValue(data.vehicleNumber)

    // Mandatory KYC fields for Home Grower & Delivery Partner (18+ age verification)
    const dateOfBirth = textValue(data.dateOfBirth)
    const aadhaarRaw = textValue(data.aadhaarNumber)
    const aadhaarPhone = textValue(data.aadhaarPhone).replace(/[\s()-]/g, '') || phone
    const addressProofType = addressProofTypes.find((t) => t === data.addressProofType) as AddressProofType | undefined
    const drivingLicenceNumber = textValue(data.drivingLicenceNumber).toUpperCase()
    const drivingLicenceExpiry = textValue(data.drivingLicenceExpiry)

    if ((role === 'grower' || role === 'delivery') && !name) {
      return response({ error: 'Enter your full legal name as per Aadhaar.' }, 400)
    }
    if ((role === 'grower' || role === 'delivery') && (!phone || !/^\+?\d{10,15}$/.test(phone))) {
      return response({ error: 'Enter a valid 10–15 digit phone number.' }, 400)
    }
    if (phone && !/^\+?\d{10,15}$/.test(phone)) {
      return response({ error: 'Enter a valid 10–15 digit phone number.' }, 400)
    }

    if (role === 'grower' || role === 'delivery') {
      const age = calculateAge(dateOfBirth)
      if (age === null) {
        return response({ error: 'Enter a valid Date of Birth to verify 18+ eligibility.' }, 400)
      }
      if (age < 18) {
        return response(
          {
            error:
              'Applicants under 18 years old cannot register as a Home Grower or Delivery Partner due to safety and legal compliance.',
          },
          403,
        )
      }
      if (!validAadhaar(aadhaarRaw)) {
        return response({ error: 'Enter a valid 12-digit Aadhaar Card number.' }, 400)
      }
      if (!/^\+?\d{10,15}$/.test(aadhaarPhone)) {
        return response({ error: 'Enter a valid Aadhaar-linked mobile number.' }, 400)
      }
      if (!locationAddress || locationAddress.length < 6) {
        return response({ error: 'Enter your full residential / pickup address.' }, 400)
      }
      if (!addressProofType) {
        return response({ error: 'Select your Address Proof type.' }, 400)
      }
    }

    if (role === 'grower') {
      if (!businessName || businessName.length > 100) {
        return response({ error: 'Enter your garden or selling point name.' }, 400)
      }
      if (!validPostcode(postcode)) {
        return response({ error: 'Enter a valid 6-digit pickup PIN code.' }, 400)
      }
    }

    if (role === 'delivery' && vehicleRequiresLicence(vehicleType)) {
      if (!validDrivingLicence(drivingLicenceNumber)) {
        return response({ error: 'Enter a valid Driving Licence number (e.g. KA01-20200048291).' }, 400)
      }
      if (!isFutureDate(drivingLicenceExpiry)) {
        return response({ error: 'Your Driving Licence expiry date must be valid and not expired.' }, 400)
      }
    }

    const approx = point ? approximate(point) : undefined
    // Persist only masked Aadhaar reference (XXXX-XXXX-NNNN) for UIDAI compliance
    const aadhaarNumber = validAadhaar(aadhaarRaw) ? maskAadhaar(aadhaarRaw) : undefined

    try {
      const payload = await getPayload({ config })
      const created = await payload.create({
        collection: 'users',
        data: {
          email,
          password,
          roles: [role],
          ...(name ? { name } : {}),
          ...(phone ? { phone } : {}),
          ...(role === 'grower' || role === 'delivery'
            ? {
                dateOfBirth,
                aadhaarNumber,
                aadhaarPhone,
                addressProofType,
                locationAddress,
                kycStatus: 'pending' as const,
              }
            : {}),
          ...(role === 'grower'
            ? {
                businessName,
                postcode,
                ...(approx ? { latitude: approx.lat, longitude: approx.lng, locationEnabled: true } : {}),
              }
            : {}),
          ...(role === 'delivery'
            ? {
                vehicleType: vehicleType ?? 'E_BIKE',
                ...(vehicleNumber ? { vehicleNumber } : {}),
                drivingLicenceNumber,
                drivingLicenceExpiry,
                ...(validPostcode(postcode) ? { postcode } : {}),
                ...(approx ? { latitude: approx.lat, longitude: approx.lng, locationEnabled: true } : {}),
              }
            : {}),
        },
        overrideAccess: false,
        context: { selfSignup: true, customerSignup: role === 'customer' },
      })

      if (role === 'delivery') {
        await upsertPartnerLocation({
          partnerId: String(created.id),
          partnerName: name || email,
          vehicleType: vehicleType ?? 'E_BIKE',
          online: true,
          locationEnabled: Boolean(approx),
          latitude: approx?.lat ?? null,
          longitude: approx?.lng ?? null,
          locationLabel: locationAddress || (postcode ? `PIN ${postcode}` : ''),
        })
      }
    } catch (error) {
      return error instanceof ValidationError
        ? response({ error: 'Could not create this account. If you already have one, sign in instead.' }, 400)
        : response({ error: 'Account creation is temporarily unavailable. Please try again.' }, 503)
    }
  }

  try {
    const { token, user, exp } = await appAuth.login(email, password)
    if (!token || !user) return response({ error: 'That email or password didn’t work.' }, 401)
    const roles = roleNames.filter((option) => user.roles.includes(option))
    if (!roles.includes(role)) {
      return response({ error: 'This account doesn’t have access to this portal.' }, 403)
    }
    await appAuth.storeSession(token, exp, secureCookie(request))
    return response({
      roles,
      user: {
        id: String(user.id),
        name: user.name ?? '',
        email: user.email,
        businessName: user.businessName ?? '',
        postcode: user.postcode ?? '',
        locationEnabled: Boolean(user.locationEnabled),
        kycStatus: user.kycStatus ?? 'pending',
      },
    })
  } catch {
    return response(
      {
        error:
          data.action === 'signup'
            ? 'Account created. Please sign in with your email and password.'
            : 'Could not sign in. Check your email and password or try again later.',
      },
      401,
    )
  }
}
