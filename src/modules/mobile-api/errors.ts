export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public publicMessage?: string,
  ) {
    super(publicMessage ?? code);
  }
}
