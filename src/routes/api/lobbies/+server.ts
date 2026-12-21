import type { RequestHandler } from '@sveltejs/kit';
import { isPrimaryAdminUser } from '$lib/server/adminAuth';
import { resolveAuthenticatedDid } from '$lib/server/atprotoService';
import { HttpError, jsonOk, readJsonBody, toErrorResponse } from '$lib/server/http';
import { listActiveLobbies, removeLobby, saveLobby } from '$lib/server/lobbyService';
import { parseLobbyPayload } from '$lib/server/validation';

export const GET: RequestHandler = async () => {
  return jsonOk({ lobbies: await listActiveLobbies() });
};

export const POST: RequestHandler = async ({ request, locals, url }) => {
  try {
    const authHeader = request.headers.get('Authorization');
    const authenticatedDid = (locals.user?.authenticated === true ? locals.user.did : null) ||
      await resolveAuthenticatedDid(authHeader, { serviceAudiences: [`did:web:${url.hostname}`] });
    if (!authenticatedDid) {
      throw new HttpError(401, 'Authentication required to create a lobby');
    }

    const lobby = parseLobbyPayload(await readJsonBody(request));
    const lobbyKey = lobby.uri || lobby.id || '';

    const activeLobbies = await listActiveLobbies();
    const existingLobby = activeLobbies.find((l) => (l.uri || l.id) === lobbyKey);

    const isUserAdmin = isPrimaryAdminUser(locals.user);

    if (existingLobby) {
      const hostMember = (existingLobby.members as any[])?.find((m: any) => m.isHost);
      if (!isUserAdmin && (!hostMember || hostMember.did !== authenticatedDid)) {
        throw new HttpError(403, 'Forbidden: Only the lobby host or admin can update this lobby');
      }
    } else {
      const hostMember = (lobby.members as any[])?.find((m: any) => m.isHost);
      if (!isUserAdmin && (!hostMember || hostMember.did !== authenticatedDid)) {
        throw new HttpError(403, 'Forbidden: You must be the host of the lobby to create it');
      }
    }

    return jsonOk({ lobby: await saveLobby(lobby) });
  } catch (error) {
    return toErrorResponse(error);
  }
};

export const DELETE: RequestHandler = async ({ url, request, locals }) => {
  try {
    const authHeader = request.headers.get('Authorization');
    const authenticatedDid = (locals.user?.authenticated === true ? locals.user.did : null) ||
      await resolveAuthenticatedDid(authHeader, { serviceAudiences: [`did:web:${url.hostname}`] });
    if (!authenticatedDid) {
      throw new HttpError(401, 'Authentication required to delete a lobby');
    }

    const key = url.searchParams.get('id') || url.searchParams.get('uri') || '';
    const activeLobbies = await listActiveLobbies();
    const existingLobby = activeLobbies.find((l) => (l.uri || l.id) === key);

    if (existingLobby) {
      const hostMember = (existingLobby.members as any[])?.find((m: any) => m.isHost);
      const isUserAdmin = isPrimaryAdminUser(locals.user);
      if (!isUserAdmin && (!hostMember || hostMember.did !== authenticatedDid)) {
        throw new HttpError(403, 'Forbidden: Only the lobby host or admin can delete this lobby');
      }
    }

    await removeLobby(key);
    return jsonOk({ ok: true });
  } catch (error) {
    return toErrorResponse(error);
  }
};
