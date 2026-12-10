import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { POWER_UP_TYPES } from '../powerups/power-up.registry';

export class CreateQuizDto {
  @IsString()
  @MinLength(1)
  @MaxLength(140)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}

export class UpdateQuizDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(140)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}

export class AnswerInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(400)
  content!: string;

  @IsBoolean()
  isCorrect!: boolean;
}

export class PowerUpAssignmentDto {
  @IsIn(POWER_UP_TYPES)
  type!: (typeof POWER_UP_TYPES)[number];

  @IsBoolean()
  enabled!: boolean;
}

export class QuestionInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  content!: string;

  @IsInt()
  @Min(5)
  @Max(180)
  duration!: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  explanation?: string;

  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => AnswerInputDto)
  answers!: AnswerInputDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PowerUpAssignmentDto)
  powerUps?: PowerUpAssignmentDto[];
}

export class ReorderDto {
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  questionIds!: string[];
}
