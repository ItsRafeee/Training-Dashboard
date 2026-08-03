export type IntegrationSource = "whoop" | "strava" | "trainingpeaks";

export class IntegrationError extends Error {
  source: IntegrationSource;
  /** Whether the fix is "reconnect / paste a fresh cookie" vs a transient issue. */
  needsReauth: boolean;

  constructor(source: IntegrationSource, message: string, needsReauth = false) {
    super(message);
    this.name = "IntegrationError";
    this.source = source;
    this.needsReauth = needsReauth;
  }
}
