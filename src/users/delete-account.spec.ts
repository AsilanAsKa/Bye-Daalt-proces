import * as bcrypt from 'bcryptjs';
import { UserAccessService } from '../access/user-access.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { PrismaService } from '../prisma/prisma.service';
import { ReviewsService } from '../reviews/reviews.service';
import { UsersService } from './users.service';

async function setup() {
  const passwordHash = await bcrypt.hash('Secret123', 4);
  const prisma = {
    user: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({ passwordHash }),
      delete: jest.fn(),
    },
    listingPhoto: {
      findMany: jest.fn().mockResolvedValue([{ cloudinaryPublicId: 'p1' }]),
    },
    conversation: { deleteMany: jest.fn() },
    rentalRequest: { deleteMany: jest.fn() },
    review: { deleteMany: jest.fn() },
    listing: { deleteMany: jest.fn() },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const cloudinary = { remove: jest.fn() };
  const access = { invalidate: jest.fn() };
  const service = new UsersService(
    prisma as unknown as PrismaService,
    cloudinary as unknown as CloudinaryService,
    {} as ReviewsService,
    access as unknown as UserAccessService,
  );
  return { service, prisma, cloudinary, access };
}

describe('UsersService.deleteAccount', () => {
  const user = { id: 9n, role: 'USER' as const };

  it('deletes everything in one transaction, then the photos', async () => {
    const { service, prisma, cloudinary, access } = await setup();
    await service.deleteAccount(user, 'Secret123');
    const [ops] = prisma.$transaction.mock.calls[0] as [unknown[]];
    expect(ops).toHaveLength(5);
    expect(prisma.user.delete).toHaveBeenCalledWith({ where: { id: 9n } });
    expect(access.invalidate).toHaveBeenCalledWith(9n);
    expect(cloudinary.remove).toHaveBeenCalledWith(['p1']);
  });

  it('needs the right password', async () => {
    const { service, prisma } = await setup();
    await expect(service.deleteAccount(user, 'wrong')).rejects.toThrow(
      'Current password is incorrect',
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuses admins', async () => {
    const { service } = await setup();
    await expect(
      service.deleteAccount({ id: 1n, role: 'ADMIN' }, 'Secret123'),
    ).rejects.toThrow('Administrators cannot delete their account');
  });
});
