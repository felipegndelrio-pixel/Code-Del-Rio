/** Só https://host (sem usuário, caminho, query ou porta). Devolve a URL de saúde ou null. */
export function healthUrl(raw: unknown): string | null;

export interface KeepaliveOptions {
  url?: string;
  attempts?: number;
  waitMs?: number;
  forceFail?: boolean;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  log?: (message: string) => void;
}

/** 0 = banco respondeu; 1 = falhou; 2 = uso incorreto. */
export function keepalive(options?: KeepaliveOptions): Promise<number>;
