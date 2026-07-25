import { CallHandler, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { firstValueFrom, of } from 'rxjs';
import { ResponseInterceptor } from './response.interceptor';
import { RESPONSE_MESSAGE } from '../decorators/response-message.decorator';

describe('ResponseInterceptor', () => {
  const buildContext = (statusCode = 200): ExecutionContext =>
    ({
      switchToHttp: () => ({ getResponse: () => ({ statusCode }) }),
      getHandler: () => () => undefined,
      getClass: () => class {},
    }) as unknown as ExecutionContext;

  const handlerReturning = (value: unknown): CallHandler =>
    ({ handle: () => of(value) }) as CallHandler;

  const intercept = async (
    metadata: string | undefined,
    payload: unknown,
    statusCode = 200,
  ) => {
    const getAllAndOverride = jest.fn().mockReturnValue(metadata);
    const interceptor = new ResponseInterceptor({
      getAllAndOverride,
    } as unknown as Reflector);

    const result = await firstValueFrom(
      interceptor.intercept(
        buildContext(statusCode),
        handlerReturning(payload),
      ),
    );

    return { result, getAllAndOverride };
  };

  it('uses the message declared by @ResponseMessage', async () => {
    const { result, getAllAndOverride } = await intercept('OTP sent.', null);

    expect(result.message).toBe('OTP sent.');
    expect(getAllAndOverride).toHaveBeenCalledWith(
      RESPONSE_MESSAGE,
      expect.any(Array),
    );
  });

  it('falls back to a generic message when the route declares none', async () => {
    const { result } = await intercept(undefined, { id: 1 });

    expect(result.message).toBe('Request successful');
    expect(result.data).toEqual({ id: 1 });
  });

  it('reports the response status and success flag', async () => {
    const { result } = await intercept(undefined, 'payload', 201);

    expect(result.statusCode).toBe(201);
    expect(result.status).toBe('success');
    expect(result.data).toBe('payload');
  });
});
