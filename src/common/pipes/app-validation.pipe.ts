import {
  type ArgumentMetadata,
  BadRequestException,
  Injectable,
  StandardSchemaValidationPipe,
} from '@nestjs/common';

function snakeToCamel(key: string): string {
  return key.replace(/_([a-z])/g, (_match, char: string) => char.toUpperCase());
}

function normalizeObjectKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeObjectKeys(item));
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    const input = value as Record<string, unknown>;
    const normalized: Record<string, unknown> = {};
    // Preserve explicit camelCase keys over snake_case equivalents
    for (const [key, val] of Object.entries(input)) {
      const camelKey = snakeToCamel(key);
      if (camelKey === key || !(camelKey in input)) {
        normalized[camelKey] = normalizeObjectKeys(val);
      }
    }
    return normalized;
  }
  return value;
}

@Injectable()
export class AppValidationPipe extends StandardSchemaValidationPipe {
  override async transform<T = any>(
    value: T,
    metadata: ArgumentMetadata,
  ): Promise<T> {
    const prepared =
      metadata.type === 'body' && value !== undefined && value !== null
        ? (normalizeObjectKeys(value) as T)
        : value;

    try {
      return await super.transform(prepared, metadata);
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw new BadRequestException('请求参数验证失败');
      }
      throw error;
    }
  }
}
