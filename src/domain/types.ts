import { z } from 'zod';

// --- Domain Models ---

export const AddressSchema = z.object({
  companyName: z.string().optional(),
  attentionName: z.string().optional(),
  addressLine1: z.string(),
  addressLine2: z.string().optional(),
  city: z.string(),
  stateCode: z.string(),
  postalCode: z.string(),
  countryCode: z.string().length(2),
});

export type Address = z.infer<typeof AddressSchema>;

export const PackageSchema = z.object({
  weight: z.number().positive(),
  weightUnit: z.enum(['LBS', 'KGS']),
  length: z.number().positive().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  dimensionUnit: z.enum(['IN', 'CM']).optional(),
});

export type Package = z.infer<typeof PackageSchema>;

export const ServiceLevelSchema = z.enum([
  'UPS_GROUND',
  'UPS_NEXT_DAY_AIR',
  'UPS_2ND_DAY_AIR',
]);

export type ServiceLevel = z.infer<typeof ServiceLevelSchema>;

export const RateRequestSchema = z.object({
  origin: AddressSchema,
  destination: AddressSchema,
  packages: z.array(PackageSchema).min(1),
  serviceLevel: ServiceLevelSchema.optional(),
  pickupDate: z.date().optional(),
});

export type RateRequest = z.infer<typeof RateRequestSchema>;

export interface RateQuote {
  carrier: string;
  serviceName: string;
  serviceCode: string;
  totalPrice: number;
  currency: string;
  deliveryDate?: Date;
}

export interface RateResponse {
  quotes: RateQuote[];
}

// --- Error Handling ---

export class CarrierError extends Error {
  constructor(
    public code: string,
    message: string,
    public retryable: boolean = false,
    public originalError?: unknown
  ) {
    super(message);
    this.name = 'CarrierError';
  }
}
