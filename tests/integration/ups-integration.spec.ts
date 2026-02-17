import nock from 'nock';
import { UpsCarrier } from '@/integrations/ups/ups-carrier';
import { RateRequest, CarrierError } from '@/domain/types';
import { config } from '@/infrastructure/config';

describe('UPS Carrier Integration', () => {
  let carrier: UpsCarrier;
  const baseUrl = config.UPS.BASE_URL;

  beforeEach(() => {
    nock.cleanAll();
    carrier = new UpsCarrier();
  });

  const mockAddress = {
    companyName: 'Test Inc',
    addressLine1: '123 Test St',
    city: 'Test City',
    stateCode: 'TS',
    postalCode: '12345',
    countryCode: 'US',
  };

  const mockPackages = [
    {
      weight: 10,
      weightUnit: 'LBS' as const,
      length: 10,
      width: 10,
      height: 10,
      dimensionUnit: 'IN' as const,
    },
  ];

  const mockRateRequest: RateRequest = {
    origin: mockAddress,
    destination: mockAddress,
    packages: mockPackages,
  };

  test('should authenticate and fetch rates successfully', async () => {
    nock(baseUrl)
      .post('/security/v1/oauth/token')
      .reply(200, {
        access_token: 'mock-access-token',
        expires_in: '3600',
        status: 'approved',
      });

    nock(baseUrl)
      .post('/rating/v1/shop', (body: { RateRequest?: { Shipment?: { Package?: { PackageWeight?: { Weight?: string } }[]; Shipper?: { Address?: { CountryCode?: string } } } } }) => {
        const shipment = body.RateRequest?.Shipment;
        return (
          shipment?.Shipper?.Address?.CountryCode === 'US' &&
          shipment?.Package?.[0]?.PackageWeight?.Weight === '10'
        );
      })
      .matchHeader('Authorization', 'Bearer mock-access-token')
      .reply(200, {
        RateResponse: {
          RatedShipment: [
            {
              Service: { Code: '03' },
              TotalCharges: { MonetaryValue: '15.50', CurrencyCode: 'USD' },
            },
          ],
        },
      });

    const response = await carrier.getRates(mockRateRequest);

    expect(response.quotes).toHaveLength(1);
    expect(response.quotes[0].totalPrice).toBe(15.5);
    expect(response.quotes[0].carrier).toBe('UPS');
    expect(response.quotes[0].serviceCode).toBe('03');
  });

  test('should reuse valid auth token', async () => {
    const authScope = nock(baseUrl)
      .post('/security/v1/oauth/token')
      .times(1)
      .reply(200, {
        access_token: 'mock-access-token',
        expires_in: '3600',
        status: 'approved',
      });

    nock(baseUrl)
      .post('/rating/v1/shop')
      .times(2)
      .reply(200, {
        RateResponse: {
          RatedShipment: [],
        },
      });

    await carrier.getRates(mockRateRequest);
    await carrier.getRates(mockRateRequest);

    expect(authScope.isDone()).toBe(true);
  });

  test('should handle authentication failure', async () => {
    nock(baseUrl)
      .post('/security/v1/oauth/token')
      .reply(401, { error: 'unauthorized' });

    await expect(carrier.getRates(mockRateRequest)).rejects.toThrow(/Authentication failed/);
  });

  test('should handle rate API failure', async () => {
    nock(baseUrl)
      .post('/security/v1/oauth/token')
      .reply(200, {
        access_token: 'mock-access-token',
        expires_in: '3600',
        status: 'approved',
      });

    nock(baseUrl)
      .post('/rating/v1/shop')
      .reply(500, { error: 'Internal Server Error' });

    await expect(carrier.getRates(mockRateRequest)).rejects.toThrow(CarrierError);
  });
});
