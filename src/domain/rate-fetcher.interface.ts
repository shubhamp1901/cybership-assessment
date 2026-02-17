import { RateRequest, RateResponse } from './types';

export interface RateFetcher {
  getRates(request: RateRequest): Promise<RateResponse>;
}
