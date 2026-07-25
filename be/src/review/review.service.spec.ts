import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ReviewService } from './review.service';
import { Review } from './entities/review.entity';
import { Category } from '../category/entities/category.entity';
import { User } from '../user/entities/user.entity';
import { CreateReviewDto } from './dto/create-review.dto';

/** Only the id is read by the service under test. */
const author = { id: 1 } as User;

const mockQueryBuilder = {
  leftJoinAndSelect: jest.fn().mockReturnThis(),
  leftJoin: jest.fn().mockReturnThis(),
  addSelect: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  orderBy: jest.fn().mockReturnThis(),
  getMany: jest.fn(),
  getOne: jest.fn(),
};
const mockReviewRepo = {
  createQueryBuilder: jest.fn(() => mockQueryBuilder),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
};
const mockCategoryRepo = { findOneBy: jest.fn() };

describe('ReviewService', () => {
  let service: ReviewService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReviewService,
        { provide: getRepositoryToken(Review), useValue: mockReviewRepo },
        { provide: getRepositoryToken(Category), useValue: mockCategoryRepo },
      ],
    }).compile();
    service = module.get<ReviewService>(ReviewService);
  });

  afterEach(() => jest.clearAllMocks());

  it('findAll orders newest (DESC) and skips filter by default', async () => {
    mockQueryBuilder.getMany.mockResolvedValue([]);
    await service.findAll({ sort: 'newest' });
    expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith(
      'review.createdAt',
      'DESC',
    );
    expect(mockQueryBuilder.where).not.toHaveBeenCalled();
  });

  it('findAll filters by category when categoryId given', async () => {
    mockQueryBuilder.getMany.mockResolvedValue([]);
    await service.findAll({ categoryId: 2, sort: 'newest' });
    expect(mockQueryBuilder.where).toHaveBeenCalledWith(
      'category.id = :categoryId',
      {
        categoryId: 2,
      },
    );
  });

  it('findAll orders ASC when sort=oldest', async () => {
    mockQueryBuilder.getMany.mockResolvedValue([]);
    await service.findAll({ sort: 'oldest' });
    expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith(
      'review.createdAt',
      'ASC',
    );
  });

  it('findOne throws NotFound when missing', async () => {
    mockQueryBuilder.getOne.mockResolvedValue(null);
    await expect(service.findOne(99)).rejects.toThrow(NotFoundException);
  });

  it('create throws BadRequest when category does not exist', async () => {
    mockCategoryRepo.findOneBy.mockResolvedValue(null);
    await expect(
      service.create({ categoryId: 5 } as CreateReviewDto, author),
    ).rejects.toThrow(BadRequestException);
  });

  it('create saves the review with author + category', async () => {
    const category = { id: 2, name: 'Keyboard' };
    const user = author;
    mockCategoryRepo.findOneBy.mockResolvedValue(category);
    mockReviewRepo.create.mockImplementation((d) => d);
    mockReviewRepo.save.mockImplementation((d) =>
      Promise.resolve({ id: 10, ...d }),
    );
    const dto = {
      title: 'T',
      content: 'C',
      rating: 5,
      productName: 'P',
      categoryId: 2,
      purchaseDate: '01/01/2024',
      vendor: 'V',
    };
    const result = await service.create(dto as CreateReviewDto, user);
    expect(mockReviewRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ user, category, title: 'T' }),
    );
    expect(result).toEqual(expect.objectContaining({ id: 10 }));
  });
});
