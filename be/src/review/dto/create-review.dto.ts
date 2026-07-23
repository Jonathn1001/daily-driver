import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateReviewDto {
  @IsNotEmpty()
  @IsString()
  title: string;

  @IsNotEmpty()
  @IsString()
  content: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsNotEmpty()
  @IsString()
  productName: string;

  @Type(() => Number)
  @IsInt()
  categoryId: number;

  @IsNotEmpty()
  @IsString()
  purchaseDate: string;

  @IsNotEmpty()
  @IsString()
  vendor: string;

  @IsOptional()
  @IsString()
  price?: string;
}
