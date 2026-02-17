# CyberShip Carrier Integration Service

A production-ready TypeScript service for integrating with shipping carriers (UPS, FedEx). Designed for extensibility, type safety, and maintainability.

## 🚀 Features

- **Rate Shopping**: Normalize rate requests and responses across carriers.
- **UPS Integration**: Full implementation of UPS Rating API with OAuth 2.0 authentication.
- **Extensible Architecture**: Easily plug in new carriers (e.g. FedEx) via the `Carrier` and `RateFetcher` interfaces.
- **Robust Error Handling**: Structured, typed errors (`CarrierError`) for better debugging and API responses.
- **Type Safety**: End-to-end TypeScript types and runtime validation with Zod.
- **Integration Tests**: Stubbed end-to-end tests validating the entire flow without live keys.

## 🛠️ Setup

1. **Install Dependencies**
   ```bash
   npm install
   ```

2. **Configuration**
   Copy `.env.example` to `.env` and fill in your values (or use the provided defaults for testing).
   ```bash
   cp .env.example .env
   ```

3. **Run Tests**
   ```bash
   npm test
   ```

## 🏗️ Architecture

### Domain Layer (`src/domain`)
Defines the core business entities (`RateRequest`, `RateResponse`, `Address`, `Package`) and the `Carrier` interface.
- **RateFetcher**: Interface for any entity capable of fetching rates (`getRates`). Decoupled from the base `Carrier` identity.

### Infrastructure Layer (`src/infrastructure`)
Handles cross-cutting concerns like configuration (`config.ts`) and HTTP communication (`http-client.ts`). The `HttpClient` wraps Axios and provides consistent error handling.

### Integration Layer (`src/integrations`)
Contains carrier-specific implementations.
- `ups/ups-carrier.ts`: Implements `Carrier` and `RateFetcher`. Maps domain models to UPS JSON payloads.
- `ups/ups-auth.ts`: Manages OAuth 2.0 token lifecycle (acquisition, caching, refresh).
- `fedex/fedex-carrier.ts`: Stub implementation; ready for a real FedEx API integration.

### Service Layer (`src/services`)
`RateService` acts as the main entry point, orchestrating calls to multiple `RateFetcher` implementations. This allows for flexible composition of services.

## 🔌 Extending the Service

### Adding a New Carrier (e.g. FedEx)
1. Create a new directory: `src/integrations/fedex`.
2. Create a carrier class that implements `RateFetcher` (and optionally `Carrier`).
   ```typescript
   export class FedExCarrier implements Carrier, RateFetcher {
     name = 'FedEx';
     async getRates(request: RateRequest): Promise<RateResponse> { ... }
   }
   ```
3. Instantiate it and inject it into `RateService`.
   ```typescript
   const rateService = new RateService([new UpsCarrier(), new FedExCarrier()]);
   ```

### Adding a New Operation (e.g. Tracking)
1. Define a new interface: `src/domain/tracking-fetcher.interface.ts`.
2. Implement it in the carrier class.
   ```typescript
   export class UpsCarrier implements Carrier, RateFetcher, TrackingFetcher { ... }
   ```
3. Create a `TrackingService` that consumes `TrackingFetcher[]`.

## 🧪 Testing

Integration tests use `nock` to stub UPS API responses, allowing us to verify:
- Correct request payload construction.
- Accurate response parsing and normalization.
- Authentication flow (token fetching and reuse).
- Error handling for network and API errors.

Run all tests with: `npm test`.

![Test Output](images/test-output.png)

## 🔮 Future Improvements

- **Distributed token cache**: Use Redis (or similar) for OAuth tokens so multiple instances don’t each hit the auth endpoint.
- **Resilience**: Retries with exponential backoff and optional circuit breakers when a carrier is repeatedly failing.
- **FedEx live API**: Replace the FedEx stub with a real FedEx Rate API integration; add more carriers (e.g. DHL) using the same `Carrier` / `RateFetcher` pattern.
- **Observability**: Structured logging with request IDs and metrics (e.g. latency per carrier, failure rates) for production.

---

# Codebase Walkthrough

Welcome to the **CyberShip Carrier Integration Service**! This guide helps you understand the codebase step by step, focusing on the core Rate Service logic.

