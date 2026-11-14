export async function insertUploadWithQuota(tx, {
  id, userId, url, name, size, mime, purpose,
}) {
  const capMb = Math.max(0.0001, Number(process.env.USER_UPLOAD_DAILY_MB || 500));
  const capBytes = capMb * 1024 * 1024;
  return tx(async (c) => {
    await c.query('UPDATE users SET updated_at=now() WHERE id=$1', [userId]);
    const used = (await c.query(
      `SELECT COALESCE(sum(size),0) AS bytes FROM uploads WHERE user_id=$1 AND created_at > $2`,
      [userId, new Date(Date.now() - 86_400_000).toISOString()],
    )).rows[0].bytes;
    if (Number(used) + size > capBytes) {
      const error = new Error(`最近 24 小时上传总量不能超过 ${capMb}MB`);
      error.code = 'USER_UPLOAD_QUOTA';
      throw error;
    }
    await c.query(
      `INSERT INTO uploads(id,user_id,url,name,size,mime,purpose) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [id, userId, url, name, size, mime || null, purpose],
    );
  });
}
