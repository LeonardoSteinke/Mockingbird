import { z } from 'zod';

export const PROVIDER_NAMES = ['github'] as const;
export type ProviderName = (typeof PROVIDER_NAMES)[number];
export type Credentials = { clientId: string; clientSecret: string };
/** `subject` é o número da conta lá fora, que nunca muda; `label` é o nome de usuário, que pode mudar. */
export type Profile = { subject: string; label: string; name: string };
type Exchange = Credentials & { code: string; verifier: string; redirectUri: string; fetch: typeof fetch };

type Provider = {
  authorizeUrl: string;
  /** Troca o código de uso único pela identificação da pessoa. O token do serviço não é guardado. */
  profile: (input: Exchange) => Promise<Profile>;
};

const githubToken = z.object({ access_token: z.string().min(1) });
const githubUser = z.object({ id: z.number().int().positive(), login: z.string().min(1), name: z.string().nullish() });
const clean = (text: string) => text.replaceAll('\0', '').trim().slice(0, 100);

async function readJson(res: Response): Promise<unknown> {
  if (!res.ok) throw new Error(`Provider answered ${res.status}`);
  return res.json();
}

export const PROVIDERS: Record<ProviderName, Provider> = {
  github: {
    authorizeUrl: 'https://github.com/login/oauth/authorize',
    async profile({ clientId, clientSecret, code, verifier, redirectUri, fetch }) {
      const common = () => ({ redirect: 'error' as const, signal: AbortSignal.timeout(10_000) });
      const { access_token: token } = githubToken.parse(await readJson(await fetch('https://github.com/login/oauth/access_token', {
        ...common(),
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Mockingbird' },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, code_verifier: verifier, redirect_uri: redirectUri }),
      })));
      const user = githubUser.parse(await readJson(await fetch('https://api.github.com/user', {
        ...common(),
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'User-Agent': 'Mockingbird' },
      })));
      return { subject: String(user.id), label: clean(user.login), name: clean(user.name ?? '') || clean(user.login) };
    },
  },
};