## 1. High-Level Concepts

Before diving into the code, here are the main patterns used:

- **Interfaces**: An interface is a "contract". It defines *what* a class must do, not *how*. That lets us swap implementations (e.g. UPS vs FedEx) without changing the main code.
- **Dependency Injection**: Instead of `RateService` creating its own carrier connections (e.g. `new UpsCarrier()` inside the class), we "inject" them from the outside. That makes testing easy because we can inject mock carriers.
- **Asynchronous Programming (`async`/`await`)**: Fetching rates involves network requests. We use `async` and `await` so the program doesn’t block while waiting.

---

## 2. The Foundation: Types & Interfaces

We define what data looks like in the domain layer.

### `src/domain/types.ts`

```typescript
export const RateRequestSchema = z.object({
  origin: AddressSchema,
  destination: AddressSchema,
  packages: z.array(PackageSchema).min(1),
  serviceLevel: ServiceLevelSchema.optional(),
  pickupDate: z.date().optional(),
});
export type RateRequest = z.infer<typeof RateRequestSchema>;

export interface RateResponse {
  quotes: RateQuote[];
}
```

- **What it does**: Defines the shape of the data we send (`RateRequest`) and receive (`RateResponse`).
- **Why**: TypeScript prevents accessing non-existent properties. Zod validates data at runtime (e.g. ensuring `weight` is positive).

### `src/domain/rate-fetcher.interface.ts`

```typescript
export interface RateFetcher {
  getRates(request: RateRequest): Promise<RateResponse>;
}
```

- Defines the `RateFetcher` contract: any carrier must implement `getRates(request)` and return a `Promise<RateResponse>`.
- **Why**: `RateService` doesn’t need to know about "UPS" or "FedEx". It only needs "things that implement `RateFetcher`".

---

## 3. The Core Logic: `RateService`

The main orchestration lives in `src/services/rate-service.ts`.

### Constructor (Dependency Injection)

```typescript
private fetchers: (RateFetcher & Carrier)[];

constructor(fetchers: (RateFetcher & Carrier)[]) {
  this.fetchers = fetchers;
}
```

- `fetchers` holds the list of carriers. `(RateFetcher & Carrier)[]` means each item implements both: fetching rates and having a `name`.
- The constructor receives that list from the outside. This is **Dependency Injection**: the service is decoupled from concrete carrier implementations.

### The `getRates` Method

```typescript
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

  return { quotes: flattenedQuotes };
}
```

- **Parallel requests**: We `.map()` over every fetcher and start an `async` task for each. `await fetcher.getRates(request)` runs per fetcher; inside `.map()` this starts all requests in parallel.
- **Error handling**: We wrap each call in `try/catch`. If one carrier fails, we log and return `[]` for that fetcher instead of throwing. The service still returns quotes from carriers that succeeded.
- **Aggregation**: `Promise.all(quotePromises)` waits for all tasks, then `.flat()` turns the array of quote arrays into a single list of quotes.

---

## 4. The Tests: `rate-service.spec.ts`

Tests in `tests/unit/rate-service.spec.ts` verify behavior without calling real APIs.

### The Mock Object

```typescript
class MockCarrier implements RateFetcher, Carrier {
  constructor(public name: string, private shouldFail = false, private price = 10) {}

  async getRates(request: RateRequest): Promise<RateResponse> {
    if (this.shouldFail) {
      throw new Error('Simulated failure');
    }
    return {
      quotes: [{ carrier: this.name, serviceName: 'Standard', serviceCode: 'STD', totalPrice: this.price, currency: 'USD' }],
    };
  }
}
```

- A test-only class that implements the same interfaces as real carriers. We can set `shouldFail` or `price` to drive different scenarios.

### Test 1: Successful Aggregation

- We create two mock carriers (e.g. $10 and $20) and inject them into `RateService`.
- We call `service.getRates(mockRequest)` and assert we get two quotes, one from each carrier.

### Test 2: Partial Failure

- One mock carrier is configured to throw (`shouldFail: true`).
- We spy on `console.error` so the test output stays clean.
- We assert we get exactly one quote (from the successful carrier) and that `console.error` was called. Then we restore the spy.

This confirms the fail-safe behavior in `RateService`: one failing carrier does not break the whole response.
