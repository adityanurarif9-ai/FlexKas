export async function withTransaction(pool, callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Preserve the original error. A failed rollback leaves the client unsafe;
      // pg also destroys clients returned with an error in many paths.
    }
    throw error;
  } finally {
    client.release();
  }
}
