import {
  ArgumentsHost,
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

describe('HttpExceptionFilter', () => {
  const filter = new HttpExceptionFilter();
  let json: jest.Mock;
  let status: jest.Mock;
  let host: ArgumentsHost;

  beforeEach(() => {
    json = jest.fn();
    status = jest.fn().mockReturnValue({ json });
    host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
        getRequest: () => ({ url: '/reviews/9' }),
      }),
    } as unknown as ArgumentsHost;
  });

  const body = () => json.mock.calls[0][0] as Record<string, unknown>;

  it('renders the error envelope with the request path', () => {
    filter.catch(new NotFoundException('Review not found.'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(body()).toMatchObject({
      statusCode: 404,
      status: 'error',
      message: 'Review not found.',
      data: null,
      path: '/reviews/9',
    });
    expect(typeof body().timestamp).toBe('string');
  });

  it('joins the array of messages a ValidationPipe produces', () => {
    filter.catch(
      new BadRequestException(['title must be a string', 'rating is required']),
      host,
    );

    expect(body().message).toBe('title must be a string, rating is required');
  });

  it('passes through a string response body', () => {
    filter.catch(new UnauthorizedException(), host);

    expect(status).toHaveBeenCalledWith(401);
    expect(body().message).toBe('Unauthorized');
  });
});
