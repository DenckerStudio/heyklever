import assert from "node:assert/strict";
import test from "node:test";
import { RealtimeClient } from "@supabase/realtime-js";
import { createPostgresChannel } from "../src/lib/supabase/realtime-channel.ts";

class FakeSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  constructor(url) {
    this.url = String(url);
    this.protocol = "";
    this.readyState = FakeSocket.CLOSED;
    this.onopen = null;
    this.onmessage = null;
    this.onclose = null;
    this.onerror = null;
  }

  close() {}

  send() {}

  addEventListener() {}

  removeEventListener() {}
}

const binding = {
  event: "INSERT",
  schema: "public",
  table: "app_notifications",
};

test("a fresh postgres channel can bind after another channel on the same subject has subscribed", () => {
  const client = new RealtimeClient("ws://127.0.0.1:1/socket", {
    transport: FakeSocket,
    params: { apikey: "test-key" },
  });
  const first = createPostgresChannel(client, "notifications:team");
  first.on("postgres_changes", binding, () => {});
  first.channelAdapter.state = "joining";

  const second = createPostgresChannel(client, "notifications:team");
  assert.doesNotThrow(() => {
    second.on("postgres_changes", binding, () => {});
  });

  const reused = client.channel(first.topic.slice("realtime:".length));
  assert.equal(reused, first);
  assert.throws(
    () => reused.on("postgres_changes", binding, () => {}),
    /after `subscribe\(\)`/
  );
});
