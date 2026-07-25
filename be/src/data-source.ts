import 'dotenv/config';
import { DataSource } from 'typeorm';
import { User } from './user/entities/user.entity';
import { Category } from './category/entities/category.entity';
import { Review } from './review/entities/review.entity';
import { Comment } from './review/entities/comment.entity';
import { toBool } from './config/env.util';

/**
 * DataSource for the TypeORM CLI only — the running app builds its own through
 * `TypeOrmModule.forRootAsync` in `AppModule`. Keep the entity list and the SSL
 * rules here in step with that factory, or generated migrations will diff
 * against the wrong schema.
 */
export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: toBool(process.env.DB_SSL, false) ? { rejectUnauthorized: true } : false,
  entities: [User, Category, Review, Comment],
  // __dirname is src/ under ts-node and dist/ in a built image, so the same
  // DataSource serves `migration:generate` locally and `migration:run` in a
  // container.
  migrations: [__dirname + '/migrations/*{.ts,.js}'],
});
