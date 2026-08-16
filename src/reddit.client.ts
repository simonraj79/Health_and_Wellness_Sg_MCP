import axios, { AxiosInstance } from 'axios';
import { RateLimiter } from './rate-limiter.js';

// API Base URLs for Reddit
const TOKEN_URL = 'https://www.reddit.com/api/v1/access_token';
const OAUTH_API_BASE = 'https://oauth.reddit.com';
const PUBLIC_API_BASE = 'https://www.reddit.com';

// Reddit's documented budget is 100 QPM per OAuth client. Unauthenticated
// traffic has no published budget and is throttled aggressively, so we crawl.
const AUTHENTICATED_RPM = 60;
const ANONYMOUS_RPM = 10;

export type RedditClientConfig = {
  clientId?: string;
  clientSecret?: string;
  username?: string;
  password?: string;
  userAgent: string;
  requestsPerMinute?: number;
};

export type QueryParams = Record<
  string,
  string | number | boolean | undefined | null
>;

export class RedditClient {
  readonly authenticated: boolean;
  private readonly http: AxiosInstance;
  private readonly limiter: RateLimiter;
  private token: { value: string; expiresAt: number } | null = null;

  constructor(private readonly config: RedditClientConfig) {
    this.authenticated = Boolean(config.clientId && config.clientSecret);
    this.limiter = new RateLimiter(
      config.requestsPerMinute ??
        (this.authenticated ? AUTHENTICATED_RPM : ANONYMOUS_RPM)
    );
    this.http = axios.create({
      timeout: 20_000,
      headers: { 'User-Agent': config.userAgent },
    });
  }

  async get<T>(path: string, params: QueryParams = {}): Promise<T> {
    await this.limiter.waitIfNeeded();

    // raw_json=1 stops Reddit HTML-escaping &, < and > inside comment bodies.
    const query: Record<string, string> = { raw_json: '1' };
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        query[key] = String(value);
      }
    }

    const headers: Record<string, string> = {
      'User-Agent': this.config.userAgent,
    };
    let url: string;

    if (this.authenticated) {
      headers.Authorization = `bearer ${await this.accessToken()}`;
      url = `${OAUTH_API_BASE}${path}`;
    } else {
      url = `${PUBLIC_API_BASE}${path}.json`;
    }

    try {
      const response = await this.http.get<T>(url, { params: query, headers });
      this.limiter.observeHeaders(
        response.headers as unknown as Record<string, unknown>
      );
      return response.data;
    } catch (error) {
      throw this.describe(error, path);
    }
  }

  private async accessToken(): Promise<string> {
    // Refresh a minute early so a token never expires mid-flight.
    if (this.token && Date.now() < this.token.expiresAt - 60_000) {
      return this.token.value;
    }

    const { clientId, clientSecret, username, password } = this.config;
    const body = new URLSearchParams(
      username && password
        ? { grant_type: 'password', username, password }
        : { grant_type: 'client_credentials' }
    );

    try {
      const response = await this.http.post<{
        access_token: string;
        expires_in: number;
      }>(TOKEN_URL, body.toString(), {
        auth: { username: clientId ?? '', password: clientSecret ?? '' },
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': this.config.userAgent,
        },
      });

      if (!response.data?.access_token) {
        throw new Error('Reddit returned no access token');
      }

      this.token = {
        value: response.data.access_token,
        expiresAt: Date.now() + (response.data.expires_in ?? 3600) * 1000,
      };
      return this.token.value;
    } catch (error) {
      this.token = null;
      throw new Error(
        `Reddit OAuth failed: ${error instanceof Error ? error.message : 'Unknown error'}. ` +
          'Check redditClientId/redditClientSecret, and that the app type at ' +
          'https://www.reddit.com/prefs/apps matches the grant you configured.'
      );
    }
  }

  private describe(error: unknown, path: string): Error {
    if (!axios.isAxiosError(error)) {
      return error instanceof Error ? error : new Error('Unknown error');
    }

    const status = error.response?.status;
    const suffix = this.authenticated
      ? ''
      : ' Supply redditClientId/redditClientSecret - Reddit throttles and ' +
        'blocks unauthenticated traffic, especially from cloud IPs.';

    switch (status) {
      case 401:
        return new Error(
          `Reddit rejected the credentials for ${path} (401).${suffix}`
        );
      case 403:
        return new Error(
          `Reddit denied access to ${path} (403). The subreddit may be ` +
            `private, quarantined, or gated.${suffix}`
        );
      case 404:
        return new Error(`Reddit has nothing at ${path} (404).`);
      case 429:
        return new Error(
          `Reddit rate limit exceeded on ${path} (429). Lower ` +
            'requestsPerMinute or narrow the request.'
        );
      default:
        return new Error(
          `Reddit request to ${path} failed${status ? ` (${status})` : ''}: ` +
            `${error.message}${suffix}`
        );
    }
  }
}
