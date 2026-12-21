import type { Agent, BskyAgent } from '@atproto/api';
import type { BrowserOAuthClient } from '@atproto/oauth-client-browser';
import type { OAuthSession } from '@atproto/oauth-client';
import { hasOAuthCallback } from '$lib/oauthUi';
import { assertSkylogOAuthMetadata } from '$lib/oauthMetadata';
import { SKYLOG_SERVICE_AUTH_METHOD } from './serviceAuth';

let AgentClass: typeof Agent;
let BskyAgentClass: typeof BskyAgent;
let BrowserOAuthClientClass: typeof BrowserOAuthClient;

async function ensureAtprotoLoaded() {
  if (AgentClass && BskyAgentClass && BrowserOAuthClientClass) return;
  const [api, oauth] = await Promise.all([
    import('@atproto/api'),
    import('@atproto/oauth-client-browser')
  ]);
  AgentClass = api.Agent;
  BskyAgentClass = api.BskyAgent;
  BrowserOAuthClientClass = oauth.BrowserOAuthClient;
}

const SESSION_STORAGE_KEY = 'skylog_session';
const OAUTH_SCOPE = 'atproto transition:generic';

export function normalizeBlueskyHandle(value: string) {
  const trimmed = value.trim();
  const profileUrlMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?bsky\.app\/profile\/([^/?#]+)(?:[/?#].*)?$/i
  );

  return (profileUrlMatch?.[1] ?? trimmed)
    .replace(/^@/, '')
    .trim()
    .toLowerCase();
}

type StoredUser = {
  handle: string;
  did: string;
  avatar?: string;
  displayName?: string;
  description?: string;
  followersCount?: number;
  followsCount?: number;
  authenticated: boolean;
};

type StoredSession = {
  profile?: StoredUser;
  handle?: string;
  authenticated?: boolean;
  savedAt?: number;
};

const makeProxyFetch = (targetHost: string, proxyPrefix: string) => {
  return (input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof window !== 'undefined') {
      let urlStr = '';
      if (typeof input === 'string') {
        urlStr = input;
      } else if (input instanceof URL) {
        urlStr = input.toString();
      } else if (input && typeof input === 'object' && 'url' in input) {
        urlStr = input.url;
      }

      if (urlStr.startsWith(targetHost)) {
        const proxiedUrl = urlStr.replace(targetHost, `${window.location.origin}${proxyPrefix}`);
        if (input instanceof Request) {
          return window.fetch(new Request(proxiedUrl, input), init);
        }
        return window.fetch(proxiedUrl, init);
      }
    }
    return fetch(input, init);
  };
};

class AuthStore {
  #user = $state<StoredUser | null>(null);
  #accessToken = $state<string | undefined>(undefined);

  #agent = $state<Agent | BskyAgent | null>(null);
  #publicAgent = $state<BskyAgent | null>(null);

  get agent(): Agent | BskyAgent {
    return this.#agent || this.publicAgent;
  }

  set agent(val: Agent | BskyAgent) {
    this.#agent = val;
  }

  get publicAgent(): BskyAgent {
    if (!this.#publicAgent) {
      if (typeof window !== 'undefined' && BskyAgentClass) {
        this.#publicAgent = this.createPublicAgent();
      } else {
        return new Proxy({} as any, {
          get(target, prop) {
            if (prop === 'api') {
              return new Proxy({}, {
                get(t, p) {
                  return () => { throw new Error(`auth.publicAgent.api.${String(p)} accessed before initialization`); };
                }
              });
            }
            return () => { throw new Error(`auth.publicAgent.${String(prop)} accessed before initialization`); };
          }
        });
      }
    }
    return this.#publicAgent;
  }

  set publicAgent(val: BskyAgent) {
    this.#publicAgent = val;
  }

  public isRestoring = $state(false);
  public isOAuthCallback = $state(false);
  public restorePromise: Promise<void> = Promise.resolve();

