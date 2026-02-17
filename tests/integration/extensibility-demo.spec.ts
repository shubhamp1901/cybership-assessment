import { RateService } from '@/services/rate-service';
import { UpsCarrier } from '@/integrations/ups/ups-carrier';
import { RateFetcher } from '@/domain/rate-fetcher.interface';
import { Carrier } from '@/domain/carrier.interface';
import { RateRequest, RateResponse } from '@/domain/types';
import { config } from '@/infrastructure/config';
import nock from 'nock';

class MockCarrier implements RateFetcher, Carrier {
  constructor(public name: string, private price = 12) {}
  async getRates(_request: RateRequest): Promise<RateResponse> {
    return {
      quotes: [
        {
          carrier: this.name,
          serviceName: 'Mock Standard',
          serviceCode: 'MOCK',
          totalPrice: this.price,
          currency: 'USD',
        },
      ],
    };
  }
}

describe('Multi-Carrier Extensibility Demo', () => {
  const mockRequest = {
    origin: {
      companyName: 'Acme Warehouse Co.',
      addressLine1: '500 Industrial Blvd',
      city: 'Chicago',
      stateCode: 'IL',
      postalCode: '60601',
      countryCode: 'US',
    },
    destination: {
      companyName: 'Pacific Imports LLC',
      addressLine1: '200 Harbor Dr',
      city: 'Seattle',
      stateCode: 'WA',
      postalCode: '98101',
      countryCode: 'US',
    },
    packages: [{ weight: 10, weightUnit: 'LBS' as const, dimensionUnit: 'IN' as const }],
  } as RateRequest;

  test('should fetch rates from multiple carriers (UPS + mock) seamlessly', async () => {
    nock(config.UPS.BASE_URL)
      .post('/security/v1/oauth/token')
      .reply(200, { access_token: 'token', expires_in: '3600', status: 'approved' });

    nock(config.UPS.BASE_URL)
      .post('/rating/v1/shop')
      .reply(200, {
        RateResponse: {
          RatedShipment: {
            Service: { Code: '03' },
            TotalCharges: { MonetaryValue: '15.00', CurrencyCode: 'USD' },
          },
        },
      });

    const ups = new UpsCarrier();
    const mock = new MockCarrier('MockCarrier', 12);

    const service = new RateService([ups, mock]);

    const response = await service.getRates(mockRequest);

    const carriers = response.quotes.map((q) => q.carrier);
    expect(carriers).toContain('UPS');
    expect(carriers).toContain('MockCarrier');
    expect(response.quotes).toHaveLength(2);
  });
});
