import { SetMetadata } from '@nestjs/common';

export const SKIP_API_CHECK_KEY = 'skipApiCheck';
export const SkipApiCheck = () => SetMetadata(SKIP_API_CHECK_KEY, true);
