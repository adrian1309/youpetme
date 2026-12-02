import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';

/**
 * Liveness probe for the hosting platform's deploy healthcheck (SCRUM-57). Public, outside the
 * rate limit, and deliberately does not check the database: it only says the process is up.
 */
@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Liveness probe: the API process is up' })
  @ApiOkResponse({
    description: 'The API is running',
    schema: {
      type: 'object',
      required: ['status'],
      properties: { status: { type: 'string', example: 'ok' } },
    },
  })
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
