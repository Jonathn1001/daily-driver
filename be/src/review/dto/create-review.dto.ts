import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateReviewDto {
  @IsNotEmpty()
  @IsString()
  @MaxLength(200)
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
  @MaxLength(150)
  productName: string;

  @Type(() => Number)
  @IsInt()
  categoryId: number;

  @IsNotEmpty()
  @IsString()
  @MaxLength(20)
  purchaseDate: string;

  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  vendor: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  price?: string;
}
