import { Carrier } from '@/domain/carrier.interface';
import { RateFetcher } from '@/domain/rate-fetcher.interface';
import {
  RateRequest,
  RateResponse,
  RateQuote,
  CarrierError,
  Address,
  Package,
} from '@/domain/types';
import { HttpClient } from '@/infrastructure/http-client';
import { config } from '@/infrastructure/config';
import { UpsAuth } from './ups-auth';

interface UpsRatedShipment {
  Service: { Code: string };
  TotalCharges: { MonetaryValue: string; CurrencyCode: string };
}

interface UpsRateResponse {
  RateResponse: {
    RatedShipment: UpsRatedShipment | UpsRatedShipment[];
  };
}

export class UpsCarrier implements Carrier, RateFetcher {
  name = 'UPS';
  private httpClient: HttpClient;
  private auth: UpsAuth;

  constructor() {
    this.httpClient = new HttpClient(config.UPS.BASE_URL);
    this.auth = new UpsAuth();
  }

  async getRates(request: RateRequest): Promise<RateResponse> {
    const token = await this.auth.getToken();
    const payload = this.mapRequest(request);

    try {
      const upsResponse = await this.httpClient.post<UpsRateResponse>(
        '/rating/v1/shop',
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            transId: crypto.randomUUID(),
            transactionSrc: 'CyberShip',
          },
        }
      );

      return this.mapResponse(upsResponse);
    } catch (error) {
      if (error instanceof CarrierError) throw error;
      throw new CarrierError('RATE_FETCH_FAILED', 'Failed to fetch rates from UPS', true, error);
    }
  }

  private mapRequest(request: RateRequest): Record<string, unknown> {
    return {
      RateRequest: {
        Request: {
          RequestOption: 'Shop',
          TransactionReference: {
            CustomerContext: 'RateRequest',
          },
        },
        Shipment: {
          Shipper: this.mapAddress(request.origin),
          ShipTo: this.mapAddress(request.destination),
          ShipFrom: this.mapAddress(request.origin),
          Package: request.packages.map((pkg) => this.mapPackage(pkg)),
        },
      },
    };
  }

  private mapAddress(address: Address): Record<string, unknown> {
    return {
      Name: address.companyName ?? address.attentionName ?? 'Shipper',
      Address: {
        AddressLine: [address.addressLine1, address.addressLine2].filter(Boolean),
        City: address.city,
        StateProvinceCode: address.stateCode,
        PostalCode: address.postalCode,
        CountryCode: address.countryCode,
      },
    };
  }

  private mapPackage(pkg: Package): Record<string, unknown> {
    return {
      Packaging: {
        Code: '02',
      },
      Dimensions: {
        UnitOfMeasurement: {
          Code: pkg.dimensionUnit ?? 'IN',
        },
        Length: pkg.length?.toString() ?? '10',
        Width: pkg.width?.toString() ?? '10',
        Height: pkg.height?.toString() ?? '10',
      },
      PackageWeight: {
        UnitOfMeasurement: {
          Code: pkg.weightUnit,
        },
        Weight: pkg.weight.toString(),
      },
    };
  }

  private mapResponse(response: UpsRateResponse): RateResponse {
    const rateResponse = response.RateResponse;
    const ratedShipments = Array.isArray(rateResponse.RatedShipment)
      ? rateResponse.RatedShipment
      : [rateResponse.RatedShipment];

    const quotes: RateQuote[] = ratedShipments.map((shipment) => ({
      carrier: this.name,
      serviceName: this.getServiceName(shipment.Service.Code),
      serviceCode: shipment.Service.Code,
      totalPrice: parseFloat(shipment.TotalCharges.MonetaryValue),
      currency: shipment.TotalCharges.CurrencyCode,
      deliveryDate: undefined,
    }));

    return { quotes };
  }

  private getServiceName(code: string): string {
    const services: Record<string, string> = {
      '03': 'UPS Ground',
      '01': 'UPS Next Day Air',
      '02': 'UPS 2nd Day Air',
      '11': 'UPS Standard',
    };
    return services[code] ?? `UPS Service ${code}`;
  }
}