  private oauthClient: BrowserOAuthClient | null = null;
  private oauthSession: OAuthSession | null = null;
  private serverSessionSyncPromise: Promise<boolean> | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.isOAuthCallback = hasOAuthCallback(window.location.search, window.location.hash);
      this.restorePromise = this.restoreSession();
    }
  }

  get user() {
    return this.#user;
  }

  set user(val) {
    this.#user = val;
  }

  get accessToken(): string | undefined {
    return this.#accessToken;
  }

  get hasAuthenticatedSession() {
    return this.oauthSession !== null;
  }

  get canWriteRepo() {
    return Boolean(this.#user?.authenticated && this.oauthSession !== null);
  }

  async ensureFreshAccessToken(): Promise<string | undefined> {
    await this.restorePromise;

    if (!this.oauthSession) {
      try {
        const restored = await this.restoreOAuthSession();
        if (!restored) return undefined;
      } catch (err) {
        console.warn('Failed to restore OAuth session while refreshing token');
        return undefined;
      }
    }

    try {
      const tokenSet = await (this.oauthSession as any)?.getTokenSet?.('auto');
      this.#accessToken = tokenSet?.access_token || this.#accessToken;
    } catch (err) {
      console.warn('Failed to refresh OAuth access token');
      await this.checkClockSkew();
      return undefined;
    }

    return this.#accessToken;
  }

  async ensureWritableSession() {
    const token = await this.ensureFreshAccessToken();
    return Boolean(this.#user?.authenticated && this.oauthSession && token);
  }

  async ensureServerSession() {
    await this.restorePromise;
    if (!this.#user) return false;

    const token = await this.ensureFreshAccessToken();
    if (!token) {
      return this.hasServerSession();
    }

    if (await this.syncServerSession(this.#user, token)) {
      return true;
    }

    return this.hasServerSession();
  }

  async getServiceAuthToken(audience?: string): Promise<string | undefined> {
    if (typeof window === 'undefined') return undefined;
    const accessToken = await this.ensureFreshAccessToken();
    if (!accessToken || !this.#user?.authenticated || !this.oauthSession) return undefined;

    try {
      const aud = audience || `did:web:${window.location.hostname}`;
      const serviceAuthRes = await this.agent.com.atproto.server.getServiceAuth({
        aud,
        lxm: SKYLOG_SERVICE_AUTH_METHOD
      });
      return serviceAuthRes?.data?.token;
    } catch (err) {
      console.warn('Failed to get ATProto service auth token');
      return undefined;
    }
  }

  private createPublicAgent() {
    const publicService = 'https://public.api.bsky.app';
    return new BskyAgentClass({
      service: publicService,
      fetch: typeof window !== 'undefined' ? makeProxyFetch(publicService, '/api/bsky/proxy/public') : undefined
    });
  }

  private isLocalDevHost(hostname: string) {
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]';
  }

  private getOAuthClientId() {
    if (typeof window === 'undefined') {
      throw new Error('OAuth client can only be created in the browser');
    }

    const { origin, protocol, hostname, port } = window.location;
    if (protocol === 'https:' && !this.isLocalDevHost(hostname)) {
      return `${origin}/oauth/client-metadata.json`;
    }

    const loopbackHost =
      hostname === '::1' || hostname === '[::1]' ? '127.0.0.1' : hostname === 'localhost' ? '127.0.0.1' : hostname;
    const redirectOrigin = `${window.location.protocol}//${loopbackHost}${port ? `:${port}` : ''}`;
    const redirectUri = `${redirectOrigin}/login`;
    return `http://localhost/?redirect_uri=${encodeURIComponent(redirectUri)}&scope=${encodeURIComponent(OAUTH_SCOPE)}`;
  }

  private async getOAuthClient() {
    if (this.oauthClient) return this.oauthClient;
    await ensureAtprotoLoaded();
    const clientId = this.getOAuthClientId();
    const client = await BrowserOAuthClientClass.load({
      clientId,
      handleResolver: 'https://bsky.social/',
      onSessionDeleted: (did) => {
        if (this.#user?.did !== did && this.oauthSession?.did !== did) return;
        this.#user = null;
        this.#accessToken = undefined;
        this.oauthSession = null;
        this.agent = this.publicAgent;
        this.clearStoredSession();
      }
    });
    assertSkylogOAuthMetadata(client.clientMetadata, clientId);
    this.oauthClient = client;
    return client;
  }

  private async checkClockSkew() {
    try {
      const res = await fetch('/api/time');
      if (res.ok) {
        const data = await res.json();
        const serverTime = Number(data.timestamp);
        const localTime = Date.now();
        const skewMs = Math.abs(localTime - serverTime);
        if (skewMs > 120000) { // 2 minutes skew limit
          const { toast } = await import('$lib/toast.svelte');
          toast.show('Authentication failed: Your device clock is out of sync with the network. Please enable automatic time in your system settings.', 'error');
          return true;
        }
      }
    } catch (err) {
      console.warn('Failed to check clock skew:', err);
    }
    return false;
  }

  private async restoreOAuthSession() {
    try {
      const client = await this.getOAuthClient();
      const result = this.isOAuthCallback && navigator.locks
        ? await navigator.locks.request('skylog-oauth-callback', () => client.init())
        : await client.init();
      if (!result?.session) return false;

      this.oauthSession = result.session;

      // Intercept getTokenSet to keep #accessToken in sync
      const originalGetTokenSet = (result.session as any).getTokenSet;
      const self = this;
      (result.session as any).getTokenSet = async function (refresh: any) {
        try {
          const tokenSet = await originalGetTokenSet.call(this, refresh);
          self.#accessToken = tokenSet?.access_token;
          return tokenSet;
        } catch (err: any) {
          console.warn('OAuth token refresh failed');
          await self.checkClockSkew();
          throw err;
        }
      };

      // Pre-populate accessToken
      const initialTokenSet = await (result.session as any).getTokenSet('auto');
      this.#accessToken = initialTokenSet?.access_token;

      // Let the SDK resolve the current PDS and sign DPoP for the actual target URL.
      this.agent = new AgentClass(result.session);

      const profileRes = await this.publicAgent.getProfile({ actor: result.session.did });
      this.#user = this.userFromProfile(profileRes.data);
      this.storeProfile(this.#user);
      return true;
    } catch (err: any) {
      console.warn('OAuth session restoration failed');
      await this.checkClockSkew();
      throw err;
    }
  }

  private async restoreSession() {
    const data = this.readStoredSession();
    if (data?.profile) {
      this.#user = {
        ...data.profile,
        authenticated: false
      };
    }

    this.isRestoring = true;
    try {
      await ensureAtprotoLoaded();
      const restoredOAuth = await this.restoreOAuthSession();
      if (restoredOAuth) return;

      this.agent = this.publicAgent;
      if (!data?.profile) {
        this.#user = null;
      }
    } catch (e) {
      console.warn('Failed to restore session');
      this.#user = null;
      this.oauthSession = null;
      this.agent = this.publicAgent;
      this.clearStoredSession();
    } finally {
      this.isRestoring = false;
    }
  }

  async login(handle: string) {
    const cleanHandle = normalizeBlueskyHandle(handle);
    if (!cleanHandle) throw new Error('Handle is required');
    if (cleanHandle.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(cleanHandle)) {
      throw new Error('Invalid handle');
    }

    await ensureAtprotoLoaded();
    const client = await this.getOAuthClient();
    await client.signInRedirect(cleanHandle, { scope: OAUTH_SCOPE });
  }

  logout() {
    const session = this.oauthSession;
    this.oauthSession = null;
    this.#accessToken = undefined;
    this.#user = null;
    this.agent = this.publicAgent;
    if (typeof window !== 'undefined') {
      this.clearStoredSession();
    }
    if (session) {
      void session.signOut().catch((err) => {
        console.warn('Failed to revoke OAuth session during logout');
      });
    }
  }

  private userFromProfile(profile: {
    handle: string;
    did: string;
    avatar?: string;
    displayName?: string;
    description?: string;
    followersCount?: number;
    followsCount?: number;
  }): StoredUser {
    return {
      handle: profile.handle,
      did: profile.did,
      avatar: profile.avatar,
      displayName: profile.displayName,
      description: profile.description,
      followersCount: profile.followersCount,
      followsCount: profile.followsCount,
      authenticated: true
    };
  }

  private readStoredSession(): StoredSession | null {
    if (typeof window === 'undefined') return null;

    const candidates = [
      this.parseStoredSession(localStorage.getItem(SESSION_STORAGE_KEY)),
      this.parseStoredSession(this.getCookie(SESSION_STORAGE_KEY))
    ].filter((session): session is StoredSession => !!session);

    if (candidates.length === 0) return null;

    return candidates.sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))[0];
  }

  private parseStoredSession(raw: string | null): StoredSession | null {
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw) as StoredSession;
      return parsed.profile || parsed.handle ? parsed : null;
    } catch {
      return null;
    }
  }

  private storeProfile(profile: StoredUser) {
    if (typeof window === 'undefined') return;

    const payload: StoredSession = {
      profile,
      handle: profile.handle,
      authenticated: true,
      savedAt: Date.now()
    };
    const serialized = JSON.stringify(payload);

    localStorage.setItem(SESSION_STORAGE_KEY, serialized);
    
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.#accessToken) {
      headers['Authorization'] = `Bearer ${this.#accessToken}`;
    }

    // Write HTTP-only cookie on the server
    void this.syncServerSession(profile, this.#accessToken).catch((err) => console.warn('Failed to sync session cookie to server'));
  }

  private async syncServerSession(profile: StoredUser, accessToken = this.#accessToken) {
    if (typeof window === 'undefined') return false;
    if (!accessToken) return false;
    if (this.serverSessionSyncPromise) return this.serverSessionSyncPromise;

    this.serverSessionSyncPromise = (async () => {
      const serviceAuthToken = await this.getServiceAuthToken();
      if (!serviceAuthToken) return false;

      const payload: StoredSession = {
        profile,
        handle: profile.handle,
        authenticated: true,
        savedAt: Date.now()
      };

      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${serviceAuthToken}`
        },
        body: JSON.stringify({ session: payload })
      });
      return res.ok;
    })();

    try {
      return await this.serverSessionSyncPromise;
    } finally {
      this.serverSessionSyncPromise = null;
    }
  }

  private async hasServerSession() {
    if (typeof window === 'undefined') return false;

    try {
      const res = await fetch('/api/auth/status');
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      return Boolean(data?.user?.did && (!this.#user?.did || data.user.did === this.#user.did));
    } catch {
      return false;
    }
  }

  private clearStoredSession() {
    if (typeof window === 'undefined') return;

    localStorage.removeItem(SESSION_STORAGE_KEY);
    
    // Clear HTTP-only cookie on the server
    fetch('/api/auth/session', {
      method: 'DELETE'
    }).catch((err) => console.warn('Failed to clear session cookie on server:', err));
  }

  private getCookie(name: string) {
    if (typeof document === 'undefined') return null;

    const prefix = `${name}=`;
    const cookie = document.cookie
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(prefix));

    if (!cookie) return null;

    try {
      return decodeURIComponent(cookie.slice(prefix.length));
    } catch {
      return null;
    }
  }
}

export const auth = new AuthStore();
export type UserSession = ReturnType<() => AuthStore['user']>;
