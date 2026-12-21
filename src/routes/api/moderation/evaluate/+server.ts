import type { RequestHandler } from '@sveltejs/kit';
import { evaluateModerationInput } from '$lib/server/moderationDecisionService';
import { requirePrimaryAdminAccess } from '$lib/server/adminAuth';
import { jsonOk, readJsonBody, toErrorResponse } from '$lib/server/http';
import { parseModerationInputPayload } from '$lib/server/validation';

export const POST: RequestHandler = async (event) => {
  try {
    requirePrimaryAdminAccess(event);
    const decision = await evaluateModerationInput(
      parseModerationInputPayload(await readJsonBody(event.request))
    );
    return jsonOk({ decision });
  } catch (error) {
    return toErrorResponse(error);
  }
};
