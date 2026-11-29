import { jwtVerify, SignJWT } from "jose";

const { JWT_SECRET, JWT_EXPIRES_IN = "15m" } = process.env;

if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET is missing or too short.");
}

const secret = new TextEncoder().encode(JWT_SECRET);

export function createAccessToken(userId) {
  return new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(JWT_EXPIRES_IN)
    .sign(secret);
}

export async function verifyAccessToken(token) {
  const { payload } = await jwtVerify(token, secret, {
    algorithms: ["HS256"],
    requiredClaims: ["sub", "exp"],
  });
  return payload.sub;
}
