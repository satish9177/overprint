import { reddit } from '@devvit/web/server';
import { LEVEL_LABEL, weekdayOfDay } from '../../shared/overprint';
import { dailyProof } from './proofs';

export const createDailyPost = async (day: number) => {
  const p = dailyProof(day);
  const label = LEVEL_LABEL[p.level] ?? '';
  return await reddit.submitCustomPost({
    title: `Overprint #${day}: ${p.name} (${weekdayOfDay(day)}, ${label})`,
    entry: 'default',
    postData: { kind: 'daily', day },
    textFallback: {
      text: `Overprint #${day} is a daily print-order puzzle: look at the finished proof and work out the order the stamps were pressed. Open this post in the Reddit app or on new Reddit to play.`,
    },
  });
};

export const createHubPost = async () => {
  return await reddit.submitCustomPost({
    title: "Overprint: today's proof (always the latest)",
    entry: 'default',
    postData: { kind: 'hub' },
    textFallback: { text: 'Overprint is a daily print-order puzzle. Open this post in the Reddit app or on new Reddit to play.' },
  });
};

export const createPlayerPost = async (id: string, title: string, username: string) => {
  return await reddit.submitCustomPost({
    title: `"${title}" by u/${username}: can you find the print order?`,
    entry: 'default',
    postData: { kind: 'player', id },
    textFallback: { text: `A player-made Overprint proof by u/${username}. Open this post in the Reddit app or on new Reddit to play.` },
  });
};
