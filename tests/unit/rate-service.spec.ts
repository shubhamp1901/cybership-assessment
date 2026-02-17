import { RateService } from '@/services/rate-service';
import { RateFetcher } from '@/domain/rate-fetcher.interface';
import { Carrier } from '@/domain/carrier.interface';
import { RateRequest, RateResponse } from '@/domain/types';

class MockCarrier implements RateFetcher, Carrier {
  constructor(
    public name: string,
    private shouldFail = false,
    private price = 10
  ) {}

  async getRates(_request: RateRequest): Promise<RateResponse> {
    if (this.shouldFail) {
      throw new Error('Simulated failure');
    }
    return {
      quotes: [
        {
          carrier: this.name,
          serviceName: 'Standard',
          serviceCode: 'STD',
          totalPrice: this.price,
          currency: 'USD',
        },
      ],
    };
  }
}

describe('RateService', () => {
  const mockRequest = {} as RateRequest;

  test('should aggregate rates from multiple fetchers', async () => {
    const carrier1 = new MockCarrier('Carrier A', false, 10);
    const carrier2 = new MockCarrier('Carrier B', false, 20);

    const service = new RateService([carrier1, carrier2]);
    const response = await service.getRates(mockRequest);

    expect(response.quotes).toHaveLength(2);
    expect(response.quotes.find((q) => q.carrier === 'Carrier A')).toBeDefined();
    expect(response.quotes.find((q) => q.carrier === 'Carrier B')).toBeDefined();
  });

  test('should handle partial failures gracefully', async () => {
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const carrier1 = new MockCarrier('Carrier A', false, 10);
    const carrier2 = new MockCarrier('Carrier B', true);

    const service = new RateService([carrier1, carrier2]);
    const response = await service.getRates(mockRequest);

    expect(response.quotes).toHaveLength(1);
    expect(response.quotes[0].carrier).toBe('Carrier A');

    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
