import { Test, TestingModule } from '@nestjs/testing';
import { CategoryService } from './category.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Category } from './entities/category.entity';

const mockRepo = {
  find: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
};

describe('CategoryService', () => {
  let service: CategoryService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CategoryService,
        { provide: getRepositoryToken(Category), useValue: mockRepo },
      ],
    }).compile();
    service = module.get<CategoryService>(CategoryService);
  });

  afterEach(() => jest.clearAllMocks());

  it('boots without the table, so the API can start before migrations run', async () => {
    mockRepo.find.mockRejectedValue(
      Object.assign(new Error('relation "categories" does not exist'), {
        code: '42P01',
      }),
    );

    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('still fails on a database error that is not a missing table', async () => {
    mockRepo.find.mockRejectedValue(
      Object.assign(new Error('connection reset'), { code: '08006' }),
    );

    await expect(service.onModuleInit()).rejects.toThrow('connection reset');
  });

  it('findAll returns all categories', async () => {
    const cats = [{ id: 1, name: 'Monitor', slug: 'monitor' }];
    mockRepo.find.mockResolvedValue(cats);
    expect(await service.findAll()).toEqual(cats);
    expect(mockRepo.find).toHaveBeenCalledTimes(1);
  });

  it('seed skips if categories already exist', async () => {
    mockRepo.find.mockResolvedValue([{ id: 1 }]);
    await service.onModuleInit();
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('seed inserts defaults when table is empty', async () => {
    mockRepo.find.mockResolvedValue([]);
    mockRepo.create.mockImplementation((d) => d);
    mockRepo.save.mockResolvedValue([]);
    await service.onModuleInit();
    expect(mockRepo.save).toHaveBeenCalledTimes(1);
    expect(mockRepo.save).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Monitor', slug: 'monitor' }),
        expect.objectContaining({ name: 'Keyboard', slug: 'keyboard' }),
      ]),
    );
  });
});
