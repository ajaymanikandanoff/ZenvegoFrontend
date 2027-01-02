import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding Zenvego Tracking Module database...');

  const partners = [
    {
      id: 'partner-arjun-01',
      name: 'Arjun Nair',
      phone: '+919845011223',
      vehicleType: 'E_BIKE',
      vehicleNumber: 'KA-01-EV-4021',
      isOnline: true,
      lastLat: 12.9719,
      lastLng: 77.6412,
    },
    {
      id: 'partner-meera-02',
      name: 'Meera Reddy',
      phone: '+919845044556',
      vehicleType: 'SCOOTER',
      vehicleNumber: 'KA-03-HB-7810',
      isOnline: true,
      lastLat: 12.9352,
      lastLng: 77.6245,
    },
    {
      id: 'partner-karthik-03',
      name: 'Karthik Gowda',
      phone: '+919845077889',
      vehicleType: 'E_BIKE',
      vehicleNumber: 'KA-05-EV-1192',
      isOnline: false,
      lastLat: 12.9121,
      lastLng: 77.6446,
    },
  ];

  for (const p of partners) {
    await prisma.deliveryPartner.upsert({
      where: { id: p.id },
      update: {
        name: p.name,
        vehicleType: p.vehicleType,
        vehicleNumber: p.vehicleNumber,
      },
      create: p,
    });
  }

  const orders = [
    {
      id: 'order-zvg-1001',
      orderNumber: 'ZVG-1001',
      customerId: 'customer-ananya-01',
      customerName: 'Ananya Rao',
      growerName: 'Green Terrace Growers (Indiranagar)',
      partnerId: 'partner-arjun-01',
      status: 'PENDING',
      itemsSummary: 'Heirloom Tomatoes 1kg, Fresh Mint, Hydroponic Lettuce',
      pickupAddress: '100 Feet Road, Indiranagar, Bengaluru',
      pickupLat: 12.9784,
      pickupLng: 77.6408,
      dropoffAddress: 'Ulsoor Lake View Apartments, Halasuru, Bengaluru',
      dropoffLat: 12.9817,
      dropoffLng: 77.6194,
    },
    {
      id: 'order-zvg-1002',
      orderNumber: 'ZVG-1002',
      customerId: 'customer-rohan-02',
      customerName: 'Rohan Kulkarni',
      growerName: 'Koramangala Roof Farm',
      partnerId: 'partner-meera-02',
      status: 'PENDING',
      itemsSummary: 'Baby Spinach 500g, Organic Carrots 1kg, Coriander Bunch',
      pickupAddress: '4th Block, Koramangala, Bengaluru',
      pickupLat: 12.9345,
      pickupLng: 77.6265,
      dropoffAddress: 'BTM 2nd Stage, Near Mico Layout, Bengaluru',
      dropoffLat: 12.9166,
      dropoffLng: 77.6101,
    },
    {
      id: 'order-zvg-1003',
      orderNumber: 'ZVG-1003',
      customerId: 'customer-priya-03',
      customerName: 'Priya Menon',
      growerName: 'HSR Microgreens Collective',
      partnerId: null,
      status: 'PENDING',
      itemsSummary: 'Sunflower Microgreens, Sweet Basil, Cherry Tomatoes',
      pickupAddress: 'Sector 2, HSR Layout, Bengaluru',
      pickupLat: 12.9121,
      pickupLng: 77.6446,
      dropoffAddress: 'Jayanagar 4th Block, Bengaluru',
      dropoffLat: 12.9255,
      dropoffLng: 77.5938,
    },
  ];

  for (const o of orders) {
    await prisma.order.upsert({
      where: { id: o.id },
      update: {
        itemsSummary: o.itemsSummary,
        pickupAddress: o.pickupAddress,
        dropoffAddress: o.dropoffAddress,
      },
      create: o,
    });
  }

  console.log('✅ Seeded 3 delivery partners and 3 hyperlocal Zenvego orders:');
  console.log('   Partners: partner-arjun-01, partner-meera-02, partner-karthik-03');
  console.log('   Orders:   order-zvg-1001, order-zvg-1002, order-zvg-1003');
}

main()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
