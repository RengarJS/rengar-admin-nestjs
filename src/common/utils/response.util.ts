export interface ApiResponse<T = unknown> {
  code: string;
  message: string;
  data: T | null;
}

export class ResponseUtil {
  static readonly SUCCESS_CODE = '000000';
  static readonly SUCCESS_MESSAGE = 'success';
  static readonly FAIL_CODE = '-1';
  static readonly UNAUTH_CODE = '401';

  static success<T>(data: T | null = null): ApiResponse<T> {
    return {
      code: ResponseUtil.SUCCESS_CODE,
      message: ResponseUtil.SUCCESS_MESSAGE,
      data,
    };
  }

  static fail(message = 'fail'): ApiResponse<null> {
    return {
      code: ResponseUtil.FAIL_CODE,
      message,
      data: null,
    };
  }

  static unauth(message = 'unauthorized'): ApiResponse<null> {
    return {
      code: ResponseUtil.UNAUTH_CODE,
      message,
      data: null,
    };
  }
}
