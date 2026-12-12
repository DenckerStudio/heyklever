export interface DeviceCodeStart {
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  interval: number;
  message: string;
  deviceCode: string;
}

export interface GraphProfile {
  oid: string;
  email: string;
  name: string;
}

interface TokenPoll {
  status: "pending" | "ready" | "error";
  message?: string;
  interval?: number;
  profile?: GraphProfile;
}

function tokenEndpoint(tenantId: string) {
  return `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0`;
}

export async function startDeviceCode(input: {
  tenantId: string;
  clientId: string;
}): Promise<DeviceCodeStart> {
  const body = new URLSearchParams({
    client_id: input.clientId,
    scope: "openid profile email User.Read offline_access",
  });
  const response = await fetch(`${tokenEndpoint(input.tenantId)}/devicecode`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as {
    error?: string;
    error_description?: string;
    user_code?: string;
    verification_uri?: string;
    expires_in?: number;
    interval?: number;
    message?: string;
    device_code?: string;
  };
  if (!response.ok || !payload.device_code || !payload.user_code || !payload.verification_uri) {
    throw new Error(payload.error_description || payload.error || "Device code request failed");
  }
  return {
    userCode: payload.user_code,
    verificationUri: payload.verification_uri,
    expiresIn: payload.expires_in ?? 900,
    interval: payload.interval ?? 5,
    message: payload.message ?? "",
    deviceCode: payload.device_code,
  };
}

export async function pollDeviceCode(input: {
  tenantId: string;
  clientId: string;
  clientSecret?: string;
  deviceCode: string;
}): Promise<TokenPoll & { interval?: number }> {
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:device_code",
    client_id: input.clientId,
    device_code: input.deviceCode,
  });
  if (input.clientSecret) body.set("client_secret", input.clientSecret);

  const response = await fetch(`${tokenEndpoint(input.tenantId)}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const payload = (await response.json()) as {
    error?: string;
    error_description?: string;
    access_token?: string;
  };

  if (payload.error === "authorization_pending") return { status: "pending" };
  if (payload.error === "slow_down") return { status: "pending", interval: 5 };
  if (payload.error) {
    return { status: "error", message: payload.error_description || payload.error };
  }
  if (!payload.access_token) return { status: "error", message: "Token response was empty" };

  const profile = await readGraphProfile(payload.access_token);
  return { status: "ready", profile };
}

async function readGraphProfile(accessToken: string): Promise<GraphProfile> {
  const response = await fetch("https://graph.microsoft.com/v1.0/me?$select=id,displayName,mail,userPrincipalName", {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error("Could not read the signed-in profile");
  }
  const me = (await response.json()) as {
    id?: string;
    displayName?: string;
    mail?: string;
    userPrincipalName?: string;
  };
  return {
    oid: me.id ?? "",
    name: me.displayName ?? "",
    email: me.mail || me.userPrincipalName || "",
  };
}
