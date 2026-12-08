import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { context } from '@devvit/web/server';
import { createDailyPost, createHubPost } from '../core/post';
import { today } from '../core/proofs';
import { markDailyPost } from '../core/store';

export const menu = new Hono();

const postUrl = (id: string) => `https://reddit.com/r/${context.subredditName}/comments/${id}`;

menu.post('/post-today', async (c) => {
  try {
    const day = today();
    const post = await createDailyPost(day);
    await markDailyPost(day, post.id);
    return c.json<UiResponse>({ navigateTo: postUrl(post.id) }, 200);
  } catch (error) {
    console.error(`Error creating daily post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create post' }, 400);
  }
});

menu.post('/post-hub', async (c) => {
  try {
    const post = await createHubPost();
    return c.json<UiResponse>({ navigateTo: postUrl(post.id) }, 200);
  } catch (error) {
    console.error(`Error creating hub post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create post' }, 400);
  }
});
