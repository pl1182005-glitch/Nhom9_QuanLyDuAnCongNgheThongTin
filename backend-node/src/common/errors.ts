import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';

export abstract class ServiceException extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly title: string,
    public readonly errorCode: string,
    message: string,
    public readonly errors?: Record<string, string[]>,
  ) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class ValidationServiceException extends ServiceException {
  constructor(errors: Record<string, string[]>) {
    super(
      HttpStatus.BAD_REQUEST,
      'Dữ liệu đầu vào không hợp lệ',
      'VALIDATION_ERROR',
      'Một hoặc nhiều trường thông tin không đạt yêu cầu kiểm tra.',
      errors,
    );
  }
}

export class UnauthorizedException extends ServiceException {
  constructor(errorCode: string, message: string) {
    super(HttpStatus.UNAUTHORIZED, 'Xác thực không thành công', errorCode, message);
  }
}

export class ForbiddenException extends ServiceException {
  constructor(message = 'Bạn không có quyền truy cập tài nguyên này.', errorCode = 'FORBIDDEN') {
    super(HttpStatus.FORBIDDEN, 'Không có quyền truy cập', errorCode, message);
  }
}

export class NotFoundException extends ServiceException {
  constructor(entityName: string, key: string) {
    super(
      HttpStatus.NOT_FOUND,
      'Không tìm thấy tài nguyên',
      'RESOURCE_NOT_FOUND',
      `Không tìm thấy ${entityName} với mã '${key}'.`,
    );
  }
}

export class ConflictException extends ServiceException {
  constructor(errorCode: string, message: string) {
    super(HttpStatus.CONFLICT, 'Xung đột dữ liệu', errorCode, message);
  }
}

export class BusinessRuleException extends ServiceException {
  constructor(errorCode: string, message: string) {
    super(HttpStatus.UNPROCESSABLE_ENTITY, 'Vi phạm quy tắc nghiệp vụ', errorCode, message);
  }
}

export class ConcurrencyConflictException extends ServiceException {
  constructor() {
    super(
      HttpStatus.CONFLICT,
      'Xung đột cập nhật đồng thời',
      'CONCURRENCY_CONFLICT',
      'Dữ liệu vừa được cập nhật bởi thao tác khác. Vui lòng tải lại và thử lại.',
    );
  }
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
}

export function createPagedResult<T>(
  items: T[],
  page: number,
  pageSize: number,
  totalCount: number,
): PagedResult<T> {
  const totalPages = pageSize <= 0 ? 0 : Math.ceil(totalCount / pageSize);
  return {
    items,
    page,
    pageSize,
    totalCount,
    totalPages,
    hasPreviousPage: page > 1,
    hasNextPage: page < totalPages,
  };
}

export function buildProblemDetails(
  status: number,
  title: string,
  errorCode: string,
  detail: string,
  instance: string,
  correlationId: string,
  errors?: Record<string, string[]>,
) {
  const body: Record<string, unknown> = {
    type: `https://auto360.local/errors/${errorCode.toLowerCase().replace(/_/g, '-')}`,
    title,
    status,
    detail,
    instance,
    errorCode,
    correlationId,
  };
  if (errors) {
    body.errors = errors;
  }
  return body;
}

@Catch()
export class GlobalProblemDetailsFilter implements ExceptionFilter {
  constructor(private readonly isDevelopment: boolean) {}

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { correlationId?: string }>();
    const correlationId = req.correlationId || 'unknown';
    const instance = req.path || req.originalUrl || '/';

    if (exception instanceof ServiceException) {
      res
        .status(exception.statusCode)
        .contentType('application/problem+json')
        .json(
          buildProblemDetails(
            exception.statusCode,
            exception.title,
            exception.errorCode,
            exception.message,
            instance,
            correlationId,
            exception.errors,
          ),
        );
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const resp = exception.getResponse();
      const rawMsg =
        typeof resp === 'string'
          ? resp
          : typeof (resp as Record<string, unknown>)?.message === 'string'
            ? String((resp as Record<string, unknown>).message)
            : exception.message;
      const errorCode =
        status === 401
          ? 'UNAUTHORIZED'
          : status === 403
            ? 'FORBIDDEN'
            : status === 404
              ? 'RESOURCE_NOT_FOUND'
              : status === 400
                ? 'BAD_REQUEST'
                : 'HTTP_ERROR';
      res
        .status(status)
        .contentType('application/problem+json')
        .json(buildProblemDetails(status, exception.name, errorCode, rawMsg, instance, correlationId));
      return;
    }

    const err = exception instanceof Error ? exception : new Error(String(exception));
    console.error(`[AUTO360][ERR] ${req.method} ${instance} (${correlationId}):`, err.stack || err.message);

    res
      .status(HttpStatus.INTERNAL_SERVER_ERROR)
      .contentType('application/problem+json')
      .json(
        buildProblemDetails(
          HttpStatus.INTERNAL_SERVER_ERROR,
          'Lỗi hệ thống nội bộ',
          'INTERNAL_SERVER_ERROR',
          this.isDevelopment ? err.message : 'Đã xảy ra lỗi ngoài ý muốn.',
          instance,
          correlationId,
        ),
      );
  }
}
