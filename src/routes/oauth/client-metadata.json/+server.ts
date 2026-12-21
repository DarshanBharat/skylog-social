import type { RequestHandler } from '@sveltejs/kit';

const OAUTH_SCOPE = 'atproto transition:generic';

export const GET: RequestHandler = async ({ url }) => {
  const origin = url.origin;
  const metadata = {
    client_id: `${origin}/oauth/client-metadata.json`,
    client_name: 'skylog',
    client_uri: origin,
    redirect_uris: [`${origin}/login`],
    scope: OAUTH_SCOPE,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
    application_type: 'web',
    dpop_bound_access_tokens: true
  };

  return new Response(JSON.stringify(metadata, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'public, max-age=300'
    }
  });
};
