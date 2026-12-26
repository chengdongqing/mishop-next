/** Only retry MySQL deadlocks, for which InnoDB has rolled back the entire transaction.
 * Never retry an unknown/ambiguous commit or connection failure. */
export async function retryDeadlock<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      const outer = error as { code?: string; cause?: { code?: string } };
      if (
        attempt >= 2 ||
        (outer?.code !== "ER_LOCK_DEADLOCK" && outer?.cause?.code !== "ER_LOCK_DEADLOCK")
      )
        throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, 10 + Math.floor(Math.random() * 20) * (attempt + 1)),
      );
    }
  }
}
