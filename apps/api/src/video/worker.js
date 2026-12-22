require('dotenv').config();
const pool = require('../db/connection');
const { processVideo } = require('./process');
const { processingError } = require('./errors');
const { ensureVideoSchema } = require('./schema');
// Cron starts a new worker every minute, so one that hangs on the database must
// not live on. Only the conversion itself may take long; FFmpeg has its own limits.
const IDLE_LIMIT_MS = Number(process.env.VIDEO_WORKER_IDLE_MS) || 60000;
function startWatchdog(limit = IDLE_LIMIT_MS) {
  let timer;
  const resume = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      console.error(`Video worker: database did not respond within ${limit / 1000}s; stopping. The next run will retry.`);
      process.exit(1);
    }, limit);
  };
  const pause = () => clearTimeout(timer);
  resume();
  return { pause, resume };
}
async function tick(watchdog = { pause() {}, resume() {} }) {
  await ensureVideoSchema(pool);
  const connection = await pool.getConnection();
  try {
    const [[lock]] = await connection.query("SELECT GET_LOCK('evobrand_video_worker', 0) AS acquired");
    if (!lock.acquired) return;
    // The advisory lock is held through processing. A dead worker releases it automatically.
    await connection.query("UPDATE crm_videos SET status=IF(attempts >= 3, 'failed', 'queued'), error='Worker interrupted; retry if processing does not resume.' WHERE status='processing'");
    const [[job]] = await connection.query("SELECT * FROM crm_videos WHERE status='queued' ORDER BY created_at LIMIT 1");
    if (!job) return;
    await connection.query("UPDATE crm_videos SET status='processing', attempts=attempts+1 WHERE id=?", [job.id]);
    try {
      watchdog.pause();
      const result = await processVideo(job.id, job.gif_start, job.gif_duration).finally(watchdog.resume);
      await connection.query("UPDATE crm_videos SET status='ready', duration=?, gif_bytes=?, error=NULL WHERE id=?", [result.duration, result.bytes, job.id]);
    } catch (error) {
      console.error('Video processing failed', job.id, { stage: error.stage, code: error.code, signal: error.signal, message: error.message, stderr: String(error.stderr || '').slice(-8000) });
      await connection.query("UPDATE crm_videos SET status='failed', error=? WHERE id=?", [processingError(error), job.id]);
    }
  } finally {
    await connection.query("SELECT RELEASE_LOCK('evobrand_video_worker')").catch(() => {});
    connection.release();
  }
}
async function loop() {
  try { await tick(); } catch (error) { console.error('Video worker:', error.message); }
  setTimeout(loop, 3000);
}
if (require.main === module) {
  if (process.argv.includes('--once')) {
    tick(startWatchdog())
      .catch(error => { console.error('Video worker:', error.message); process.exitCode = 1; })
      .then(() => pool.end())
      .catch(error => console.error('Video worker:', error.message))
      .finally(() => process.exit());
  } else loop();
}
module.exports = { tick };
