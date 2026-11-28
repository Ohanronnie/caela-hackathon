const { test } = require('node:test');
const assert = require('node:assert/strict');
const { JwtService } = require('@nestjs/jwt');
const { Reflector } = require('@nestjs/core');
const { AuthService } = require('../dist/src/auth/auth.service');
const { JwtAuthGuard } = require('../dist/src/auth/jwt-auth.guard');
const { PUBLIC_ROUTE } = require('../dist/src/auth/auth.decorators');

const options = {
  secret: 'test-secret-with-at-least-thirty-two-bytes',
  signOptions: { algorithm: 'HS256', issuer: 'caela', audience: 'caela-app' },
  verifyOptions: {
    algorithms: ['HS256'],
    issuer: 'caela',
    audience: 'caela-app',
  },
};

function fixture() {
  let session;
  const db = {
    session: {
      create: async ({ data }) => {
        session = { ...data, id: 'session', user: { id: data.userId } };
      },
      findUnique: async ({ where }) =>
        session?.tokenHash === where.tokenHash ? session : null,
      deleteMany: async () => {
        session = undefined;
      },
    },
  };
  const jwt = new JwtService(options);
  return { db, jwt, auth: new AuthService(db, jwt) };
}

test('issued JWT authenticates and logout revokes it', async () => {
  const { auth, db, jwt } = fixture();
  const result = await auth.createSession(db, {
    id: 'user',
    email: 'test@example.com',
    createdAt: new Date(),
  });
  const payload = await jwt.verifyAsync(result.accessToken);
  assert.equal(payload.sub, 'user');
  assert.equal(payload.exp * 1000, result.expiresAt.getTime());
  const session = await auth.authenticate(result.accessToken);
  assert.equal(session.userId, 'user');
  await auth.logout(session.id);
  await assert.rejects(auth.authenticate(result.accessToken), { status: 401 });
});

test('rejects expired, forged, wrong-audience, unknown-session and old opaque tokens', async () => {
  const { auth, jwt } = fixture();
  const claims = { sub: 'user', jti: 'token' };
  for (const token of [
    await jwt.signAsync({ ...claims, exp: 1 }),
    await new JwtService({ ...options, secret: 'another-secret' }).signAsync(
      claims,
    ),
    await jwt.signAsync(claims, { audience: 'other-app' }),
    await jwt.signAsync(claims),
    'a'.repeat(43),
  ])
    await assert.rejects(auth.authenticate(token), { status: 401 });
});

test('global guard requires bearer auth, attaches identity, and honors public routes', async () => {
  const { auth, db } = fixture();
  const { accessToken } = await auth.createSession(db, {
    id: 'user',
    email: 'test@example.com',
    createdAt: new Date(),
  });
  const guard = new JwtAuthGuard(new Reflector(), auth);
  const handler = () => {};
  const request = { headers: {} };
  const context = {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => request }),
  };
  await assert.rejects(guard.canActivate(context), { status: 401 });
  request.headers.authorization = `Bearer ${accessToken}`;
  assert.equal(await guard.canActivate(context), true);
  assert.equal(request.session.userId, 'user');
  request.headers.authorization = 'Basic invalid';
  await assert.rejects(guard.canActivate(context), { status: 401 });
  Reflect.defineMetadata(PUBLIC_ROUTE, true, handler);
  assert.equal(await guard.canActivate(context), true);
});
