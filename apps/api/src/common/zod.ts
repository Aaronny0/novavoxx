import { ArgumentMetadata, Body, PipeTransform, Query, applyDecorators } from '@nestjs/common';
import { ApiBody } from '@nestjs/swagger';
import { z, ZodType } from 'zod';

export class ZodPipe<T extends ZodType> implements PipeTransform {
  constructor(private readonly schema: T) {}
  transform(value: unknown, _meta: ArgumentMetadata): z.infer<T> {
    return this.schema.parse(value ?? {});
  }
}

function jsonSchema(schema: ZodType): Record<string, unknown> {
  try {
    return z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as Record<string, unknown>;
  } catch {
    return { type: 'object' };
  }
}

/** Corps de requête validé par un schéma zod + documenté dans OpenAPI. */
export const ZBody = <T extends ZodType>(schema: T) => Body(new ZodPipe(schema));
export const ZQuery = <T extends ZodType>(schema: T) => Query(new ZodPipe(schema));
export const ApiZodBody = (schema: ZodType) => applyDecorators(ApiBody({ schema: jsonSchema(schema) as never }));
