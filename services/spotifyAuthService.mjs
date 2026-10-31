import axios from "axios";
import * as OTPAuth from "otpauth";

function spDc() {
  return process.env.SP_DC || globalThis.SP_DC || null;
}

const SECRETS_URL = "https://raw.githubusercontent.com/xyloflake/spot-secrets-go/refs/heads/main/secrets/secretDict.json";

// Hardcoded fallback secret for immediate operation without network roundtrips
const FALLBACK_SECRETS = {
  "61": [44,55,47,42,70,40,34,114,76,74,50,111,120,97,75,76,94,102,43,69,49,120,118,80,64,78]
};

let currentTotp = null;
let currentTotpVersion = null;
let lastSecretsFetch = 0;
const tokenCache = new Map(); // productType -> { token, expiresAt }

function createTotpSecret(data) {
  const mappedData = data.map((value, index) => value ^ ((index % 33) + 9));
  const hexData = Buffer.from(mappedData.join(""), "utf8").toString("hex");
  return OTPAuth.Secret.fromHex(hexData);
}

function initFallback() {
  const version = "61";
  const secretData = FALLBACK_SECRETS[version];
  const totpSecret = createTotpSecret(secretData);
  currentTotp = new OTPAuth.TOTP({
    period: 30,
    digits: 6,
    algorithm: "SHA1",
    secret: totpSecret
  });
  currentTotpVersion = version;
}

async function refreshSecretsIfDue() {
  const now = Date.now();
  if (now - lastSecretsFetch < 3600000 && currentTotp) return;
  lastSecretsFetch = now;
  try {
    const res = await axios.get(SECRETS_URL, {
      timeout: 5000,
      headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    if (res.data && typeof res.data === 'object') {
      const versions = Object.keys(res.data).map(Number).filter(n => !isNaN(n));
      if (versions.length > 0) {
        const maxV = Math.max(...versions).toString();
        const secretData = res.data[maxV];
        if (Array.isArray(secretData)) {
          const totpSecret = createTotpSecret(secretData);
          currentTotp = new OTPAuth.TOTP({
            period: 30,
            digits: 6,
            algorithm: "SHA1",
            secret: totpSecret
          });
          currentTotpVersion = maxV;
          return;
        }
      }
    }
  } catch (e) {
    // If GitHub is unreachable, fallback remains active
  }
  if (!currentTotp) {
    initFallback();
  }
}

async function getServerTime() {
  try {
    const { data } = await axios.get("https://open.spotify.com/api/server-time", {
      timeout: 4000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Origin': 'https://open.spotify.com/',
        'Referer': 'https://open.spotify.com/',
      },
    });
    const time = Number(data.serverTime);
    if (!isNaN(time)) return time * 1000;
  } catch {}
  return Date.now();
}

export async function getToken(reason = "init", productType = "mobile-web-player") {
  const cookieVal = spDc();
  if (!cookieVal) {
    return null;
  }

  const cached = tokenCache.get(productType);
  if (cached && cached.expiresAt - 60_000 > Date.now()) {
    return cached.token;
  }

  await refreshSecretsIfDue();
  if (!currentTotp) initFallback();

  const localTime = Date.now();
  const serverTime = await getServerTime();

  const payload = {
    reason,
    productType,
    totp: currentTotp.generate({ timestamp: localTime }),
    totpVer: currentTotpVersion || "61",
    totpServer: currentTotp.generate({ timestamp: Math.floor(serverTime / 30) })
  };

  const url = new URL("https://open.spotify.com/api/token");
  Object.entries(payload).forEach(([k, v]) => url.searchParams.append(k, v));

  try {
    const response = await axios.get(url.toString(), {
      timeout: 6000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Origin': 'https://open.spotify.com/',
        'Referer': 'https://open.spotify.com/',
        'Cookie': `sp_dc=${cookieVal}`,
      },
    });

    const token = response.data?.accessToken;
    const expiresAt = Number(response.data?.accessTokenExpirationTimestampMs) || (Date.now() + 30 * 60_000);
    if (token) tokenCache.set(productType, { token, expiresAt });
    return token;
  } catch (err) {
    console.warn('[SpotifyAuth] Token fetch failed:', err.response?.status, err.response?.data?.error || err.message);
    return null;
  }
}
