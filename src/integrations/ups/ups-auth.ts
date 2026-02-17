import { HttpClient } from '@/infrastructure/http-client';
import { config } from '@/infrastructure/config';
import { CarrierError } from '@/domain/types';

interface TokenResponse {
  access_token: string;
  expires_in: string;
  status: string;
}

export class UpsAuth {
  private token: string | null = null;
  private expiresAt = 0;
  private httpClient: HttpClient;

  constructor() {
    this.httpClient = new HttpClient(config.UPS.BASE_URL);
  }

  async getToken(): Promise<string> {
    if (this.token != null && Date.now() < this.expiresAt) {
      return this.token;
    }

    try {
      const payload = new URLSearchParams({
        grant_type: 'client_credentials',
      });

      const credentials = Buffer.from(
        `${config.UPS.CLIENT_ID}:${config.UPS.CLIENT_SECRET}`
      ).toString('base64');

      const response = await this.httpClient.post<TokenResponse>(
        '/security/v1/oauth/token',
        payload,
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: `Basic ${credentials}`,
          },
        }
      );

      this.token = response.access_token;
      const expiresInMs = parseInt(response.expires_in, 10) * 1000;
      this.expiresAt = Date.now() + expiresInMs - 60000;

      return this.token;
    } catch (error) {
      if (error instanceof CarrierError) {
        throw error;
      }
      throw new CarrierError('AUTH_FETCH_FAILED', 'Failed to fetch UPS auth token', true, error);
    }
  }
}
