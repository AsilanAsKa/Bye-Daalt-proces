import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  Min,
} from 'class-validator';

export const COMPARE_MIN = 2;
export const COMPARE_MAX = 4;

export class CompareListingsQueryDto {
  /** 2–4 different listing ids. */
  @ApiProperty({
    type: [Number],
    description: 'Comma-separated, 2–4 unique ids, e.g. 1,2,3',
  })
  @Transform(({ value }: { value: unknown }) => toIntArray(value))
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @ArrayMinSize(COMPARE_MIN)
  @ArrayMaxSize(COMPARE_MAX)
  @ArrayUnique()
  ids!: number[];
}

/** `?ids=1,2` or `?ids=1&ids=2` → [1, 2]. */
function toIntArray(value: unknown): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  const parts = Array.isArray(value) ? (value as unknown[]) : [value];
  return parts
    .flatMap((v) => (typeof v === 'string' ? v.split(',') : [v]))
    .map(toIntOrKeep);
}

/** Digits become a number; anything else stays as is, so IsInt reports it. */
function toIntOrKeep(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  return /^\d+$/.test(text) ? Number(text) : value;
}
