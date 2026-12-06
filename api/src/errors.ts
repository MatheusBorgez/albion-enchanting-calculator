export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/** Falha do mercado. A mensagem é segura para o cliente; o detalhe fica no log. */
export class UpstreamError extends Error {
  readonly status = 502;

  constructor(message = "Mercado indisponível.") {
    super(message);
    this.name = "UpstreamError";
  }
}
