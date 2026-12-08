import type { RealtimeChannel } from "@supabase/realtime-js";

type ChannelClient = {
  channel: (topic: string) => RealtimeChannel;
};

/**
 * supabase-js returns an existing channel when the topic matches. `.on()`
 * throws if that channel has already called `subscribe()`. A unique suffix
 * gives each React mount its own channel.
 */
export function createPostgresChannel(client: ChannelClient, topic: string): RealtimeChannel {
  return client.channel(`${topic}:${crypto.randomUUID()}`);
}
