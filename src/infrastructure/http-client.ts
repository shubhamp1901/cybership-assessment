import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { CarrierError } from '@/domain/types';

export class HttpClient {
  private axiosInstance: AxiosInstance;

  constructor(baseURL: string, timeout = 10000) {
    this.axiosInstance = axios.create({
      baseURL,
      timeout,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.axiosInstance.interceptors.response.use(
      (response) => response,
      (error) => Promise.reject(this.handleError(error))
    );
  }

  async post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    const response: AxiosResponse<T> = await this.axiosInstance.post(url, data, config);
    return response.data;
  }

  async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response: AxiosResponse<T> = await this.axiosInstance.get(url, config);
    return response.data;
  }

  setAuthToken(token: string) {
    this.axiosInstance.defaults.headers.common['Authorization'] = `Bearer ${token}`;
  }

  private handleError(error: unknown): CarrierError {
    if (axios.isAxiosError(error)) {
      const status = error.response?.status;
      const data = error.response?.data as { response?: { errors?: { message?: string }[] } };
      const message =
        data?.response?.errors?.[0]?.message ?? (error.message as string);

      if (status === 401) {
        return new CarrierError('AUTH_FAILED', 'Authentication failed', true, error);
      }
      if (status === 429) {
        return new CarrierError('RATE_LIMIT', 'Too many requests', true, error);
      }
      if (status != null && status >= 500) {
        return new CarrierError('SERVER_ERROR', 'Upstream server error', true, error);
      }
      return new CarrierError('HTTP_ERROR', message, false, error);
    }
    return new CarrierError('UNKNOWN_ERROR', 'An unknown error occurred', false, error);
  }
}
