import { noteKeyRejected, noteKeyWorked } from './keyHealth';

// V19-8: Anthropic has no free request that tries a key, so its key is never
// «checked»: it is learnt from the features that use it (Talk, Ask your
// library, player DNA, trivia, the stories). Every Anthropic client is built
// with this `fetch`, which notes what the API said about the key — a good
// answer means «Working», 401/403 means it was turned down — and changes
// nothing else.
export const anthropicKeyFetch = async (
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> => {
  const response = await fetch(input, init);
  if (response.status === 401 || response.status === 403) noteKeyRejected('anthropic');
  else if (response.ok) noteKeyWorked('anthropic');
  return response;
};
