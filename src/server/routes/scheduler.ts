import { Hono } from 'hono';
import type { TaskRequest, TaskResponse } from '@devvit/web/server';
import { createDailyPost } from '../core/post';
import { today } from '../core/proofs';
import { claimDailyPost, markDailyPost } from '../core/store';

export const scheduler = new Hono();

/** Runs just after midnight UTC: one fresh post per day, so each board gets its own comment thread. */
scheduler.post('/daily-post', async (c) => {
  try {
    await c.req.json<TaskRequest>();
    const day = today();
    if (await claimDailyPost(day)) {
      const post = await createDailyPost(day);
      await markDailyPost(day, post.id);
      console.log(`Overprint #${day} posted: ${post.id}`);
    }
    return c.json<TaskResponse>({ status: 'ok' }, 200);
  } catch (error) {
    console.error('daily post failed', error);
    return c.json<TaskResponse>({ status: 'ok' }, 200);
  }
});
