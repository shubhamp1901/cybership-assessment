import { RateFetcher } from '@/domain/rate-fetcher.interface';
import { Carrier } from '@/domain/carrier.interface';
import { RateRequest, RateResponse } from '@/domain/types';

export class RateService {
  private fetchers: (RateFetcher & Carrier)[];

  constructor(fetchers: (RateFetcher & Carrier)[]) {
    this.fetchers = fetchers;
  }

  async getRates(request: RateRequest): Promise<RateResponse> {
    const quotePromises = this.fetchers.map(async (fetcher) => {
      try {
        const response = await fetcher.getRates(request);
        return response.quotes;
      } catch (error) {
        console.error(`Failed to fetch rates from ${fetcher.name}:`, error);
        return [];
      }
    });

    const results = await Promise.all(quotePromises);
    const flattenedQuotes = results.flat();

    return {
      quotes: flattenedQuotes,
    };
  }
}
