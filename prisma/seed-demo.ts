// Demo data for local development and the frontend: 2 users, 14 ACTIVE listings
// (RENT + SALE, several districts, real Ulaanbaatar coordinates), one RENTED
// listing with an APPROVED request, and one review.
// Needs the lookups from `npm run db:seed` first.
// Safe to run again: the demo users' old data is removed and recreated.
// Run: npm run db:seed:demo
import {
  ListingStatus,
  ListingType,
  Prisma,
  PrismaClient,
  PropertyType,
  RequestStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const OWNER_EMAIL = 'demo.owner@example.com';
const RENTER_EMAIL = 'demo.renter@example.com';
const PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'Demo12345';
const BCRYPT_ROUNDS = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

const PHOTO = (id: string) =>
  `https://images.unsplash.com/photo-${id}?fm=jpg&q=70&w=1200&fit=crop`;
const INTERIOR = [
  '1522708323590-d24dbb6b0267',
  '1502672260266-1c1ef2d93688',
  '1583847268964-b28dc8f51f92',
  '1560448204-e02f11c3d0e2',
  '1586023492125-27b2c045efd7',
  '1484154218962-a197022b5858',
  '1512918728675-ed5a9ecdebfd',
];
const EXTERIOR = [
  '1545324418-cc1a3fa10c00',
  '1624204386084-dd8c05e32226',
  '1579632652768-6cb9dcf85912',
  '1592276040264-e10344a6a10e',
  '1571236673892-13d222da2019',
];
const OFFICE = ['1613575831056-0acd5da8f085', '1564078516393-cf04bd966897'];

interface DemoListing {
  district: string;
  type: ListingType;
  property: PropertyType;
  title: string;
  price: number;
  area: number;
  rooms?: number;
  floor?: number;
  totalFloors?: number;
  yearBuilt?: number;
  khoroo: string;
  address: string;
  lat: number;
  lng: number;
  amenities: string[];
  photos: string[];
  status?: ListingStatus;
}

const LISTINGS: DemoListing[] = [
  // ---------------------------------------------------------------- RENT
  {
    district: 'Сүхбаатар',
    type: ListingType.RENT,
    property: PropertyType.APARTMENT,
    title: 'Төв талбайн ойролцоо 2 өрөө байр',
    price: 2_200_000,
    area: 62,
    rooms: 2,
    floor: 7,
    totalFloors: 12,
    yearBuilt: 2016,
    khoroo: '1-р хороо',
    address: 'Сөүлийн гудамж',
    lat: 47.9142,
    lng: 106.9183,
    amenities: ['ELEVATOR', 'FURNISHED', 'WIFI', 'CENTRAL_HEATING'],
    photos: [INTERIOR[0], INTERIOR[5], INTERIOR[6]],
  },
  {
    district: 'Хан-Уул',
    type: ListingType.RENT,
    property: PropertyType.APARTMENT,
    title: 'Зайсанд шинэ 3 өрөө байр',
    price: 3_500_000,
    area: 98,
    rooms: 3,
    floor: 11,
    totalFloors: 16,
    yearBuilt: 2021,
    khoroo: '11-р хороо',
    address: 'Зайсангийн гудамж',
    lat: 47.8872,
    lng: 106.9168,
    amenities: ['PARKING', 'ELEVATOR', 'FURNISHED', 'SECURITY', 'CCTV'],
    photos: [INTERIOR[1], INTERIOR[4], EXTERIOR[0]],
  },
  {
    district: 'Баянзүрх',
    type: ListingType.RENT,
    property: PropertyType.APARTMENT,
    title: '13-р хороололд 1 өрөө байр',
    price: 1_200_000,
    area: 38,
    rooms: 1,
    floor: 3,
    totalFloors: 5,
    yearBuilt: 1985,
    khoroo: '8-р хороо',
    address: '13-р хороолол',
    lat: 47.9205,
    lng: 106.9632,
    amenities: ['CENTRAL_HEATING', 'REFRIGERATOR'],
    photos: [INTERIOR[2], INTERIOR[6]],
  },
  {
    district: 'Баянгол',
    type: ListingType.RENT,
    property: PropertyType.APARTMENT,
    title: '3, 4-р хороололд 2 өрөө тавилгатай байр',
    price: 1_600_000,
    area: 48,
    rooms: 2,
    floor: 4,
    totalFloors: 9,
    yearBuilt: 2008,
    khoroo: '2-р хороо',
    address: 'Энхтайваны өргөн чөлөө',
    lat: 47.9176,
    lng: 106.8712,
    amenities: ['FURNISHED', 'WASHING_MACHINE', 'BALCONY'],
    photos: [INTERIOR[3], INTERIOR[5]],
  },
  {
    district: 'Чингэлтэй',
    type: ListingType.RENT,
    property: PropertyType.OFFICE,
    title: 'Төвд 80 м² оффисын талбай',
    price: 4_000_000,
    area: 80,
    floor: 5,
    totalFloors: 10,
    yearBuilt: 2012,
    khoroo: '4-р хороо',
    address: 'Бага тойруу',
    lat: 47.9235,
    lng: 106.9105,
    amenities: ['PARKING', 'ELEVATOR', 'WIFI', 'AIR_CONDITIONER'],
    photos: [OFFICE[0], OFFICE[1]],
  },
  {
    district: 'Сонгинохайрхан',
    type: ListingType.RENT,
    property: PropertyType.HOUSE,
    title: 'Хашаатай 4 өрөө байшин',
    price: 1_800_000,
    area: 110,
    rooms: 4,
    yearBuilt: 2015,
    khoroo: '20-р хороо',
    address: 'Толгойт',
    lat: 47.9158,
    lng: 106.8335,
    amenities: ['PARKING', 'PETS_ALLOWED'],
    photos: [EXTERIOR[1], INTERIOR[4]],
  },
  {
    district: 'Хан-Уул',
    type: ListingType.RENT,
    property: PropertyType.APARTMENT,
    title: 'Яармагт 2 өрөө шинэ байр',
    price: 1_500_000,
    area: 56,
    rooms: 2,
    floor: 6,
    totalFloors: 14,
    yearBuilt: 2020,
    khoroo: '17-р хороо',
    address: 'Яармаг',
    lat: 47.8645,
    lng: 106.8418,
    amenities: ['ELEVATOR', 'PLAYGROUND', 'CENTRAL_HEATING'],
    photos: [INTERIOR[1], INTERIOR[2]],
  },
  // ---------------------------------------------------------------- SALE
  {
    district: 'Сүхбаатар',
    type: ListingType.SALE,
    property: PropertyType.APARTMENT,
    title: 'Төвд 3 өрөө байр худалдана',
    price: 420_000_000,
    area: 92,
    rooms: 3,
    floor: 9,
    totalFloors: 15,
    yearBuilt: 2018,
    khoroo: '8-р хороо',
    address: 'Их тойруу',
    lat: 47.9212,
    lng: 106.9251,
    amenities: ['PARKING', 'ELEVATOR', 'SECURITY'],
    photos: [EXTERIOR[2], INTERIOR[0], INTERIOR[5]],
  },
  {
    district: 'Хан-Уул',
    type: ListingType.SALE,
    property: PropertyType.APARTMENT,
    title: 'Зайсанд 4 өрөө пентхаус',
    price: 980_000_000,
    area: 168,
    rooms: 4,
    floor: 18,
    totalFloors: 18,
    yearBuilt: 2022,
    khoroo: '11-р хороо',
    address: 'Зайсан толгой',
    lat: 47.8851,
    lng: 106.9224,
    amenities: ['PARKING', 'ELEVATOR', 'BALCONY', 'SECURITY', 'CCTV'],
    photos: [EXTERIOR[3], INTERIOR[4], INTERIOR[1]],
  },
  {
    district: 'Баянзүрх',
    type: ListingType.SALE,
    property: PropertyType.APARTMENT,
    title: 'Нарны замд 2 өрөө байр',
    price: 235_000_000,
    area: 58,
    rooms: 2,
    floor: 5,
    totalFloors: 12,
    yearBuilt: 2014,
    khoroo: '2-р хороо',
    address: 'Нарны зам',
    lat: 47.9101,
    lng: 106.9468,
    amenities: ['ELEVATOR', 'CENTRAL_HEATING'],
    photos: [INTERIOR[3], EXTERIOR[0]],
  },
  {
    district: 'Баянгол',
    type: ListingType.SALE,
    property: PropertyType.APARTMENT,
    title: '10-р хороололд 3 өрөө байр',
    price: 260_000_000,
    area: 74,
    rooms: 3,
    floor: 2,
    totalFloors: 5,
    yearBuilt: 1990,
    khoroo: '10-р хороо',
    address: '10-р хороолол',
    lat: 47.9126,
    lng: 106.8861,
    amenities: ['BALCONY', 'CENTRAL_HEATING'],
    photos: [INTERIOR[6], INTERIOR[2]],
  },
  {
    district: 'Чингэлтэй',
    type: ListingType.SALE,
    property: PropertyType.COMMERCIAL,
    title: 'Нэгдүгээр давхарт худалдааны талбай',
    price: 450_000_000,
    area: 120,
    floor: 1,
    totalFloors: 9,
    yearBuilt: 2010,
    khoroo: '3-р хороо',
    address: 'Чингисийн өргөн чөлөө',
    lat: 47.9281,
    lng: 106.9139,
    amenities: ['PARKING', 'CCTV'],
    photos: [OFFICE[1], EXTERIOR[4]],
  },
  {
    district: 'Сонгинохайрхан',
    type: ListingType.SALE,
    property: PropertyType.HOUSE,
    title: '0.07 га газартай 5 өрөө байшин',
    price: 310_000_000,
    area: 150,
    rooms: 5,
    yearBuilt: 2017,
    khoroo: '25-р хороо',
    address: 'Баянхошуу',
    lat: 47.9452,
    lng: 106.8387,
    amenities: ['PARKING', 'PETS_ALLOWED'],
    photos: [EXTERIOR[4], INTERIOR[3]],
  },
  {
    district: 'Налайх',
    type: ListingType.SALE,
    property: PropertyType.LAND,
    title: 'Налайхад 0.1 га газар',
    price: 45_000_000,
    area: 1000,
    khoroo: '4-р хороо',
    address: 'Налайх',
    lat: 47.7705,
    lng: 107.2562,
    amenities: [],
    photos: [EXTERIOR[1]],
  },
  // ------------------------------------------- RENTED (has the APPROVED request)
  {
    district: 'Баянзүрх',
    type: ListingType.RENT,
    property: PropertyType.APARTMENT,
    title: 'Сансарт 2 өрөө байр',
    price: 1_900_000,
    area: 60,
    rooms: 2,
    floor: 8,
    totalFloors: 12,
    yearBuilt: 2013,
    khoroo: '15-р хороо',
    address: 'Сансар',
    lat: 47.9224,
    lng: 106.9418,
    amenities: ['ELEVATOR', 'FURNISHED', 'WIFI'],
    photos: [INTERIOR[0], INTERIOR[2]],
    status: ListingStatus.RENTED,
  },
];

async function upsertUser(email: string, fullName: string, phone: string) {
  const passwordHash = await bcrypt.hash(PASSWORD, BCRYPT_ROUNDS);
  return prisma.user.upsert({
    where: { email },
    update: { fullName, phone, passwordHash },
    create: { email, fullName, phone, passwordHash },
  });
}

/** Removes everything the demo users created, so the seed can be re-run. */
async function clearDemoData(userIds: bigint[]) {
  await prisma.review.deleteMany({
    where: {
      OR: [{ authorId: { in: userIds } }, { targetUserId: { in: userIds } }],
    },
  });
  await prisma.message.deleteMany({ where: { senderId: { in: userIds } } });
  await prisma.conversation.deleteMany({
    where: {
      OR: [{ ownerId: { in: userIds } }, { clientId: { in: userIds } }],
    },
  });
  await prisma.rentalRequest.deleteMany({
    where: { renterId: { in: userIds } },
  });
  await prisma.listing.deleteMany({ where: { ownerId: { in: userIds } } });
  await prisma.notification.deleteMany({ where: { userId: { in: userIds } } });
}

function listingData(
  l: DemoListing,
  ownerId: bigint,
  districtId: number,
  amenityIds: Map<string, number>,
  index: number,
): Prisma.ListingCreateInput {
  const isRent = l.type === ListingType.RENT;
  const publishedAt = new Date(Date.now() - (index + 1) * DAY_MS);
  return {
    owner: { connect: { id: ownerId } },
    district: { connect: { id: districtId } },
    listingType: l.type,
    propertyType: l.property,
    status: l.status ?? ListingStatus.ACTIVE,
    title: l.title,
    description: `${l.title}. ${l.address}, ${l.district} дүүрэг. Үзэх цагаа утсаар тохирно уу.`,
    monthlyRent: isRent ? BigInt(l.price) : null,
    deposit: isRent ? BigInt(l.price) : null,
    minMonths: isRent ? 6 : null,
    utilitiesIncluded: isRent && index % 2 === 0,
    salePrice: isRent ? null : BigInt(l.price),
    priceNegotiable: !isRent && index % 2 === 1,
    availableFrom: isRent ? new Date(Date.now() + 7 * DAY_MS) : null,
    areaM2: l.area,
    rooms: l.rooms ?? null,
    bathrooms: l.rooms ? 1 : null,
    floor: l.floor ?? null,
    totalFloors: l.totalFloors ?? null,
    yearBuilt: l.yearBuilt ?? null,
    khoroo: l.khoroo,
    address: l.address,
    latitude: l.lat,
    longitude: l.lng,
    viewCount: 10 + index * 7,
    publishedAt,
    photos: {
      create: l.photos.map((id, sortOrder) => ({
        url: PHOTO(id),
        cloudinaryPublicId: `demo/${id}`,
        sortOrder,
      })),
    },
    amenities: {
      create: l.amenities
        .filter((code) => amenityIds.has(code))
        .map((code) => ({
          amenity: { connect: { id: amenityIds.get(code)! } },
        })),
    },
  };
}

async function main() {
  const districts = await prisma.district.findMany();
  if (!districts.length) {
    throw new Error('No districts found. Run `npm run db:seed` first.');
  }
  const districtIds = new Map(districts.map((d) => [d.name, d.id]));
  const amenities = await prisma.amenity.findMany();
  const amenityIds = new Map(amenities.map((a) => [a.code, a.id]));

  const owner = await upsertUser(
    OWNER_EMAIL,
    'Бат-Эрдэнэ Түрээслүүлэгч',
    '99112233',
  );
  const renter = await upsertUser(RENTER_EMAIL, 'Сараа Түрээслэгч', '88112233');
  await clearDemoData([owner.id, renter.id]);

  const created = [];
  for (const [i, l] of LISTINGS.entries()) {
    const districtId = districtIds.get(l.district);
    if (!districtId) throw new Error(`Unknown district: ${l.district}`);
    created.push(
      await prisma.listing.create({
        data: listingData(l, owner.id, districtId, amenityIds, i),
      }),
    );
  }

  const rented = created.find((l) => l.status === ListingStatus.RENTED)!;
  const request = await prisma.rentalRequest.create({
    data: {
      listingId: rented.id,
      renterId: renter.id,
      startDate: new Date(Date.now() - 30 * DAY_MS),
      months: 12,
      note: 'Сайн байна уу, 12 сараар түрээслэх сонирхолтой байна.',
      status: RequestStatus.APPROVED,
      respondedAt: new Date(Date.now() - 35 * DAY_MS),
    },
  });
  await prisma.review.create({
    data: {
      rentalRequestId: request.id,
      authorId: renter.id,
      targetUserId: owner.id,
      rating: 5,
      comment: 'Байр зарын дагуу, эзэн нь найрсаг, хариу хурдан өгдөг.',
    },
  });

  const active = created.filter((l) => l.status === ListingStatus.ACTIVE);
  console.log(
    `Demo: ${active.length} ACTIVE + 1 RENTED listings, 1 APPROVED request, 1 review.\n` +
      `Users: ${OWNER_EMAIL}, ${RENTER_EMAIL} (password from SEED_DEMO_PASSWORD or the default).`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
