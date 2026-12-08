import { Hono } from 'hono';
import type { OnAppInstallRequest, OnAppUpgradeRequest, TriggerResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost, createHubPost } from '../core/post';
import { today } from '../core/proofs';
import { claimDailyPost, claimHubPost, markDailyPost, markHubPost } from '../core/store';

export const triggers = new Hono();

/** Makes sure today's post and the always-latest post exist (safe to call repeatedly). */
async function ensurePosts(): Promise<string[]> {
  const made: string[] = [];
  const day = today();
  if (await claimDailyPost(day)) {
    const post = await createDailyPost(day);
    await markDailyPost(day, post.id);
    made.push(`daily ${post.id}`);
  }
  if (await claimHubPost()) {
    const hub = await createHubPost();
    await markHubPost(hub.id);
    made.push(`hub ${hub.id}`);
  }
  return made;
}

triggers.post('/on-app-install', async (c) => {
  try {
    const input = await c.req.json<OnAppInstallRequest>();
    const made = await ensurePosts();
    return c.json<TriggerResponse>(
      { status: 'success', message: `Overprint installed in r/${context.subredditName} (${input.type}): ${made.join(', ') || 'nothing new'}` },
      200
    );
  } catch (error) {
    console.error(`Error on install: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create posts' }, 400);
  }
});

triggers.post('/on-app-upgrade', async (c) => {
  try {
    const input = await c.req.json<OnAppUpgradeRequest>();
    const made = await ensurePosts();
    return c.json<TriggerResponse>(
      { status: 'success', message: `Overprint upgraded in r/${context.subredditName} (${input.type}): ${made.join(', ') || 'nothing new'}` },
      200
    );
  } catch (error) {
    console.error(`Error on upgrade: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create posts' }, 400);
  }
});
